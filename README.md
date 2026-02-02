# Photo Pic

A photo viewer and organizer app built with React and Electron.

## Getting Started

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn

### Installation

1. Install dependencies:
```bash
npm install
```

### Running the App

To start the Electron app:
```bash
npm start
```

Or:
```bash
npm run dev
```

## Development

The app uses:
- **Electron** - Desktop app framework
- **React** - UI library (loaded via CDN for simplicity)

## Project Structure

```
photo-pic/
├── main.js           # Electron main process
├── package.json      # Dependencies and scripts
├── public/
│   └── index.html   # HTML entry point
└── src/
    └── index.js     # React app entry point
```

## Next Steps

- Set up proper React build pipeline (Webpack/Vite)
- Add photo viewing capabilities
- Implement photo organization features
