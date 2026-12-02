import { app, BrowserWindow, dialog, session } from 'electron'
import { join } from 'node:path'
import { WorshipSyncDatabase } from './database/database'
import { registerIpc } from './ipc'

let operatorWindow: BrowserWindow | null = null
let outputWindow: BrowserWindow | null = null
let database: WorshipSyncDatabase | null = null
let unregisterIpc: (() => void) | null = null

if (process.env.WORSHIPSYNC_USER_DATA_DIR) app.setPath('userData', process.env.WORSHIPSYNC_USER_DATA_DIR)

function secureWindow(window: BrowserWindow): void {
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event, url) => {
    const current = window.webContents.getURL()
    if (url !== current) event.preventDefault()
  })
}

async function loadRenderer(window: BrowserWindow, hash?: string): Promise<void> {
  if (process.env.ELECTRON_RENDERER_URL) {
    await window.loadURL(`${process.env.ELECTRON_RENDERER_URL}${hash ? `#${hash}` : ''}`)
  } else {
    await window.loadFile(join(__dirname, '../renderer/index.html'), hash ? { hash } : undefined)
  }
}

function createOperatorWindow(): BrowserWindow {
  const window = new BrowserWindow({
    title: 'WorshipSync by EC7 Studios',
    width: 1540,
    height: 960,
    minWidth: 1120,
    minHeight: 720,
    backgroundColor: '#090d18',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  secureWindow(window)
  window.once('ready-to-show', () => window.show())
  void loadRenderer(window).catch((error: unknown) => {
    dialog.showErrorBox('WorshipSync could not load', error instanceof Error ? error.message : String(error))
    window.destroy()
  })
  window.on('closed', () => { operatorWindow = null })
  return window
}

function openOutputWindow(): void {
  if (outputWindow && !outputWindow.isDestroyed()) {
    outputWindow.focus()
    return
  }
  outputWindow = new BrowserWindow({
    title: 'WorshipSync Output',
    width: 1280,
    height: 720,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/output.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  secureWindow(outputWindow)
  void loadRenderer(outputWindow, '/output').catch((error: unknown) => {
    dialog.showErrorBox('Output window could not load', error instanceof Error ? error.message : String(error))
    outputWindow?.destroy()
  })
  outputWindow.on('closed', () => { outputWindow = null })
}

function closeOutputWindow(): void {
  outputWindow?.close()
}

void app.whenReady().then(() => {
  session.defaultSession.setPermissionCheckHandler(() => false)
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
  database = new WorshipSyncDatabase(join(app.getPath('userData'), 'worshipsync.sqlite3'))
  unregisterIpc = registerIpc(database, openOutputWindow, closeOutputWindow, (webContentsId) => {
    if (operatorWindow?.webContents.id === webContentsId) return 'operator'
    if (outputWindow?.webContents.id === webContentsId) return 'output'
    return null
  })
  operatorWindow = createOperatorWindow()

  app.on('activate', () => {
    if (!operatorWindow) operatorWindow = createOperatorWindow()
  })
}).catch((error: unknown) => {
  dialog.showErrorBox('WorshipSync failed to start', error instanceof Error ? error.message : String(error))
  app.quit()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  unregisterIpc?.()
  database?.close()
})
