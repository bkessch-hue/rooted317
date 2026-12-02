import { randomUUID } from 'node:crypto'
import { copyFileSync, mkdirSync, statSync, unlinkSync } from 'node:fs'
import { basename, extname, join, parse } from 'node:path'
import { dialog, type BrowserWindow } from 'electron'
import type { MediaAsset } from '../shared/domain'
import { WorshipSyncDatabase } from './database/database'
import { installStarterLibrary } from './starterLibrary'

const supportedMedia: Record<string, { type: MediaAsset['type']; mimeType: string }> = {
  '.jpg': { type: 'image', mimeType: 'image/jpeg' },
  '.jpeg': { type: 'image', mimeType: 'image/jpeg' },
  '.png': { type: 'image', mimeType: 'image/png' },
  '.gif': { type: 'image', mimeType: 'image/gif' },
  '.webp': { type: 'image', mimeType: 'image/webp' },
  '.svg': { type: 'image', mimeType: 'image/svg+xml' },
  '.mp4': { type: 'video', mimeType: 'video/mp4' },
  '.webm': { type: 'video', mimeType: 'video/webm' },
  '.mov': { type: 'video', mimeType: 'video/quicktime' },
  '.mp3': { type: 'audio', mimeType: 'audio/mpeg' },
  '.wav': { type: 'audio', mimeType: 'audio/wav' },
  '.m4a': { type: 'audio', mimeType: 'audio/mp4' },
  '.ogg': { type: 'audio', mimeType: 'audio/ogg' }
}

export function classifyMedia(filePath: string): { type: MediaAsset['type']; mimeType: string } | null {
  return supportedMedia[extname(filePath).toLowerCase()] ?? null
}

export class MediaService {
  constructor(
    private readonly database: WorshipSyncDatabase,
    private readonly storageDirectory: string,
    private readonly getWindow: () => BrowserWindow | null
  ) {
    mkdirSync(storageDirectory, { recursive: true })
  }

  async importFiles(): Promise<MediaAsset[]> {
    const window = this.getWindow()
    const options: Electron.OpenDialogOptions = {
      title: 'Import Media',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Supported Media', extensions: Object.keys(supportedMedia).map((extension) => extension.slice(1)) }]
    }
    const result = window && !window.isDestroyed() ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
    if (result.canceled) return []
    const imported: MediaAsset[] = []
    for (const sourcePath of result.filePaths) {
      const classification = classifyMedia(sourcePath)
      if (!classification) throw new Error(`Unsupported media format: ${extname(sourcePath) || 'unknown'}`)
      const id = randomUUID()
      const extension = extname(sourcePath).toLowerCase()
      const destination = join(this.storageDirectory, `${id}${extension}`)
      copyFileSync(sourcePath, destination)
      const now = new Date().toISOString()
      imported.push(this.database.saveMediaAsset({
        id,
        name: parse(sourcePath).name,
        type: classification.type,
        fileName: basename(sourcePath),
        mimeType: classification.mimeType,
        sizeBytes: statSync(destination).size,
        status: 'available',
        createdAt: now,
        updatedAt: now
      }, destination))
    }
    return imported
  }

  async relink(id: string): Promise<MediaAsset> {
    const current = this.database.listMedia().find((asset) => asset.id === id)
    if (!current) throw new Error('Media asset not found')
    const window = this.getWindow()
    const options: Electron.OpenDialogOptions = {
      title: `Relink ${current.name}`,
      properties: ['openFile'],
      filters: [{ name: 'Supported Media', extensions: Object.keys(supportedMedia).map((extension) => extension.slice(1)) }]
    }
    const result = window && !window.isDestroyed() ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
    if (result.canceled || !result.filePaths[0]) return current
    const sourcePath = result.filePaths[0]
    const classification = classifyMedia(sourcePath)
    if (!classification) throw new Error(`Unsupported media format: ${extname(sourcePath) || 'unknown'}`)
    const destination = join(this.storageDirectory, `${id}${extname(sourcePath).toLowerCase()}`)
    copyFileSync(sourcePath, destination)
    return this.database.saveMediaAsset({
      ...current,
      type: classification.type,
      fileName: basename(sourcePath),
      mimeType: classification.mimeType,
      sizeBytes: statSync(destination).size,
      status: 'available',
      updatedAt: new Date().toISOString()
    }, destination)
  }

  remove(id: string): void {
    const path = this.database.removeMedia(id)
    try { unlinkSync(path) } catch { /* Missing files can still be removed from the library. */ }
  }

  installStarterLibrary(): ReturnType<typeof installStarterLibrary> {
    return installStarterLibrary(this.database, this.storageDirectory)
  }
}
