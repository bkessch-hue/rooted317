import type { AppSettings, BibleTranslation, BibleVerseResult, ConnectedDisplay, DashboardStats, MediaAsset, Presentation, ServicePlan, Song, StarterInstallResult } from './domain'
import type { LiveSnapshot, OutputCommand } from './output'

export interface WorshipSyncApi {
  menu: { onCommand(listener: (command: string) => void): () => void }
  system: { health(): Promise<{ database: 'healthy'; checkedAt: string }> }
  dashboard: { stats(): Promise<DashboardStats> }
  library: { installStarter(): Promise<StarterInstallResult> }
  bible: {
    listTranslations(): Promise<BibleTranslation[]>
    importTranslation(): Promise<BibleTranslation | null>
    search(translationId: string, query: string): Promise<BibleVerseResult[]>
  }
  screens: { list(): Promise<ConnectedDisplay[]> }
  songs: {
    list(): Promise<Song[]>
    save(song: Song): Promise<Song>
    remove(id: string): Promise<void>
  }
  presentations: {
    list(): Promise<Presentation[]>
    save(presentation: Presentation): Promise<Presentation>
    remove(id: string): Promise<void>
  }
  media: {
    list(): Promise<MediaAsset[]>
    importFiles(): Promise<MediaAsset[]>
    relink(id: string): Promise<MediaAsset>
    rename(id: string, name: string): Promise<MediaAsset>
    remove(id: string): Promise<void>
    url(id: string): string
  }
  services: {
    list(): Promise<ServicePlan[]>
    save(plan: ServicePlan): Promise<ServicePlan>
    remove(id: string): Promise<void>
  }
  settings: {
    getAll(): Promise<AppSettings>
    patch(values: AppSettings): Promise<AppSettings>
  }
  output: {
    getState(): Promise<LiveSnapshot>
    command(command: OutputCommand): Promise<LiveSnapshot>
    openWindow(displayId?: number): Promise<void>
    closeWindow(): Promise<void>
    onChanged(listener: (state: LiveSnapshot) => void): () => void
  }
}

export type OutputApi = Pick<WorshipSyncApi['output'], 'getState' | 'onChanged'>
