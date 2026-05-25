const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow () {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 1024,
    minHeight: 576,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false // For simple HTML5 games, allows easy integration later if needed
    },
    autoHideMenuBar: true, // Hide top menu bar on Windows/Linux
    title: "Bajrang Awakening"
  });

  // Remove default menu globally
  const { Menu } = require('electron');
  Menu.setApplicationMenu(null);

  // Load the index.html of the app.
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  
  // Maximize the window automatically
  mainWindow.maximize();
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});
