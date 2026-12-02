import { contextBridge, ipcRenderer } from 'electron'
import type { OutputApi } from '../shared/api'
import type { LiveSnapshot } from '../shared/output'

const api: OutputApi = {
  getState: () => ipcRenderer.invoke('output:get-state'),
  onChanged: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, state: LiveSnapshot): void => listener(state)
    ipcRenderer.on('output:changed', handler)
    return () => ipcRenderer.removeListener('output:changed', handler)
  }
}

contextBridge.exposeInMainWorld('worshipSyncOutput', api)
