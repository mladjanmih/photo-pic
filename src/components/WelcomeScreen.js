const { ipcRenderer } = require('electron');

const WelcomeScreen = ({ onFolderSelected, onAlbumSelected }) => {
  const [isLoading, setIsLoading] = React.useState(false);
  const [albums, setAlbums] = React.useState([]);
  const [showCreateAlbumForm, setShowCreateAlbumForm] = React.useState(false);
  const [newAlbumName, setNewAlbumName] = React.useState('');

  const loadAlbums = React.useCallback(async () => {
    try {
      const list = await ipcRenderer.invoke('get-albums');
      setAlbums(list || []);
    } catch (err) {
      console.error('Error loading albums:', err);
      setAlbums([]);
    }
  }, []);

  React.useEffect(() => {
    loadAlbums();
  }, [loadAlbums]);

  const handleSelectFolder = async () => {
    setIsLoading(true);
    try {
      const result = await ipcRenderer.invoke('select-folder');
      if (result && result.images.length > 0) {
        onFolderSelected(result.images);
      } else if (result && result.images.length === 0) {
        alert('No images found in the selected folder. Please select a folder with JPG, PNG, or HEIC images.');
      }
    } catch (error) {
      console.error('Error selecting folder:', error);
      alert('Error selecting folder. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateAlbumClick = () => {
    setNewAlbumName('');
    setShowCreateAlbumForm(true);
  };

  const handleCreateAlbumSubmit = async (e) => {
    e.preventDefault();
    const name = newAlbumName.trim();
    if (!name) return;
    try {
      const list = await ipcRenderer.invoke('get-albums');
      const newAlbum = {
        id: String(Date.now()),
        name,
        images: []
      };
      const updated = [...(list || []), newAlbum];
      await ipcRenderer.invoke('save-albums', updated);
      await loadAlbums();
      setShowCreateAlbumForm(false);
      setNewAlbumName('');
    } catch (err) {
      console.error('Error creating album:', err);
      alert('Failed to create album. Please try again.');
    }
  };

  const handleCreateAlbumCancel = () => {
    setShowCreateAlbumForm(false);
    setNewAlbumName('');
  };

  const handleOpenAlbum = (album) => {
    if (album.images && album.images.length > 0) {
      onAlbumSelected(album);
    } else {
      alert('This album has no images yet. Add images later.');
    }
  };

  const buttonBase = {
    padding: '15px 30px',
    fontSize: '18px',
    fontWeight: 'bold',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    boxShadow: '0 4px 6px rgba(0,0,0,0.3)',
    transition: 'all 0.3s ease'
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'flex-start',
      alignItems: 'center',
      height: '100vh',
      gap: '20px',
      padding: '40px 20px',
      overflow: 'auto'
    }}>
      <h1 style={{
        color: 'white',
        fontSize: '36px',
        fontWeight: 'bold',
        textShadow: '2px 2px 4px rgba(0,0,0,0.3)',
        marginBottom: '10px'
      }}>
        Photo Pic
      </h1>
      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', justifyContent: 'center' }}>
        <button
          onClick={handleSelectFolder}
          disabled={isLoading}
          style={{
            ...buttonBase,
            backgroundColor: isLoading ? '#999' : '#667eea',
            opacity: isLoading ? 0.7 : 1
          }}
          onMouseOver={(e) => {
            if (!isLoading) {
              e.target.style.backgroundColor = '#5568d3';
              e.target.style.transform = 'translateY(-2px)';
              e.target.style.boxShadow = '0 6px 8px rgba(0,0,0,0.4)';
            }
          }}
          onMouseOut={(e) => {
            if (!isLoading) {
              e.target.style.backgroundColor = '#667eea';
              e.target.style.transform = 'translateY(0)';
              e.target.style.boxShadow = '0 4px 6px rgba(0,0,0,0.3)';
            }
          }}
        >
          {isLoading ? 'Selecting...' : 'Open Folder'}
        </button>
        <button
          onClick={handleCreateAlbumClick}
          style={{
            ...buttonBase,
            backgroundColor: '#764ba2'
          }}
          onMouseOver={(e) => {
            e.target.style.backgroundColor = '#6a4190';
            e.target.style.transform = 'translateY(-2px)';
            e.target.style.boxShadow = '0 6px 8px rgba(0,0,0,0.4)';
          }}
          onMouseOut={(e) => {
            e.target.style.backgroundColor = '#764ba2';
            e.target.style.transform = 'translateY(0)';
            e.target.style.boxShadow = '0 4px 6px rgba(0,0,0,0.3)';
          }}
        >
          Create Photo Album
        </button>
      </div>

      {showCreateAlbumForm && (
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
          <form
            onSubmit={handleCreateAlbumSubmit}
            style={{
              backgroundColor: '#2a2a2a',
              padding: '24px',
              borderRadius: '12px',
              minWidth: '320px',
              boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
              border: '1px solid #444'
            }}
          >
            <h3 style={{ color: 'white', marginBottom: '16px', fontSize: '18px' }}>
              New album name
            </h3>
            <input
              type="text"
              value={newAlbumName}
              onChange={(e) => setNewAlbumName(e.target.value)}
              placeholder="Enter album name"
              autoFocus
              style={{
                width: '100%',
                padding: '12px 14px',
                fontSize: '16px',
                borderRadius: '6px',
                border: '1px solid #555',
                backgroundColor: '#1a1a1a',
                color: 'white',
                marginBottom: '16px',
                boxSizing: 'border-box'
              }}
            />
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={handleCreateAlbumCancel}
                style={{
                  ...buttonBase,
                  padding: '10px 20px',
                  fontSize: '14px',
                  backgroundColor: '#555'
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newAlbumName.trim()}
                style={{
                  ...buttonBase,
                  padding: '10px 20px',
                  fontSize: '14px',
                  backgroundColor: newAlbumName.trim() ? '#764ba2' : '#555',
                  cursor: newAlbumName.trim() ? 'pointer' : 'not-allowed'
                }}
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {albums.length > 0 && (
        <div style={{
          width: '100%',
          maxWidth: '560px',
          marginTop: '20px'
        }}>
          <h2 style={{
            color: 'rgba(255,255,255,0.9)',
            fontSize: '20px',
            fontWeight: '600',
            marginBottom: '12px',
            textAlign: 'center'
          }}>
            Your Albums
          </h2>
          <ul style={{
            listStyle: 'none',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}>
            {albums.map((album) => (
              <li key={album.id}>
                <button
                  onClick={() => handleOpenAlbum(album)}
                  style={{
                    width: '100%',
                    padding: '14px 20px',
                    fontSize: '16px',
                    color: 'white',
                    backgroundColor: 'rgba(255,255,255,0.15)',
                    border: '1px solid rgba(255,255,255,0.25)',
                    borderRadius: '8px',
                    cursor: album.images && album.images.length > 0 ? 'pointer' : 'default',
                    textAlign: 'left',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    transition: 'all 0.2s ease'
                  }}
                  onMouseOver={(e) => {
                    if (album.images && album.images.length > 0) {
                      e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.25)';
                      e.currentTarget.style.borderColor = 'rgba(255,255,255,0.4)';
                    }
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.15)';
                    e.currentTarget.style.borderColor = 'rgba(255,255,255,0.25)';
                  }}
                >
                  <span>{album.name}</span>
                  <span style={{ fontSize: '14px', opacity: 0.8 }}>
                    {album.images ? album.images.length : 0} photo{album.images && album.images.length !== 1 ? 's' : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
