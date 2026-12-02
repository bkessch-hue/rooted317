import { z } from 'zod'

const id = z.string().uuid()
const requiredText = z.string().trim().min(1).max(500)
const timestamp = z.string().datetime()

export const songSectionTypes = [
  'verse', 'chorus', 'bridge', 'pre-chorus', 'refrain', 'vamp', 'intro', 'ending', 'custom'
] as const

export const songSectionSchema = z.object({
  id,
  songId: id,
  type: z.enum(songSectionTypes),
  label: requiredText.max(80),
  lyrics: z.string().max(50_000),
  position: z.number().int().nonnegative()
})

export const songSchema = z.object({
  id,
  title: requiredText.max(240),
  author: z.string().trim().max(240),
  copyright: z.string().trim().max(500),
  ccliNumber: z.string().trim().max(80),
  key: z.string().trim().max(12),
  bpm: z.number().int().min(1).max(400).nullable(),
  timeSignature: z.string().regex(/^\d{1,2}\/\d{1,2}$/),
  language: z.string().trim().min(2).max(20),
  favorite: z.boolean(),
  sections: z.array(songSectionSchema).max(200),
  arrangement: z.array(id).max(500),
  createdAt: timestamp,
  updatedAt: timestamp
}).superRefine((song, context) => {
  const sectionIds = new Set(song.sections.map((section) => section.id))
  song.sections.forEach((section, index) => {
    if (section.songId !== song.id) context.addIssue({ code: 'custom', path: ['sections', index, 'songId'], message: 'Section does not belong to this song' })
  })
  song.arrangement.forEach((sectionId, index) => {
    if (!sectionIds.has(sectionId)) context.addIssue({ code: 'custom', path: ['arrangement', index], message: 'Arrangement references a section outside this song' })
  })
  const lyricCharacters = song.sections.reduce((total, section) => total + section.lyrics.length, 0)
  if (lyricCharacters > 2_000_000) context.addIssue({ code: 'custom', path: ['sections'], message: 'Song lyrics exceed the 2 MB aggregate limit' })
})

export const transitionTypes = ['cut', 'fade', 'crossfade', 'dissolve', 'slide', 'push', 'wipe', 'zoom'] as const
export const slideLayerTypes = ['text', 'shape', 'image', 'video'] as const

export const slideLayerSchema = z.object({
  id,
  slideId: id,
  type: z.enum(slideLayerTypes),
  name: requiredText.max(120),
  visible: z.boolean(),
  locked: z.boolean(),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  width: z.number().min(1).max(100),
  height: z.number().min(1).max(100),
  rotation: z.number().min(-360).max(360),
  opacity: z.number().min(0).max(1),
  content: z.string().max(50_000),
  mediaAssetId: id.nullable(),
  fill: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  fontFamily: z.string().trim().min(1).max(120),
  fontSize: z.number().min(6).max(500),
  fontWeight: z.number().int().min(100).max(900),
  textAlign: z.enum(['left', 'center', 'right']),
  lineHeight: z.number().min(0.5).max(4),
  letterSpacing: z.number().min(-20).max(100),
  borderRadius: z.number().min(0).max(100),
  position: z.number().int().nonnegative()
})

export const slideSchema = z.object({
  id,
  presentationId: id,
  title: z.string().trim().max(200),
  body: z.string().max(50_000),
  notes: z.string().max(20_000),
  background: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  foreground: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  position: z.number().int().nonnegative(),
  transition: z.enum(transitionTypes).optional(),
  transitionDurationMs: z.number().int().min(0).max(10_000).optional(),
  durationSeconds: z.number().min(0).max(86_400).optional(),
  autoAdvance: z.boolean().optional(),
  layers: z.array(slideLayerSchema).max(500).optional()
}).superRefine((slide, context) => {
  slide.layers?.forEach((layer, index) => {
    if (layer.slideId !== slide.id) context.addIssue({ code: 'custom', path: ['layers', index, 'slideId'], message: 'Layer does not belong to this slide' })
  })
})

export const presentationSchema = z.object({
  id,
  name: requiredText.max(240),
  aspectRatio: z.enum(['16:9', '4:3', 'custom']),
  width: z.number().int().min(320).max(16384),
  height: z.number().int().min(240).max(16384),
  slides: z.array(slideSchema).min(1).max(2000),
  createdAt: timestamp,
  updatedAt: timestamp
}).superRefine((presentation, context) => {
  presentation.slides.forEach((slide, index) => {
    if (slide.presentationId !== presentation.id) context.addIssue({ code: 'custom', path: ['slides', index, 'presentationId'], message: 'Slide does not belong to this presentation' })
  })
  const textCharacters = presentation.slides.reduce((total, slide) => total + slide.body.length + slide.notes.length, 0)
  if (textCharacters > 5_000_000) context.addIssue({ code: 'custom', path: ['slides'], message: 'Presentation text exceeds the 5 MB aggregate limit' })
})

export const serviceItemTypes = ['song', 'scripture', 'presentation', 'media', 'announcement', 'note'] as const

