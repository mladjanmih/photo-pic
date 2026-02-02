const path = require('path');
const { ipcRenderer } = require('electron');

const PhotoViewerScreen = ({ images, onBack, album, onAlbumUpdated }) => {
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [imageError, setImageError] = React.useState(false);
  const [imageSrc, setImageSrc] = React.useState(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [addToAlbumModalOpen, setAddToAlbumModalOpen] = React.useState(false);
  const [albums, setAlbums] = React.useState([]);
  const [addToAlbumNotification, setAddToAlbumNotification] = React.useState(null);
  const [copyToFolderNotification, setCopyToFolderNotification] = React.useState(null);

  const currentImage = images[currentIndex];

  // When viewing an album and images list changes (e.g. after remove), clamp index
  React.useEffect(() => {
    if (album && currentIndex >= images.length && images.length > 0) {
      setCurrentIndex(Math.max(0, images.length - 1));
    }
  }, [album, images.length, currentIndex]);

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
      if (result.canceled) {
        return;
      }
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

  const handleAddToAlbum = async (album) => {
    if (!currentImage) return;
    const normalizedCurrent = path.normalize(currentImage);
    const albumImages = album.images || [];
    const alreadyInAlbum = albumImages.some((p) => path.normalize(p) === normalizedCurrent);
    if (alreadyInAlbum) {
      setAddToAlbumNotification({ type: 'already', albumName: album.name });
      return;
    }
    try {
      const list = await ipcRenderer.invoke('get-albums');
      const updated = list.map((a) =>
        a.id === album.id ? { ...a, images: [...(a.images || []), currentImage] } : a
      );
      await ipcRenderer.invoke('save-albums', updated);
      setAddToAlbumNotification({ type: 'added', albumName: album.name });
    } catch (err) {
      console.error('Error adding to album:', err);
      setAddToAlbumNotification({ type: 'error', albumName: album.name });
    }
  };
  
  // Check if file is HEIC
  const isHeicFile = (filePath) => {
    if (!filePath) return false;
    const ext = path.extname(filePath).toLowerCase();
    return ext === '.heic' || ext === '.heif';
  };

  // Get previous and next image indices (with wrapping)
  const getPreviousIndex = (index) => {
    return index > 0 ? index - 1 : images.length - 1;
  };

  const getNextIndex = (index) => {
    return index < images.length - 1 ? index + 1 : 0;
  };

  // Get index at offset (negative = previous, positive = next, with wrapping)
  const getIndexAtOffset = (index, offset) => {
    if (offset === 0) return index;
    let result = index;
    for (let i = 0; i < Math.abs(offset); i++) {
      result = offset > 0 ? getNextIndex(result) : getPreviousIndex(result);
    }
    return result;
  };

  // Load image (convert HEIC if needed)
  const loadImage = async (imagePath) => {
    if (!imagePath) {
      setImageSrc(null);
      return;
    }

    setIsLoading(true);
    setImageError(false);

    try {
      if (isHeicFile(imagePath)) {
        // Convert HEIC
        const result = await ipcRenderer.invoke('convert-heic', imagePath);
        if (result.converted && result.dataUrl) {
          setImageSrc(result.dataUrl);
        } else {
          setImageError(true);
          console.error('Failed to convert HEIC:', result.error);
        }
      } else {
        // Regular image
        setImageSrc(`file://${imagePath.replace(/\\/g, '/')}`);
      }
    } catch (error) {
      console.error('Error loading image:', error);
      setImageError(true);
    } finally {
      setIsLoading(false);
    }
  };

  // Prefetch previous 2 and next 2 HEIC images (non-blocking, fire and forget)
  const prefetchAdjacentHeicImages = (index) => {
    const pathsToKeep = [images[index]]; // Current image
    
    // Previous 2 and next 2 indices (with wrapping)
    const prev1Index = getIndexAtOffset(index, -1);
    const prev2Index = getIndexAtOffset(index, -2);
    const next1Index = getIndexAtOffset(index, 1);
    const next2Index = getIndexAtOffset(index, 2);
    
    const toPrefetch = [
      { idx: prev2Index, label: 'prev2' },
      { idx: prev1Index, label: 'prev1' },
      { idx: next1Index, label: 'next1' },
      { idx: next2Index, label: 'next2' }
    ];
    
    toPrefetch.forEach(({ idx, label }) => {
      const imagePath = images[idx];
      if (imagePath && isHeicFile(imagePath)) {
        pathsToKeep.push(imagePath);
        ipcRenderer.invoke('convert-heic', imagePath)
          .then(() => {
            console.log(`Prefetched ${label} HEIC: ${path.basename(imagePath)}`);
          })
          .catch(error => {
            console.error(`Error prefetching ${label} HEIC:`, error);
          });
      }
    });
    
    // Clean cache - keep only current + previous 2 + next 2 (non-blocking)
    ipcRenderer.invoke('clean-heic-cache', pathsToKeep).catch(err => {
      console.error('Error cleaning cache:', err);
    });
  };

  // Load current image when index changes
  React.useEffect(() => {
    if (!currentImage) return;
    let cancelled = false;
    let prefetchTimer = null;

    loadImage(currentImage).then(() => {
      // Defer prefetch so the UI can paint the current image first; conversions run in a worker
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, currentImage]);

  const goToPrevious = () => {
    setCurrentIndex(prevIndex => {
      setImageError(false);
      if (prevIndex > 0) {
        return prevIndex - 1;
      }
      // Wrap to last image
      return images.length - 1;
    });
  };

  const goToNext = () => {
    setCurrentIndex(prevIndex => {
      setImageError(false);
      if (prevIndex < images.length - 1) {
        return prevIndex + 1;
      }
      // Wrap to first image
      return 0;
    });
  };

  React.useEffect(() => {
    const handleKeyPress = (event) => {
      if (event.key === 'ArrowLeft') {
        setCurrentIndex(prevIndex => {
          setImageError(false);
          if (prevIndex > 0) {
            return prevIndex - 1;
          }
          // Wrap to last image
          return images.length - 1;
        });
      } else if (event.key === 'ArrowRight') {
        setCurrentIndex(prevIndex => {
          setImageError(false);
          if (prevIndex < images.length - 1) {
            return prevIndex + 1;
          }
          // Wrap to first image
          return 0;
        });
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => {
      window.removeEventListener('keydown', handleKeyPress);
    };
  }, [images.length]);

  const buttonStyle = {
    padding: '12px 24px',
    fontSize: '16px',
    fontWeight: 'bold',
    color: 'white',
    backgroundColor: '#667eea',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
    transition: 'all 0.2s ease'
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      backgroundColor: '#1a1a1a'
    }}>
      {/* Header */}
      <div style={{
        padding: '15px 20px',
        backgroundColor: '#2a2a2a',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottom: '1px solid #333',
        gap: '12px',
        flexWrap: 'wrap'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            onClick={onBack}
            style={{
              padding: '8px 16px',
              fontSize: '14px',
              color: 'white',
              backgroundColor: '#555',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            ← Back
          </button>
          {album ? (
            <>
              <button
                onClick={handleCopyAlbumToFolder}
                style={{
                  padding: '8px 16px',
                  fontSize: '14px',
                  color: 'white',
                  backgroundColor: '#2a7',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Copy all to folder
              </button>
              <button
                onClick={handleRemoveFromAlbum}
                style={{
                  padding: '8px 16px',
                  fontSize: '14px',
                  color: 'white',
                  backgroundColor: '#c44',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Remove from album
              </button>
            </>
          ) : (
            <button
              onClick={openAddToAlbumModal}
              style={{
                padding: '8px 16px',
                fontSize: '14px',
                color: 'white',
                backgroundColor: '#764ba2',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Add to album
            </button>
          )}
        </div>
        <div style={{ color: 'white', fontSize: '16px' }}>
          {currentIndex + 1} / {images.length}
        </div>
        <div style={{ color: '#888', fontSize: '14px', maxWidth: '400px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {currentImage ? path.basename(currentImage) : ''}
        </div>
      </div>

      {copyToFolderNotification && (
        <div style={{
          padding: '8px 20px',
          fontSize: '14px',
          backgroundColor: copyToFolderNotification.type === 'success' ? 'rgba(0,150,80,0.3)' : 'rgba(200,0,0,0.3)',
          color: 'white',
          borderBottom: '1px solid #333'
        }}>
          {copyToFolderNotification.type === 'success' && `Copied ${copyToFolderNotification.count} image${copyToFolderNotification.count !== 1 ? 's' : ''} to folder.`}
          {copyToFolderNotification.type === 'error' && `Copy failed: ${copyToFolderNotification.message}`}
        </div>
      )}

      {/* Image Display Area */}
      <div style={{
        flex: 1,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '20px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {isLoading && (
          <div style={{ color: '#888', fontSize: '18px' }}>
            Loading...
          </div>
        )}
        {!isLoading && imageSrc && (
          <img
            src={imageSrc}
            alt={`Photo ${currentIndex + 1}`}
            style={{
              maxWidth: '100%',
              maxHeight: '100%',
              objectFit: 'contain',
              display: imageError ? 'none' : 'block'
            }}
            onError={() => {
              console.error('Error loading image:', imageSrc);
              setImageError(true);
            }}
          />
        )}
        {imageError && (
          <div style={{
            color: '#888',
            fontSize: '18px',
            textAlign: 'center'
          }}>
            Unable to load image
            <br />
            <span style={{ fontSize: '14px' }}>{currentImage ? path.basename(currentImage) : ''}</span>
          </div>
        )}
      </div>

      {/* Navigation Controls */}
      <div style={{
        padding: '20px',
        display: 'flex',
        justifyContent: 'center',
        gap: '20px',
        backgroundColor: '#2a2a2a',
        borderTop: '1px solid #333'
      }}>
        <button
          onClick={goToPrevious}
          style={buttonStyle}
          onMouseOver={(e) => {
            e.target.style.backgroundColor = '#5568d3';
            e.target.style.transform = 'translateY(-2px)';
          }}
          onMouseOut={(e) => {
            e.target.style.backgroundColor = '#667eea';
            e.target.style.transform = 'translateY(0)';
          }}
        >
          ← Previous
        </button>
        <button
          onClick={goToNext}
          style={buttonStyle}
          onMouseOver={(e) => {
            e.target.style.backgroundColor = '#5568d3';
            e.target.style.transform = 'translateY(-2px)';
          }}
          onMouseOut={(e) => {
            e.target.style.backgroundColor = '#667eea';
            e.target.style.transform = 'translateY(0)';
          }}
        >
          Next →
        </button>
      </div>

      {/* Add to album modal */}
      {addToAlbumModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <div style={{
            backgroundColor: '#2a2a2a',
            padding: '24px',
            borderRadius: '12px',
            minWidth: '320px',
            maxWidth: '400px',
            maxHeight: '80vh',
            overflow: 'auto',
            boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
            border: '1px solid #444'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ color: 'white', fontSize: '18px', margin: 0 }}>Add to album</h3>
              <button
                onClick={() => { setAddToAlbumModalOpen(false); setAddToAlbumNotification(null); }}
                style={{
                  padding: '4px 10px',
                  fontSize: '14px',
                  color: 'white',
                  backgroundColor: '#555',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
            </div>
            {addToAlbumNotification && (
              <div style={{
                padding: '10px 14px',
                marginBottom: '12px',
                borderRadius: '6px',
                fontSize: '14px',
                backgroundColor: addToAlbumNotification.type === 'already' ? 'rgba(200,150,0,0.25)' : addToAlbumNotification.type === 'error' ? 'rgba(200,0,0,0.25)' : 'rgba(0,150,0,0.25)',
                color: 'white'
              }}>
                {addToAlbumNotification.type === 'already' && `This photo is already in "${addToAlbumNotification.albumName}".`}
                {addToAlbumNotification.type === 'added' && `Added to "${addToAlbumNotification.albumName}".`}
                {addToAlbumNotification.type === 'error' && `Failed to add to "${addToAlbumNotification.albumName}".`}
              </div>
            )}
            {albums.length === 0 ? (
              <p style={{ color: '#888', fontSize: '14px' }}>No albums yet. Create one from the welcome screen.</p>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {albums.map((album) => (
                  <li key={album.id} style={{ marginBottom: '8px' }}>
                    <button
                      type="button"
                      onClick={() => handleAddToAlbum(album)}
                      style={{
                        width: '100%',
                        padding: '12px 16px',
                        fontSize: '15px',
                        color: 'white',
                        backgroundColor: 'rgba(255,255,255,0.1)',
                        border: '1px solid #444',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        textAlign: 'left',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <span>{album.name}</span>
                      <span style={{ fontSize: '13px', color: '#888' }}>
                        {album.images ? album.images.length : 0} photo{album.images && album.images.length !== 1 ? 's' : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
