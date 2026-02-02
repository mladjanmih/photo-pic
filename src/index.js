const { createRoot } = ReactDOM;

// Import components
// Note: In a production setup with a build tool, these would be proper ES6 imports
// For now, we'll load them via script tags in index.html

const App = () => {
  const [images, setImages] = React.useState(null);
  const [currentAlbum, setCurrentAlbum] = React.useState(null);

  const handleBack = () => {
    setImages(null);
    setCurrentAlbum(null);
  };

  const handleAlbumUpdated = (updatedAlbum) => {
    setCurrentAlbum(updatedAlbum);
    setImages(updatedAlbum.images.length > 0 ? updatedAlbum.images : null);
    if (updatedAlbum.images.length === 0) {
      setCurrentAlbum(null);
    }
  };

  if (images && images.length > 0) {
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
        setImages(album.images);
        setCurrentAlbum(album);
      }}
    />
  );
};

const container = document.getElementById('root');
const root = createRoot(container);
root.render(<App />);
