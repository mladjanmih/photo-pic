import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider, createTheme, CssBaseline } from '@mui/material';
import WelcomeScreen from './components/WelcomeScreen';
import PhotoViewerScreen from './components/PhotoViewerScreen';

const darkTheme = createTheme({
  palette: {
    mode: 'dark',
  },
});

function App() {
  const [images, setImages] = React.useState(null);
  const [currentAlbum, setCurrentAlbum] = React.useState(null);

  const handleBack = () => {
    setImages(null);
    setCurrentAlbum(null);
  };

  const handleAlbumUpdated = (updatedAlbum) => {
    setCurrentAlbum(updatedAlbum);
    setImages(updatedAlbum.images || []);
  };

  const showViewer = (images && images.length > 0) || (currentAlbum && Array.isArray(images) && images.length === 0);
  if (showViewer) {
    return (
      <PhotoViewerScreen
        images={images}
        onBack={handleBack}
        album={currentAlbum}
        onAlbumUpdated={handleAlbumUpdated}
      />
    );
  }

  return (
    <WelcomeScreen
      onFolderSelected={(folderImages) => {
        setImages(folderImages);
        setCurrentAlbum(null);
      }}
      onAlbumSelected={(album) => {
        setImages(album.images || []);
        setCurrentAlbum(album);
      }}
    />
  );
}

const container = document.getElementById('root');
const root = ReactDOM.createRoot(container);
root.render(
  <ThemeProvider theme={darkTheme}>
    <CssBaseline />
    <App />
  </ThemeProvider>
);