export const serviceItemSchema = z.object({
  id,
  servicePlanId: id,
  type: z.enum(serviceItemTypes),
  title: requiredText.max(240),
  referenceId: id.nullable(),
  durationSeconds: z.number().int().min(0).max(86_400),
  notes: z.string().max(20_000),
  position: z.number().int().nonnegative()
})

export const servicePlanSchema = z.object({
  id,
  name: requiredText.max(240),
  scheduledAt: timestamp.nullable(),
  rehearsalNotes: z.string().max(50_000),
  items: z.array(serviceItemSchema).max(2000),
  createdAt: timestamp,
  updatedAt: timestamp
}).superRefine((plan, context) => {
  plan.items.forEach((item, index) => {
    if (item.servicePlanId !== plan.id) context.addIssue({ code: 'custom', path: ['items', index, 'servicePlanId'], message: 'Item does not belong to this service plan' })
  })
  const noteCharacters = plan.rehearsalNotes.length + plan.items.reduce((total, item) => total + item.notes.length, 0)
  if (noteCharacters > 2_000_000) context.addIssue({ code: 'custom', path: ['items'], message: 'Service notes exceed the 2 MB aggregate limit' })
})

export const mediaAssetSchema = z.object({
  id,
  name: requiredText.max(240),
  type: z.enum(['image', 'video', 'audio']),
  fileName: requiredText.max(500),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z.number().int().nonnegative(),
  status: z.enum(['available', 'missing', 'unsupported']),
  createdAt: timestamp,
  updatedAt: timestamp
})

export const bibleTranslationSchema = z.object({ id, abbreviation:requiredText.max(30), name:requiredText.max(160), language:requiredText.max(80), edition:z.string().max(120), licenseType:requiredText.max(80), attribution:z.string().max(2000), source:z.string().max(1000), installStatus:z.literal('installed') })
export const bibleVerseResultSchema = z.object({ translationId:id, translation:z.string().max(30), book:requiredText.max(120), chapter:z.number().int().positive(), verse:z.number().int().positive(), text:requiredText.max(5000) })

export const settingsSchema = z.object({
  organizationName: z.string().trim().max(120).optional(),
  operatorName: z.string().trim().max(120).optional(),
  autosaveInterval: z.union([z.literal(15), z.literal(30), z.literal(60)]).optional(),
  theme: z.enum(['dark', 'light']).optional(),
  highContrast: z.boolean().optional(),
  reduceMotion: z.boolean().optional(),
  sidebarCollapsed: z.boolean().optional(),
  activeWorkspace: z.enum(['production', 'overview', 'dashboard', 'presentations', 'designer', 'bible', 'songs', 'themes', 'media', 'motion', 'audio', 'ableton', 'multitracks', 'cues', 'midi', 'stage', 'screens', 'broadcast', 'timers', 'macros', 'automation', 'services', 'church', 'reports', 'remote', 'assistant', 'backup', 'settings']).optional(),
  productionLibraryWidth: z.number().int().min(220).max(480).optional(),
  productionInspectorWidth: z.number().int().min(280).max(520).optional(),
  productionBottomHeight: z.number().int().min(120).max(360).optional(),
  productionBottomCollapsed: z.boolean().optional(),
  productionView: z.enum(['grid', 'list']).optional(),
  productionThumbnailSize: z.number().int().min(140).max(300).optional(),
  productionSelectedPresentationId: z.string().uuid().optional(),
  productionDirectLive: z.boolean().optional(),
  productionMonitorLayout: z.enum(['side-by-side', 'stacked', 'program', 'multiview']).optional(),
  productionBottomTab: z.enum(['service', 'media', 'audio', 'themes', 'transitions', 'ableton']).optional(),
  moduleNotes: z.record(z.string().max(80), z.string().max(10_000)).optional(),
  starterLibraryVersion: z.number().int().min(0).max(100).optional()
}).strict()

export const settingsPatchSchema = settingsSchema.partial()

export type SongSection = z.infer<typeof songSectionSchema>
export type Song = z.infer<typeof songSchema>
export type SlideLayer = z.infer<typeof slideLayerSchema>
export type Slide = z.infer<typeof slideSchema>
export type Presentation = z.infer<typeof presentationSchema>
export type MediaAsset = z.infer<typeof mediaAssetSchema>
export type BibleTranslation = z.infer<typeof bibleTranslationSchema>
export type BibleVerseResult = z.infer<typeof bibleVerseResultSchema>
export type ServiceItem = z.infer<typeof serviceItemSchema>
export type ServicePlan = z.infer<typeof servicePlanSchema>
export type AppSettings = z.infer<typeof settingsSchema>
export type SettingValue = string | number | boolean | null

export interface DashboardStats {
  songs: number
  presentations: number
  servicePlans: number
  upcomingServices: ServicePlan[]
}

export interface StarterInstallResult {
  alreadyInstalled: boolean
  media: number
  presentations: number
  songs: number
  services: number
}

export interface ConnectedDisplay {
  id: number
  label: string
  width: number
  height: number
  x: number
  y: number
  primary: boolean
}
