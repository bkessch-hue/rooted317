import { describe, expect, it } from 'vitest'
import type { Presentation } from './domain'
import { emptyLiveSnapshot, reduceOutput } from './output'

const presentation: Presentation = {
  id: '343bcb78-8d95-4ae4-90ca-d81082fe18de',
  name: 'Sunday',
  aspectRatio: '16:9',
  width: 1920,
  height: 1080,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  slides: [
    { id: 'd75ae302-5fc4-4b4f-82dd-4c3d95b3856d', presentationId: '343bcb78-8d95-4ae4-90ca-d81082fe18de', title: 'One', body: 'Original', notes: '', background: '#12182b', foreground: '#ffffff', position: 0 },
    { id: 'ca5fa675-e671-4801-952b-b14fb75cc15b', presentationId: '343bcb78-8d95-4ae4-90ca-d81082fe18de', title: 'Two', body: 'Next', notes: '', background: '#12182b', foreground: '#ffffff', position: 1 }
  ]
}

describe('presentation output state', () => {
  it('takes an immutable preview snapshot live', () => {
    const live = reduceOutput(emptyLiveSnapshot(), { type: 'go-live', presentation, slideIndex: 0 })
    presentation.slides[0].body = 'Edited after take'
    expect(live.slide?.body).toBe('Original')
  })

  it('advances and clamps slide navigation', () => {
    const first = reduceOutput(emptyLiveSnapshot(), { type: 'go-live', presentation, slideIndex: 0 })
    const second = reduceOutput(first, { type: 'next', presentation })
    expect(second.slide?.title).toBe('Two')
    expect(reduceOutput(second, { type: 'next', presentation }).slideIndex).toBe(1)
    expect(reduceOutput(first, { type: 'previous', presentation }).slideIndex).toBe(0)
  })

  it('prevents navigation while frozen and supports emergency clear', () => {
    const live = reduceOutput(emptyLiveSnapshot(), { type: 'go-live', presentation, slideIndex: 0 })
    const frozen = reduceOutput(live, { type: 'toggle-freeze' })
    expect(reduceOutput(frozen, { type: 'next', presentation })).toBe(frozen)
    expect(reduceOutput(frozen, { type: 'clear-all' }).slide).toBeNull()
  })

  it('does not navigate or switch decks before an explicit take', () => {
    const empty = emptyLiveSnapshot()
    expect(reduceOutput(empty, { type: 'next', presentation })).toBe(empty)
    const live = reduceOutput(empty, { type: 'go-live', presentation, slideIndex: 0 })
    const other = { ...presentation, id: 'ed9f625d-6e25-45df-a1f4-056721aa55e7' }
    expect(reduceOutput(live, { type: 'next', presentation: other })).toBe(live)
  })

  it('updates revisions for observable output toggles', () => {
    const live = reduceOutput(emptyLiveSnapshot(), { type: 'go-live', presentation, slideIndex: 0 })
    const clearMedia = reduceOutput(live, { type: 'toggle-clear-media' })
    expect(clearMedia.clearMedia).toBe(true)
    expect(clearMedia.revision).toBe(live.revision + 1)
    expect(reduceOutput(clearMedia, { type: 'toggle-blackout' }).blackout).toBe(true)
  })

  it('restores all temporary output overrides without changing the live slide', () => {
    const live = reduceOutput(emptyLiveSnapshot(), { type: 'go-live', presentation, slideIndex: 0 })
    const cleared = reduceOutput(reduceOutput(live, { type: 'toggle-clear-text' }), { type: 'toggle-clear-background' })
    const restored = reduceOutput(reduceOutput(cleared, { type: 'toggle-blackout' }), { type: 'restore-output' })
    expect(restored).toMatchObject({ slideId: live.slideId, clearText: false, clearBackground: false, blackout: false, frozen: false })
  })
})
