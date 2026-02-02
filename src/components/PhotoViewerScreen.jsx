import React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import IconButton from '@mui/material/IconButton';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';
import ArrowBack from '@mui/icons-material/ArrowBack';
import FolderOpen from '@mui/icons-material/FolderOpen';
import RemoveCircleOutline from '@mui/icons-material/RemoveCircleOutline';
import AddPhotoAlternate from '@mui/icons-material/AddPhotoAlternate';
import NavigateBefore from '@mui/icons-material/NavigateBefore';
import NavigateNext from '@mui/icons-material/NavigateNext';
import Close from '@mui/icons-material/Close';

const path = window.require('path');
const { ipcRenderer } = window.require('electron');

export default function PhotoViewerScreen({ images, onBack, album, onAlbumUpdated }) {
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [imageError, setImageError] = React.useState(false);
  const [imageSrc, setImageSrc] = React.useState(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [addToAlbumModalOpen, setAddToAlbumModalOpen] = React.useState(false);
  const [albums, setAlbums] = React.useState([]);
  const [addToAlbumNotification, setAddToAlbumNotification] = React.useState(null);
  const [copyToFolderNotification, setCopyToFolderNotification] = React.useState(null);

  const hasImages = images.length > 0;
  const currentImage = hasImages ? images[currentIndex] : null;

  React.useEffect(() => {
    if (images.length > 0 && currentIndex >= images.length) {
      setCurrentIndex(Math.max(0, images.length - 1));
    }
  }, [images.length, currentIndex]);

  const handleRemoveFromAlbum = async () => {
    if (!album || !currentImage || !onAlbumUpdated) return;
    const normalizedCurrent = path.normalize(currentImage);
    const newImages = (album.images || []).filter((p) => path.normalize(p) !== normalizedCurrent);
    const updatedAlbum = { ...album, images: newImages };
    try {
      const list = await ipcRenderer.invoke('get-albums');
      const updatedList = list.map((a) => (a.id === album.id ? updatedAlbum : a));
      await ipcRenderer.invoke('save-albums', updatedList);
      onAlbumUpdated(updatedAlbum);
    } catch (err) {
      console.error('Error removing from album:', err);
    }
  };

  const handleCopyAlbumToFolder = async () => {
    if (!album || !album.images || album.images.length === 0) return;
    setCopyToFolderNotification(null);
    try {
      const result = await ipcRenderer.invoke('copy-album-to-folder', album.images);
      if (result.canceled) return;
      if (result.success) {
        setCopyToFolderNotification({ type: 'success', count: result.count });
      } else {
        setCopyToFolderNotification({ type: 'error', message: result.error || 'Copy failed' });
      }
    } catch (err) {
      console.error('Error copying album to folder:', err);
      setCopyToFolderNotification({ type: 'error', message: err.message });
    }
  };

  const loadAlbumsForModal = React.useCallback(async () => {
    try {
      const list = await ipcRenderer.invoke('get-albums');
      setAlbums(list || []);
    } catch (err) {
      console.error('Error loading albums:', err);
      setAlbums([]);
    }
  }, []);

  const openAddToAlbumModal = () => {
    setAddToAlbumNotification(null);
    loadAlbumsForModal();
    setAddToAlbumModalOpen(true);
  };

  const handleAddToAlbum = async (albumItem) => {
    if (!currentImage) return;
    const normalizedCurrent = path.normalize(currentImage);
    const albumImages = albumItem.images || [];
    const alreadyInAlbum = albumImages.some((p) => path.normalize(p) === normalizedCurrent);
    if (alreadyInAlbum) {
      setAddToAlbumNotification({ type: 'already', albumName: albumItem.name });
      return;
    }
    try {
      const list = await ipcRenderer.invoke('get-albums');
      const updated = list.map((a) =>
        a.id === albumItem.id ? { ...a, images: [...(a.images || []), currentImage] } : a
      );
      await ipcRenderer.invoke('save-albums', updated);
      setAddToAlbumNotification({ type: 'added', albumName: albumItem.name });
    } catch (err) {
      console.error('Error adding to album:', err);
      setAddToAlbumNotification({ type: 'error', albumName: albumItem.name });
    }
  };

  const isHeicFile = (filePath) => {
    if (!filePath) return false;
    const ext = path.extname(filePath).toLowerCase();
    return ext === '.heic' || ext === '.heif';
  };

  const getPreviousIndex = (index) =>
    index > 0 ? index - 1 : images.length - 1;
  const getNextIndex = (index) =>
    index < images.length - 1 ? index + 1 : 0;

  const getIndexAtOffset = (index, offset) => {
    if (offset === 0) return index;
    let result = index;
    for (let i = 0; i < Math.abs(offset); i++) {
      result = offset > 0 ? getNextIndex(result) : getPreviousIndex(result);
    }
    return result;
  };

  const loadImage = async (imagePath) => {
    if (!imagePath) {
      setImageSrc(null);
      return;
    }
    setIsLoading(true);
    setImageError(false);
    try {
      if (isHeicFile(imagePath)) {
        const result = await ipcRenderer.invoke('convert-heic', imagePath);
        if (result.converted && result.dataUrl) {
          setImageSrc(result.dataUrl);
        } else {
          setImageError(true);
          console.error('Failed to convert HEIC:', result.error);
        }
      } else {
        setImageSrc(`file://${imagePath.replace(/\\/g, '/')}`);
      }
    } catch (error) {
      console.error('Error loading image:', error);
      setImageError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const prefetchAdjacentHeicImages = (index) => {
    const pathsToKeep = [images[index]];
    const toPrefetch = [
      { idx: getIndexAtOffset(index, -2), label: 'prev2' },
      { idx: getIndexAtOffset(index, -1), label: 'prev1' },
      { idx: getIndexAtOffset(index, 1), label: 'next1' },
      { idx: getIndexAtOffset(index, 2), label: 'next2' },
    ];
    toPrefetch.forEach(({ idx, label }) => {
      const imagePath = images[idx];
      if (imagePath && isHeicFile(imagePath)) {
        pathsToKeep.push(imagePath);
        ipcRenderer.invoke('convert-heic', imagePath).catch((e) =>
          console.error(`Error prefetching ${label} HEIC:`, e)
        );
      }
    });
    ipcRenderer.invoke('clean-heic-cache', pathsToKeep).catch((e) =>
      console.error('Error cleaning cache:', e)
    );
  };

  React.useEffect(() => {
    if (!currentImage) return;
    let cancelled = false;
    let prefetchTimer = null;
    loadImage(currentImage).then(() => {
      if (!cancelled) {
        prefetchTimer = setTimeout(() => {
          if (!cancelled) prefetchAdjacentHeicImages(currentIndex);
        }, 0);
      }
    });
    return () => {
      cancelled = true;
      if (prefetchTimer) clearTimeout(prefetchTimer);
    };
  }, [currentIndex, currentImage]);

  const goToPrevious = () => {
    setCurrentIndex((prevIndex) => {
      setImageError(false);
      return prevIndex > 0 ? prevIndex - 1 : images.length - 1;
    });
  };

  const goToNext = () => {
    setCurrentIndex((prevIndex) => {
      setImageError(false);
      return prevIndex < images.length - 1 ? prevIndex + 1 : 0;
    });
  };

  React.useEffect(() => {
    const handleKeyPress = (event) => {
      if (event.key === 'ArrowLeft') goToPrevious();
      else if (event.key === 'ArrowRight') goToNext();
    };
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [images.length]);

  const copySnackbarMessage =
    copyToFolderNotification?.type === 'success'
      ? `Copied ${copyToFolderNotification.count} image${copyToFolderNotification.count !== 1 ? 's' : ''} to folder.`
      : copyToFolderNotification?.type === 'error'
        ? `Copy failed: ${copyToFolderNotification.message}`
        : '';

  const addToAlbumModalMessage =
    addToAlbumNotification?.type === 'already'
      ? `This photo is already in "${addToAlbumNotification.albumName}".`
      : addToAlbumNotification?.type === 'added'
        ? `Added to "${addToAlbumNotification.albumName}".`
        : addToAlbumNotification?.type === 'error'
          ? `Failed to add to "${addToAlbumNotification.albumName}".`
          : '';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="static">
        <Toolbar variant="dense" sx={{ gap: 1, flexWrap: 'wrap' }}>
          <IconButton color="inherit" onClick={onBack} edge="start" aria-label="back">
            <ArrowBack />
          </IconButton>
          {album ? (
            <>
              {hasImages && (
                <>
                  <Button
                    color="inherit"
                    size="small"
                    startIcon={<FolderOpen />}
                    onClick={handleCopyAlbumToFolder}
                  >
                    Copy all to folder
                  </Button>
                  <Button
                    color="inherit"
                    size="small"
                    startIcon={<RemoveCircleOutline />}
                    onClick={handleRemoveFromAlbum}
                  >
                    Remove from album
                  </Button>
                </>
              )}
            </>
          ) : (
            <Button
              color="inherit"
              size="small"
              startIcon={<AddPhotoAlternate />}
              onClick={openAddToAlbumModal}
            >
              Add to album
            </Button>
          )}
          {hasImages && (
            <Typography variant="body2" sx={{ mx: 1 }}>
              {currentIndex + 1} / {images.length}
            </Typography>
          )}
          <Typography
            variant="caption"
            sx={{
              maxWidth: 280,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              opacity: 0.9,
            }}
          >
            {currentImage ? path.basename(currentImage) : ''}
          </Typography>
        </Toolbar>
      </AppBar>

      <Snackbar
        open={!!copyToFolderNotification}
        autoHideDuration={5000}
        onClose={() => setCopyToFolderNotification(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          severity={copyToFolderNotification?.type === 'success' ? 'success' : 'error'}
          onClose={() => setCopyToFolderNotification(null)}
        >
          {copySnackbarMessage}
        </Alert>
      </Snackbar>

      <Box
        sx={{
          flex: 1,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          p: 2,
          overflow: 'hidden',
        }}
      >
        {!hasImages ? (
          <Typography color="text.secondary" align="center" variant="body1" sx={{ maxWidth: 360 }}>
            This album has no photos yet. Use &quot;Back&quot; to return, then open a folder and use &quot;Add to album&quot; to add photos here.
          </Typography>
        ) : (
          <>
            {isLoading && (
              <Typography color="text.secondary">Loading...</Typography>
            )}
            {!isLoading && imageSrc && (
              <img
                src={imageSrc}
                alt={`Photo ${currentIndex + 1}`}
                style={{
                  maxWidth: '100%',
                  maxHeight: '100%',
                  objectFit: 'contain',
                  display: imageError ? 'none' : 'block',
                }}
                onError={() => setImageError(true)}
              />
            )}
            {imageError && (
              <Typography color="text.secondary" align="center">
                Unable to load image
                <br />
                <Typography component="span" variant="body2">
                  {currentImage ? path.basename(currentImage) : ''}
                </Typography>
              </Typography>
            )}
          </>
        )}
      </Box>

      {hasImages && (
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'center',
            gap: 2,
            p: 2,
            bgcolor: 'background.paper',
            borderTop: 1,
            borderColor: 'divider',
          }}
        >
          <Button variant="contained" startIcon={<NavigateBefore />} onClick={goToPrevious}>
            Previous
          </Button>
          <Button variant="contained" endIcon={<NavigateNext />} onClick={goToNext}>
            Next
          </Button>
        </Box>
      )}

      <Dialog open={addToAlbumModalOpen} onClose={() => setAddToAlbumModalOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          Add to album
          <IconButton onClick={() => { setAddToAlbumModalOpen(false); setAddToAlbumNotification(null); }} size="small">
            <Close />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {addToAlbumNotification && (
            <Alert severity={addToAlbumNotification.type === 'error' ? 'error' : addToAlbumNotification.type === 'already' ? 'warning' : 'success'} sx={{ mb: 2 }}>
              {addToAlbumModalMessage}
            </Alert>
          )}
          {albums.length === 0 ? (
            <Typography color="text.secondary" variant="body2">
              No albums yet. Create one from the welcome screen.
            </Typography>
          ) : (
            <List>
              {albums.map((albumItem) => (
                <ListItemButton key={albumItem.id} onClick={() => handleAddToAlbum(albumItem)}>
                  <ListItemText
                    primary={albumItem.name}
                    secondary={`${albumItem.images ? albumItem.images.length : 0} photo${albumItem.images && albumItem.images.length !== 1 ? 's' : ''}`}
                  />
                </ListItemButton>
              ))}
            </List>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
