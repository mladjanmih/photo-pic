const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { Worker } = require('worker_threads');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));

  // Open DevTools in development
  if (process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// HEIC conversion cache - stores only previous/next images
const heicCache = new Map();

// HEIC worker: runs conversion off the main thread so UI stays responsive
let heicWorker = null;
const heicQueue = [];
let heicWorkerBusy = false;

function getHeicWorker() {
  if (!heicWorker) {
    heicWorker = new Worker(path.join(__dirname, 'heic-worker.js'), { workerData: null });
    heicWorker.on('message', (msg) => {
      const task = heicQueue.shift();
      heicWorkerBusy = false;
      if (task) {
        const { imagePath, resolve } = task;
        if (msg.error) {
          resolve({ converted: false, error: msg.error });
        } else {
          heicCache.set(imagePath, msg.dataUrl);
          resolve({ converted: true, dataUrl: msg.dataUrl });
        }
      }
      processHeicQueue();
    });
    heicWorker.on('error', (err) => {
      console.error('HEIC worker error:', err);
      const task = heicQueue.shift();
      heicWorkerBusy = false;
      if (task && task.reject) task.reject(err);
      processHeicQueue();
    });
  }
  return heicWorker;
}

function processHeicQueue() {
  if (heicWorkerBusy || heicQueue.length === 0) return;
  const task = heicQueue[0];
  if (!task || !task.imagePath) return;
  heicWorkerBusy = true;
  getHeicWorker().postMessage({ imagePath: task.imagePath });
}

function enqueueHeicConversion(imagePath) {
  return new Promise((resolve, reject) => {
    heicQueue.push({ imagePath, resolve, reject });
    processHeicQueue();
  });
}

// Supported image extensions
const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.heic', '.heif'];

// Check if file is HEIC
function isHeicFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ext === '.heic' || ext === '.heif';
}

// Function to scan folder for images
function scanFolderForImages(folderPath) {
  try {
    const files = fs.readdirSync(folderPath);
    const imageFiles = files
      .filter(file => {
        const ext = path.extname(file).toLowerCase();
        return IMAGE_EXTENSIONS.includes(ext);
      })
      .map(file => path.join(folderPath, file))
      .sort(); // Sort alphabetically
    
    return imageFiles;
  } catch (error) {
    console.error('Error scanning folder:', error);
    return [];
  }
}

// Clean cache - remove entries that are not in the keepList
function cleanCache(keepList) {
  const keysToDelete = [];
  for (const key of heicCache.keys()) {
    if (!keepList.includes(key)) {
      keysToDelete.push(key);
    }
  }
  keysToDelete.forEach(key => {
    heicCache.delete(key);
    console.log(`Cleaned cache for: ${path.basename(key)}`);
  });
}

// IPC handler for folder selection
ipcMain.handle('select-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });

  if (!result.canceled && result.filePaths.length > 0) {
    const selectedPath = result.filePaths[0];
    console.log('Selected folder:', selectedPath);
    
    // Clear cache when new folder is selected
    heicCache.clear();
    
    // Scan for images
    const imageFiles = scanFolderForImages(selectedPath);
    console.log(`Found ${imageFiles.length} images`);
    
    return {
      folderPath: selectedPath,
      images: imageFiles
    };
  }
  
  return null;
});

// IPC handler for HEIC conversion (runs in worker thread - does not block UI)
ipcMain.handle('convert-heic', async (event, imagePath) => {
  if (!isHeicFile(imagePath)) {
    return { converted: false, path: imagePath };
  }
  if (heicCache.has(imagePath)) {
    console.log(`Cache hit for: ${path.basename(imagePath)}`);
    return { converted: true, dataUrl: heicCache.get(imagePath) };
  }
  try {
    const result = await enqueueHeicConversion(imagePath);
    if (result.converted) {
      console.log(`Converted and cached: ${path.basename(imagePath)}`);
    }
    return result;
  } catch (error) {
    console.error('Failed to convert HEIC:', error);
    return { converted: false, error: error.message };
  }
});

// IPC handler to clean cache (called when navigating)
ipcMain.handle('clean-heic-cache', async (event, keepPaths) => {
  cleanCache(keepPaths || []);
  return { success: true };
});

// --- Photo albums (stored in local JSON) ---
const getAlbumsFilePath = () => path.join(app.getPath('userData'), 'albums.json');

function readAlbums() {
  try {
    const filePath = getAlbumsFilePath();
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(data);
      return Array.isArray(parsed.albums) ? parsed.albums : [];
    }
  } catch (err) {
    console.error('Error reading albums:', err);
  }
  return [];
}

function writeAlbums(albums) {
  const filePath = getAlbumsFilePath();
  fs.writeFileSync(filePath, JSON.stringify({ albums }, null, 2), 'utf8');
}

ipcMain.handle('get-albums', async () => {
  return readAlbums();
});

ipcMain.handle('save-albums', async (event, albums) => {
  if (!Array.isArray(albums)) return { success: false };
  writeAlbums(albums);
  return { success: true };
});

// Copy all album images to a user-selected directory
function getUniqueDestPath(dir, baseName, ext) {
  let destPath = path.join(dir, baseName + ext);
  let n = 1;
  while (fs.existsSync(destPath)) {
    destPath = path.join(dir, `${baseName} (${n})${ext}`);
    n++;
  }
  return destPath;
}

ipcMain.handle('copy-album-to-folder', async (event, imagePaths) => {
  if (!Array.isArray(imagePaths) || imagePaths.length === 0) {
    return { success: false, error: 'No images to copy' };
  }
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths.length) {
    return { success: false, canceled: true };
  }
  const destDir = result.filePaths[0];
  let copied = 0;
  try {
    for (const srcPath of imagePaths) {
      if (!srcPath || !fs.existsSync(srcPath)) continue;
      const ext = path.extname(srcPath);
      const baseName = path.basename(srcPath, ext);
      const destPath = getUniqueDestPath(destDir, baseName, ext);
      fs.copyFileSync(srcPath, destPath);
      copied++;
    }
    return { success: true, count: copied };
  } catch (err) {
    console.error('Error copying album to folder:', err);
    return { success: false, error: err.message };
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
