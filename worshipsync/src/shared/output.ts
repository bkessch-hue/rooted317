import { z } from 'zod'
import { slideSchema, type Presentation, type Slide } from './domain'

export interface LiveSnapshot {
  presentationId: string | null
  presentationName: string
  slideId: string | null
  slideIndex: number
  slide: Slide | null
  frozen: boolean
  blackout: boolean
  clearText: boolean
  clearBackground: boolean
  clearMedia: boolean
  clearAudio: boolean
  clearMessages: boolean
  takenAt: string | null
  revision: number
}

export const liveSnapshotSchema = z.object({
  presentationId: z.string().uuid().nullable(),
  presentationName: z.string().max(240),
  slideId: z.string().uuid().nullable(),
  slideIndex: z.number().int().min(-1).max(2000),
  slide: slideSchema.nullable(),
  frozen: z.boolean(),
  blackout: z.boolean(),
  clearText: z.boolean(),
  clearBackground: z.boolean(),
  clearMedia: z.boolean(),
  clearAudio: z.boolean(),
  clearMessages: z.boolean(),
  takenAt: z.string().datetime().nullable(),
  revision: z.number().int().nonnegative()
})

export const emptyLiveSnapshot = (): LiveSnapshot => ({
  presentationId: null,
  presentationName: '',
  slideId: null,
  slideIndex: -1,
  slide: null,
  frozen: false,
  blackout: false,
  clearText: false,
  clearBackground: false,
  clearMedia: false,
  clearAudio: false,
  clearMessages: false,
  takenAt: null,
  revision: 0
})

export type OutputCommand =
  | { type: 'go-live'; presentation: Presentation; slideIndex: number }
  | { type: 'next'; presentation: Presentation }
  | { type: 'previous'; presentation: Presentation }
  | { type: 'toggle-freeze' }
  | { type: 'toggle-blackout' }
  | { type: 'toggle-clear-text' }
  | { type: 'toggle-clear-background' }
  | { type: 'toggle-clear-media' }
  | { type: 'toggle-clear-audio' }
  | { type: 'toggle-clear-messages' }
  | { type: 'restore-output' }
  | { type: 'clear-all' }

export function reduceOutput(state: LiveSnapshot, command: OutputCommand): LiveSnapshot {
  const changedAt = new Date().toISOString()
  if (command.type === 'toggle-freeze') return { ...state, frozen: !state.frozen, takenAt: changedAt, revision: state.revision + 1 }
  if (command.type === 'toggle-blackout') return { ...state, blackout: !state.blackout, takenAt: changedAt, revision: state.revision + 1 }
  if (command.type === 'toggle-clear-text') return { ...state, clearText: !state.clearText, takenAt: changedAt, revision: state.revision + 1 }
  if (command.type === 'toggle-clear-background') return { ...state, clearBackground: !state.clearBackground, takenAt: changedAt, revision: state.revision + 1 }
  if (command.type === 'toggle-clear-media') return { ...state, clearMedia: !state.clearMedia, takenAt: changedAt, revision: state.revision + 1 }
  if (command.type === 'toggle-clear-audio') return { ...state, clearAudio: !state.clearAudio, takenAt: changedAt, revision: state.revision + 1 }
  if (command.type === 'toggle-clear-messages') return { ...state, clearMessages: !state.clearMessages, takenAt: changedAt, revision: state.revision + 1 }
  if (command.type === 'restore-output') return { ...state, frozen: false, blackout: false, clearText: false, clearBackground: false, clearMedia: false, clearAudio: false, clearMessages: false, takenAt: changedAt, revision: state.revision + 1 }
  if (command.type === 'clear-all') return { ...emptyLiveSnapshot(), takenAt: changedAt, revision: state.revision + 1 }
  if (state.frozen && command.type !== 'go-live') return state

  const presentation = command.presentation
  if (command.type !== 'go-live' && state.presentationId !== presentation.id) return state
  const requestedIndex = command.type === 'go-live'
    ? command.slideIndex
    : state.slideIndex + (command.type === 'next' ? 1 : -1)
  const slideIndex = Math.max(0, Math.min(requestedIndex, presentation.slides.length - 1))
  const slide = presentation.slides[slideIndex] ?? null

  return {
    presentationId: presentation.id,
    presentationName: presentation.name,
    slideId: slide?.id ?? null,
    slideIndex: slide ? slideIndex : -1,
    slide: slide ? structuredClone(slide) : null,
    frozen: false,
    blackout: false,
    clearText: false,
    clearBackground: false,
    clearMedia: false,
    clearAudio: false,
    clearMessages: false,
    takenAt: changedAt,
    revision: state.revision + 1
  }
}
