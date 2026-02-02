import React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';

const { ipcRenderer } = window.require('electron');

export default function WelcomeScreen({ onFolderSelected, onAlbumSelected }) {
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
        images: [],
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
    onAlbumSelected(album);
  };

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        minHeight: '100vh',
        gap: 2,
        py: 5,
        px: 2,
        overflow: 'auto',
      }}
    >
      <Typography variant="h4" component="h1" gutterBottom fontWeight="bold">
        Photo Pic
      </Typography>
      <Stack direction="row" spacing={2} flexWrap="wrap" justifyContent="center" useFlexGap>
        <Button
          variant="contained"
          color="primary"
          size="large"
          disabled={isLoading}
          onClick={handleSelectFolder}
        >
          {isLoading ? 'Selecting...' : 'Open Folder'}
        </Button>
        <Button
          variant="contained"
          color="secondary"
          size="large"
          onClick={handleCreateAlbumClick}
        >
          Create Photo Album
        </Button>
      </Stack>

      <Dialog open={showCreateAlbumForm} onClose={handleCreateAlbumCancel} maxWidth="xs" fullWidth>
        <form onSubmit={handleCreateAlbumSubmit}>
          <DialogTitle>New album name</DialogTitle>
          <DialogContent>
            <TextField
              autoFocus
              fullWidth
              margin="dense"
              label="Album name"
              placeholder="Enter album name"
              value={newAlbumName}
              onChange={(e) => setNewAlbumName(e.target.value)}
              variant="outlined"
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCreateAlbumCancel}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={!newAlbumName.trim()}>
              Create
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {albums.length > 0 && (
        <Box sx={{ width: '100%', maxWidth: 560, mt: 3 }}>
          <Typography variant="h6" component="h2" align="center" gutterBottom>
            Your Albums
          </Typography>
          <List>
            {albums.map((album) => (
              <ListItemButton
                key={album.id}
                onClick={() => handleOpenAlbum(album)}
              >
                <ListItemText
                  primary={album.name}
                  secondary={
                    album.images
                      ? `${album.images.length} photo${album.images.length !== 1 ? 's' : ''}`
                      : '0 photos'
                  }
                />
              </ListItemButton>
            ))}
          </List>
        </Box>
      )}
    </Box>
  );
}
