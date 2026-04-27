const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow () {
  const win = new BrowserWindow({
    width: 1024,
    height: 768,
    title: '圖片壓縮 Pro',
    autoHideMenuBar: true, // 隱藏原本的選單列，看起來更像原生軟體
    webPreferences: {
      nodeIntegration: true,
    }
  });

  // 載入 Vite 打包後的靜態 HTML
  win.loadFile(path.join(__dirname, 'dist', 'index.html'));
}

// 當 Electron 完成初始化時
app.whenReady().then(createWindow);

// 當所有視窗被關閉時（在 macOS 以外的系統上結束常駐）
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  // macOS 上若沒有開啟視窗則重新開啟一個
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
