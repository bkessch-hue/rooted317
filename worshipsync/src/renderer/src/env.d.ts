import type { OutputApi, WorshipSyncApi } from '../../shared/api'

declare global {
  interface Window {
    worshipSync: WorshipSyncApi
    worshipSyncOutput: OutputApi
  }
}

export {}
