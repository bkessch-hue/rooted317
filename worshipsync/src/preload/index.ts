import { contextBridge, ipcRenderer } from 'electron'
import type { WorshipSyncApi } from '../shared/api'
import type { LiveSnapshot } from '../shared/output'

const api: WorshipSyncApi = {
  menu: {
    onCommand: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, command: string): void => listener(command)
      ipcRenderer.on('app:command', handler)
      return () => ipcRenderer.removeListener('app:command', handler)
    }
  },
  system: { health: () => ipcRenderer.invoke('system:health') },
  dashboard: { stats: () => ipcRenderer.invoke('dashboard:stats') },
  library: { installStarter: () => ipcRenderer.invoke('library:install-starter') },
  bible: {
    listTranslations: () => ipcRenderer.invoke('bible:list-translations'),
    importTranslation: () => ipcRenderer.invoke('bible:import-translation'),
    search: (translationId, query) => ipcRenderer.invoke('bible:search', translationId, query)
  },
  screens: { list: () => ipcRenderer.invoke('screens:list') },
  songs: {
    list: () => ipcRenderer.invoke('songs:list'),
    save: (song) => ipcRenderer.invoke('songs:save', song),
    remove: (id) => ipcRenderer.invoke('songs:remove', id)
  },
  presentations: {
    list: () => ipcRenderer.invoke('presentations:list'),
    save: (presentation) => ipcRenderer.invoke('presentations:save', presentation),
    remove: (id) => ipcRenderer.invoke('presentations:remove', id)
  },
  media: {
    list: () => ipcRenderer.invoke('media:list'),
    importFiles: () => ipcRenderer.invoke('media:import'),
    relink: (id) => ipcRenderer.invoke('media:relink', id),
    rename: (id, name) => ipcRenderer.invoke('media:rename', id, name),
    remove: (id) => ipcRenderer.invoke('media:remove', id),
    url: (id) => `worshipsync-media://asset/${id}`
  },
  services: {
    list: () => ipcRenderer.invoke('services:list'),
    save: (plan) => ipcRenderer.invoke('services:save', plan),
    remove: (id) => ipcRenderer.invoke('services:remove', id)
  },
  settings: {
    getAll: () => ipcRenderer.invoke('settings:get-all'),
    patch: (values) => ipcRenderer.invoke('settings:patch', values)
  },
  output: {
    getState: () => ipcRenderer.invoke('output:get-state'),
    command: (command) => ipcRenderer.invoke('output:command', command),
    openWindow: (displayId) => ipcRenderer.invoke('output:open-window', displayId),
    closeWindow: () => ipcRenderer.invoke('output:close-window'),
    onChanged: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, state: LiveSnapshot): void => listener(state)
      ipcRenderer.on('output:changed', handler)
      return () => ipcRenderer.removeListener('output:changed', handler)
    }
  }
}

contextBridge.exposeInMainWorld('worshipSync', api)
