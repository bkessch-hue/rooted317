import type { Presentation, ServicePlan, Song } from '../../shared/domain'

export function createSong(): Song {
  const id = crypto.randomUUID()
  const sectionId = crypto.randomUUID()
  const now = new Date().toISOString()
  return {
    id, title: 'Untitled Song', author: '', copyright: '', ccliNumber: '', key: '', bpm: null,
    timeSignature: '4/4', language: 'en', favorite: false,
    sections: [{ id: sectionId, songId: id, type: 'verse', label: 'Verse 1', lyrics: '', position: 0 }],
    arrangement: [sectionId], createdAt: now, updatedAt: now
  }
}

export function createPresentation(): Presentation {
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  return {
    id, name: 'Untitled Presentation', aspectRatio: '16:9', width: 1920, height: 1080,
    slides: [{ id: crypto.randomUUID(), presentationId: id, title: 'Opening', body: 'Add your message', notes: '', background: '#121a31', foreground: '#ffffff', position: 0 }],
    createdAt: now, updatedAt: now
  }
}

export function createServicePlan(): ServicePlan {
  const now = new Date().toISOString()
  return { id: crypto.randomUUID(), name: 'New Service', scheduledAt: null, rehearsalNotes: '', items: [], createdAt: now, updatedAt: now }
}
