import { describe, expect, it } from 'vitest'
import { presentationSchema, settingsPatchSchema, songSchema } from './domain'

describe('domain validation', () => {
  it('rejects malformed song metadata', () => {
    const result = songSchema.safeParse({ title: '', bpm: 999 })
    expect(result.success).toBe(false)
  })

  it('rejects unsafe presentation dimensions and colors', () => {
    const result = presentationSchema.safeParse({
      id: crypto.randomUUID(), name: 'Test', aspectRatio: '16:9', width: 10, height: 10,
      slides: [{ id: crypto.randomUUID(), presentationId: crypto.randomUUID(), title: '', body: '', notes: '', background: 'red', foreground: '#ffffff', position: 0 }],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    })
    expect(result.success).toBe(false)
  })

  it('rejects child records and arrangements owned by another parent', () => {
    const songId = crypto.randomUUID()
    const sectionId = crypto.randomUUID()
    const result = songSchema.safeParse({
      id: songId, title: 'Test', author: '', copyright: '', ccliNumber: '', key: '', bpm: null,
      timeSignature: '4/4', language: 'en', favorite: false,
      sections: [{ id: sectionId, songId: crypto.randomUUID(), type: 'verse', label: 'Verse 1', lyrics: '', position: 0 }],
      arrangement: [crypto.randomUUID()], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    })
    expect(result.success).toBe(false)
  })

  it('accepts only implemented settings keys and bounded values', () => {
    expect(settingsPatchSchema.safeParse({ theme: 'light', autosaveInterval: 30 }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ aiApiKey: 'not-implemented' }).success).toBe(false)
  })
})
