import type { AppSettings, DashboardStats, Presentation, ServicePlan, Song } from './domain'
import type { LiveSnapshot, OutputCommand } from './output'

export interface WorshipSyncApi {
  menu: { onCommand(listener: (command: string) => void): () => void }
  system: { health(): Promise<{ database: 'healthy'; checkedAt: string }> }
  dashboard: { stats(): Promise<DashboardStats> }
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
    openWindow(): Promise<void>
    closeWindow(): Promise<void>
    onChanged(listener: (state: LiveSnapshot) => void): () => void
  }
}

export type OutputApi = Pick<WorshipSyncApi['output'], 'getState' | 'onChanged'>
