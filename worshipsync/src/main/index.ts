import { app, BrowserWindow, dialog, Menu, net, protocol, screen, session, type MenuItemConstructorOptions } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { existsSync } from 'node:fs'
import { WorshipSyncDatabase } from './database/database'
import { registerIpc } from './ipc'
import { MediaService } from './mediaService'
import { BibleService } from './bibleService'

let operatorWindow: BrowserWindow | null = null
let outputWindow: BrowserWindow | null = null
let database: WorshipSyncDatabase | null = null
let unregisterIpc: (() => void) | null = null

if (process.env.WORSHIPSYNC_USER_DATA_DIR) app.setPath('userData', process.env.WORSHIPSYNC_USER_DATA_DIR)
protocol.registerSchemesAsPrivileged([{ scheme: 'worshipsync-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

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

function openOutputWindow(displayId?: number): void {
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
  if (displayId !== undefined) {
    const display = screen.getAllDisplays().find((candidate) => candidate.id === displayId)
    if (display) { outputWindow.setBounds(display.bounds); outputWindow.setFullScreen(true) }
  }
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

function installApplicationMenu(): void {
  const command = (name: string): void => operatorWindow?.webContents.send('app:command', name)
  const unavailable = { label: 'Unavailable in this build', enabled: false }
  const template: MenuItemConstructorOptions[] = [
    { label: 'File', submenu: [
      { label: 'Open Production', accelerator: 'CmdOrCtrl+1', click: () => command('navigate.production') },
      { label: 'Open Service Planner', accelerator: 'CmdOrCtrl+7', click: () => command('navigate.services') },
      { type: 'separator' }, { role: 'close' }
    ] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [
      { label: 'Production Workspace', click: () => command('navigate.production') },
      { label: 'Overview Workspace', click: () => command('navigate.overview') },
      { type: 'separator' }, { role: 'togglefullscreen' }
    ] },
    { label: 'Insert', submenu: [
      { label: 'Presentation...', click: () => command('navigate.presentations') },
      { label: 'Media...', click: () => command('navigate.media') },
      { label: 'Song...', click: () => command('navigate.songs') }
    ] },
    { label: 'Presentation', submenu: [
      { label: 'Go Live', accelerator: 'CmdOrCtrl+Return', click: () => command('production.go-live') },
      { label: 'Previous Slide', accelerator: 'Left', click: () => command('production.previous') },
      { label: 'Next Slide', accelerator: 'Right', click: () => command('production.next') },
      { type: 'separator' },
      { label: 'Clear Text', accelerator: 'CmdOrCtrl+T', click: () => command('production.clear-text') },
      { label: 'Clear Background', accelerator: 'CmdOrCtrl+B', click: () => command('production.clear-background') },
      { label: 'Blackout', accelerator: 'CmdOrCtrl+Shift+B', click: () => command('production.blackout') },
      { label: 'Restore Output', accelerator: 'CmdOrCtrl+Shift+R', click: () => command('production.restore') }
    ] },
    { label: 'Bible', submenu: [{ label:'Open Bible Workspace', accelerator:'CmdOrCtrl+4', click:()=>command('navigate.bible') }] },
    { label: 'Media', submenu: [{ label: 'Open Media Library', accelerator: 'CmdOrCtrl+6', click: () => command('navigate.media') }] },
    { label: 'Screens', submenu: [{ label: 'Open Audience Output', click: () => openOutputWindow() }, unavailable] },
    { label: 'Music', submenu: [{ label: 'Songs & Lyrics', click: () => command('navigate.songs') }, unavailable] },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' }] },
    { label: 'Help', submenu: [
      { label: 'Open Overview', click: () => command('navigate.overview') },
      { type: 'separator' }, { role: 'about' }
    ] }
  ]
  if (process.platform === 'darwin') template.unshift({ label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'services' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] })
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

void app.whenReady().then(() => {
  session.defaultSession.setPermissionCheckHandler(() => false)
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
  database = new WorshipSyncDatabase(join(app.getPath('userData'), 'worshipsync.sqlite3'))
  const media = new MediaService(database, join(app.getPath('userData'), 'media'), () => operatorWindow)
  const bible = new BibleService(database, () => operatorWindow)
  protocol.handle('worshipsync-media', (request) => {
    const id = new URL(request.url).pathname.split('/').filter(Boolean)[0]
    const path = id ? database?.getMediaPath(id) : null
    if (!path || !existsSync(path)) return new Response('Media not found', { status: 404 })
    return net.fetch(pathToFileURL(path).toString())
  })
  unregisterIpc = registerIpc(database, openOutputWindow, closeOutputWindow, (webContentsId) => {
    if (operatorWindow?.webContents.id === webContentsId) return 'operator'
    if (outputWindow?.webContents.id === webContentsId) return 'output'
    return null
  }, media, bible)
  operatorWindow = createOperatorWindow()
  installApplicationMenu()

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
