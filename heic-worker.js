const { parentPort } = require('worker_threads');
const fs = require('fs');
const convert = require('heic-convert');

parentPort.on('message', async (msg) => {
  const { imagePath } = msg;
  if (!imagePath) {
    parentPort.postMessage({ error: 'No image path' });
    return;
  }
  try {
    const inputBuffer = fs.readFileSync(imagePath);
    const outputBuffer = await convert({
      buffer: inputBuffer,
      format: 'JPEG',
      quality: 0.9
    });
    const base64 = outputBuffer.toString('base64');
    const dataUrl = `data:image/jpeg;base64,${base64}`;
    parentPort.postMessage({ dataUrl });
  } catch (err) {
    parentPort.postMessage({ error: err.message || String(err) });
  }
});
