import { BrowserWindow, ipcMain, screen, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import { presentationSchema, servicePlanSchema, settingsPatchSchema, songSchema } from '../shared/domain'
import { reduceOutput } from '../shared/output'
import type { OutputCommand } from '../shared/output'
import { WorshipSyncDatabase } from './database/database'
import { canInvoke, payloadSize, type RendererRole } from './ipcPolicy'
import { MediaService } from './mediaService'
import { BibleService } from './bibleService'

const uuidSchema = z.string().uuid()
const outputCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('go-live'), presentation: presentationSchema, slideIndex: z.number().int().nonnegative() }),
  z.object({ type: z.literal('next'), presentation: presentationSchema }),
  z.object({ type: z.literal('previous'), presentation: presentationSchema }),
  z.object({ type: z.literal('toggle-freeze') }),
  z.object({ type: z.literal('toggle-blackout') }),
  z.object({ type: z.literal('toggle-clear-text') }),
  z.object({ type: z.literal('toggle-clear-background') }),
  z.object({ type: z.literal('toggle-clear-media') }),
  z.object({ type: z.literal('toggle-clear-audio') }),
  z.object({ type: z.literal('toggle-clear-messages') }),
  z.object({ type: z.literal('restore-output') }),
  z.object({ type: z.literal('clear-all') })
])

type Handler = [string, readonly RendererRole[], (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown]

export function registerIpc(
  database: WorshipSyncDatabase,
  openOutput: (displayId?: number) => void,
  closeOutput: () => void,
  getRole: (webContentsId: number) => RendererRole | null,
  media: MediaService,
  bible: BibleService
): () => void {
  const operatorOnly = ['operator'] as const
  const allWindows = ['operator', 'output'] as const
  const handlers: Handler[] = [
    ['system:health', operatorOnly, () => database.getHealth()],
    ['dashboard:stats', operatorOnly, () => database.getStats()],
    ['library:install-starter', operatorOnly, () => media.installStarterLibrary()],
    ['bible:list-translations', operatorOnly, () => database.listBibleTranslations()],
    ['bible:import-translation', operatorOnly, () => bible.importTranslation()],
    ['bible:search', operatorOnly, (_event, translationId, query) => database.searchBible(uuidSchema.parse(translationId), z.string().trim().min(2).max(200).parse(query))],
    ['screens:list', operatorOnly, () => { const primary=screen.getPrimaryDisplay().id; return screen.getAllDisplays().map((display,index)=>({id:display.id,label:`Display ${index+1}`,width:display.bounds.width,height:display.bounds.height,x:display.bounds.x,y:display.bounds.y,primary:display.id===primary})) }],
    ['songs:list', operatorOnly, () => database.listSongs()],
    ['songs:save', operatorOnly, (_event, value) => database.saveSong(songSchema.parse(value))],
    ['songs:remove', operatorOnly, (_event, id) => database.removeSong(uuidSchema.parse(id))],
    ['presentations:list', operatorOnly, () => database.listPresentations()],
    ['presentations:save', operatorOnly, (_event, value) => database.savePresentation(presentationSchema.parse(value))],
    ['presentations:remove', operatorOnly, (_event, id) => database.removePresentation(uuidSchema.parse(id))],
    ['media:list', operatorOnly, () => database.listMedia()],
    ['media:import', operatorOnly, () => media.importFiles()],
    ['media:relink', operatorOnly, (_event, id) => media.relink(uuidSchema.parse(id))],
    ['media:rename', operatorOnly, (_event, id, name) => database.renameMedia(uuidSchema.parse(id), z.string().trim().min(1).max(240).parse(name))],
    ['media:remove', operatorOnly, (_event, id) => media.remove(uuidSchema.parse(id))],
    ['services:list', operatorOnly, () => database.listServices()],
    ['services:save', operatorOnly, (_event, value) => database.saveService(servicePlanSchema.parse(value))],
    ['services:remove', operatorOnly, (_event, id) => database.removeService(uuidSchema.parse(id))],
    ['settings:get-all', operatorOnly, () => database.getSettings()],
    ['settings:patch', operatorOnly, (_event, value) => database.patchSettings(settingsPatchSchema.parse(value))],
    ['output:get-state', allWindows, () => database.getOutputState()],
    ['output:command', operatorOnly, (_event, value) => {
      const command = outputCommandSchema.parse(value) as OutputCommand
      const previous = database.getOutputState()
      const state = reduceOutput(previous, command)
      if (state === previous) return state
      database.setOutputState(state)
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
          try { window.webContents.send('output:changed', state) } catch { /* Persistence already succeeded. */ }
        }
      }
      return state
    }],
    ['output:open-window', operatorOnly, (_event, displayId) => openOutput(displayId===undefined?undefined:z.number().int().parse(displayId))],
    ['output:close-window', operatorOnly, () => closeOutput()]
  ]

  for (const [channel, roles, handler] of handlers) {
    ipcMain.handle(channel, async (...args) => {
      try {
        const [event, ...payload] = args
        const role = getRole(event.sender.id)
        if (!canInvoke(role, roles, event.senderFrame === event.sender.mainFrame)) throw new Error('IPC request denied')
        if (payloadSize(payload) > 5_000_000) throw new Error('IPC payload exceeds the 5 MB limit')
        return await handler(...args)
      } catch (error) {
        try { database.log('error', 'ipc', channel, { message: error instanceof Error ? error.message : String(error) }) } catch { /* Preserve the original error. */ }
        throw error
      }
    })
  }

  return () => handlers.forEach(([channel]) => ipcMain.removeHandler(channel))
}
