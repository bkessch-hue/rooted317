import { DatabaseSync } from 'node:sqlite'
import { dirname } from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import { migrations } from './migrations'
import type { AppSettings, BibleTranslation, BibleVerseResult, DashboardStats, MediaAsset, Presentation, ServicePlan, Song } from '../../shared/domain'
import { mediaAssetSchema, presentationSchema, servicePlanSchema, settingsPatchSchema, settingsSchema, songSchema } from '../../shared/domain'
import type { LiveSnapshot } from '../../shared/output'
import { emptyLiveSnapshot, liveSnapshotSchema } from '../../shared/output'

type Row = Record<string, unknown>

export class WorshipSyncDatabase {
  private readonly db: DatabaseSync

  constructor(path: string) {
    mkdirSync(dirname(path), { recursive: true })
    this.db = new DatabaseSync(path)
    try {
      this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;')
      this.migrate()
      const integrityRow = this.db.prepare('PRAGMA quick_check').get() as Row
      const integrity = integrityRow.quick_check
      if (integrity !== 'ok') throw new Error(`Database integrity check failed: ${String(integrity)}`)
    } catch (error) {
      this.db.close()
      throw error
    }
  }

  private transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private migrate(): void {
    this.db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)')
    const applied = new Set((this.db.prepare('SELECT version FROM schema_migrations').all() as Row[]).map((row) => Number(row.version)))
    for (const migration of migrations) {
      if (!applied.has(migration.version)) this.transaction(() => {
        this.db.exec(migration.sql)
        this.db.prepare('INSERT INTO schema_migrations(version, name, applied_at) VALUES (?, ?, ?)').run(migration.version, migration.name, new Date().toISOString())
      })
    }
  }

  close(): void {
    this.db.close()
  }

  getStats(): DashboardStats {
    const count = (table: string): number => Number((this.db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as Row).count)
    const upcomingRows = this.db.prepare("SELECT id FROM service_plans WHERE scheduled_at IS NOT NULL AND scheduled_at >= ? ORDER BY scheduled_at LIMIT 5").all(new Date().toISOString()) as Row[]
    return {
      songs: count('songs'),
      presentations: count('presentations'),
      servicePlans: count('service_plans'),
      upcomingServices: upcomingRows.map((row) => this.getService(String(row.id))).filter((plan): plan is ServicePlan => Boolean(plan))
    }
  }

  getHealth(): { database: 'healthy'; checkedAt: string } {
    const result = (this.db.prepare('PRAGMA quick_check').get() as Row).quick_check
    if (result !== 'ok') throw new Error(`Database health check failed: ${String(result)}`)
    return { database: 'healthy', checkedAt: new Date().toISOString() }
  }

  listBibleTranslations(): BibleTranslation[] {
    return (this.db.prepare("SELECT * FROM bible_translations WHERE install_status='installed' ORDER BY language,name").all() as Row[]).map((row)=>({id:String(row.id),abbreviation:String(row.abbreviation),name:String(row.name),language:String(row.language),edition:String(row.edition),licenseType:String(row.license_type),attribution:String(row.attribution),source:String(row.source),installStatus:'installed'}))
  }

  installBibleTranslation(input: { id:string; abbreviation:string; name:string; language:string; edition:string; licenseType:string; licenseText:string; source:string; attribution:string; books:Array<{id:string;order:number;name:string;abbreviation:string;chapters:string[][]}> }): BibleTranslation {
    this.transaction(()=>{
      this.db.prepare('INSERT INTO bible_translations(id,abbreviation,name,language,edition,canon,license_type,license_text,source,attribution,install_status,installed_at) VALUES(?,?,?,?,?,\'protestant\',?,?,?,?,\'installed\',?)').run(input.id,input.abbreviation,input.name,input.language,input.edition,input.licenseType,input.licenseText,input.source,input.attribution,new Date().toISOString())
      const insertBook=this.db.prepare('INSERT INTO bible_books(id,translation_id,canon_order,name,abbreviation,chapter_count) VALUES(?,?,?,?,?,?)')
      const insertVerse=this.db.prepare('INSERT INTO bible_verses(id,book_id,chapter,verse,text) VALUES(?,?,?,?,?)')
      input.books.forEach((book)=>{insertBook.run(book.id,input.id,book.order,book.name,book.abbreviation,book.chapters.length);book.chapters.forEach((chapter,chapterIndex)=>chapter.forEach((text,verseIndex)=>insertVerse.run(`${book.id}-${chapterIndex+1}-${verseIndex+1}`,book.id,chapterIndex+1,verseIndex+1,text)))})
    })
    return this.listBibleTranslations().find((translation)=>translation.id===input.id) as BibleTranslation
  }

  searchBible(translationId:string,query:string): BibleVerseResult[] {
    const reference=query.trim().match(/^(.+?)\s+(\d+)(?::(\d+)(?:-(\d+))?)?$/)
    let rows:Row[]
    if(reference){const start=Number(reference[3]??1);const end=Number(reference[4]??reference[3]??999);rows=this.db.prepare(`SELECT t.id translation_id,t.abbreviation translation,b.name book,v.chapter,v.verse,v.text FROM bible_verses v JOIN bible_books b ON b.id=v.book_id JOIN bible_translations t ON t.id=b.translation_id WHERE t.id=? AND (b.name=? COLLATE NOCASE OR b.abbreviation=? COLLATE NOCASE) AND v.chapter=? AND v.verse BETWEEN ? AND ? ORDER BY v.verse LIMIT 200`).all(translationId,reference[1],reference[1],Number(reference[2]),start,end) as Row[]}
    else rows=this.db.prepare(`SELECT t.id translation_id,t.abbreviation translation,b.name book,v.chapter,v.verse,v.text FROM bible_verses v JOIN bible_books b ON b.id=v.book_id JOIN bible_translations t ON t.id=b.translation_id WHERE t.id=? AND v.text LIKE ? COLLATE NOCASE ORDER BY b.canon_order,v.chapter,v.verse LIMIT 200`).all(translationId,`%${query.trim()}%`) as Row[]
    return rows.map((row)=>({translationId:String(row.translation_id),translation:String(row.translation),book:String(row.book),chapter:Number(row.chapter),verse:Number(row.verse),text:String(row.text)}))
  }

  listSongs(): Song[] {
    const songs = this.db.prepare('SELECT * FROM songs ORDER BY favorite DESC, title COLLATE NOCASE').all() as Row[]
    const sectionsStatement = this.db.prepare('SELECT * FROM song_sections WHERE song_id = ? ORDER BY position')
    const arrangementStatement = this.db.prepare('SELECT section_id FROM song_arrangements WHERE song_id = ? ORDER BY position')
    return songs.map((row) => {
      const sections = (sectionsStatement.all(String(row.id)) as Row[]).map((section) => ({
        id: String(section.id), songId: String(section.song_id), type: String(section.section_type), label: String(section.label), lyrics: String(section.lyrics), position: Number(section.position)
      }))
      return songSchema.parse({
        id: row.id, title: row.title, author: row.author, copyright: row.copyright, ccliNumber: row.ccli_number,
        key: row.song_key, bpm: row.bpm, timeSignature: row.time_signature, language: row.language,
        favorite: Boolean(row.favorite), sections,
        arrangement: (arrangementStatement.all(String(row.id)) as Row[]).map((item) => String(item.section_id)),
        createdAt: row.created_at, updatedAt: row.updated_at
      })
    })
  }

  private getSong(id: string): Song | null {
    const row = this.db.prepare('SELECT * FROM songs WHERE id = ?').get(id) as Row | undefined
    if (!row) return null
    const sections = (this.db.prepare('SELECT * FROM song_sections WHERE song_id = ? ORDER BY position').all(id) as Row[]).map((section) => ({
      id: String(section.id), songId: String(section.song_id), type: String(section.section_type), label: String(section.label), lyrics: String(section.lyrics), position: Number(section.position)
    }))
    const arrangement = (this.db.prepare('SELECT section_id FROM song_arrangements WHERE song_id = ? ORDER BY position').all(id) as Row[]).map((item) => String(item.section_id))
    return songSchema.parse({
      id: row.id, title: row.title, author: row.author, copyright: row.copyright, ccliNumber: row.ccli_number,
      key: row.song_key, bpm: row.bpm, timeSignature: row.time_signature, language: row.language,
      favorite: Boolean(row.favorite), sections, arrangement, createdAt: row.created_at, updatedAt: row.updated_at
    })
  }

  saveSong(input: Song): Song {
    const song = songSchema.parse(input)
    this.transaction(() => {
      this.db.prepare(`INSERT INTO songs(id,title,author,copyright,ccli_number,song_key,bpm,time_signature,language,favorite,created_at,updated_at)
        VALUES(@id,@title,@author,@copyright,@ccliNumber,@key,@bpm,@timeSignature,@language,@favorite,@createdAt,@updatedAt)
        ON CONFLICT(id) DO UPDATE SET title=excluded.title,author=excluded.author,copyright=excluded.copyright,ccli_number=excluded.ccli_number,song_key=excluded.song_key,bpm=excluded.bpm,time_signature=excluded.time_signature,language=excluded.language,favorite=excluded.favorite,updated_at=excluded.updated_at`).run({
          id: song.id, title: song.title, author: song.author, copyright: song.copyright, ccliNumber: song.ccliNumber,
          key: song.key, bpm: song.bpm, timeSignature: song.timeSignature, language: song.language,
          favorite: song.favorite ? 1 : 0, createdAt: song.createdAt, updatedAt: song.updatedAt
        })
      this.db.prepare('DELETE FROM song_sections WHERE song_id = ?').run(song.id)
      const insertSection = this.db.prepare('INSERT INTO song_sections(id,song_id,section_type,label,lyrics,position) VALUES(?,?,?,?,?,?)')
      song.sections.forEach((section, position) => insertSection.run(section.id, song.id, section.type, section.label, section.lyrics, position))
      const insertArrangement = this.db.prepare('INSERT INTO song_arrangements(song_id,section_id,position) VALUES(?,?,?)')
      song.arrangement.forEach((sectionId, position) => insertArrangement.run(song.id, sectionId, position))
    })
    return this.getSong(song.id)!
  }

  removeSong(id: string): void {
    this.transaction(() => {
      this.db.prepare("UPDATE service_items SET reference_id = NULL WHERE item_type = 'song' AND reference_id = ?").run(id)
      const result = this.db.prepare('DELETE FROM songs WHERE id = ?').run(id)
      if (result.changes === 0) throw new Error('Song not found')
    })
  }

  listPresentations(): Presentation[] {
    const presentations = this.db.prepare('SELECT * FROM presentations ORDER BY updated_at DESC').all() as Row[]
    const slidesStatement = this.db.prepare('SELECT * FROM slides WHERE presentation_id = ? ORDER BY position')
    const layersStatement = this.db.prepare('SELECT * FROM presentation_layers WHERE slide_id = ? ORDER BY position')
    return presentations.map((row) => presentationSchema.parse({
      id: row.id, name: row.name, aspectRatio: row.aspect_ratio, width: row.width, height: row.height,
      createdAt: row.created_at, updatedAt: row.updated_at,
      slides: (slidesStatement.all(String(row.id)) as Row[]).map((slide) => ({
        id: slide.id, presentationId: slide.presentation_id, title: slide.title, body: slide.body, notes: slide.notes,
        background: slide.background, foreground: slide.foreground, position: slide.position,
        transition: slide.transition_type, transitionDurationMs: slide.transition_duration_ms,
        durationSeconds: slide.duration_seconds, autoAdvance: Boolean(slide.auto_advance),
        layers: (layersStatement.all(String(slide.id)) as Row[]).map((layer) => ({ ...JSON.parse(String(layer.properties_json)) as object, id: layer.id, slideId: layer.slide_id, type: layer.layer_type, position: layer.position }))
      }))
    }))
  }

  private getPresentation(id: string): Presentation | null {
    const row = this.db.prepare('SELECT * FROM presentations WHERE id = ?').get(id) as Row | undefined
    if (!row) return null
    const layersStatement = this.db.prepare('SELECT * FROM presentation_layers WHERE slide_id = ? ORDER BY position')
    const slides = (this.db.prepare('SELECT * FROM slides WHERE presentation_id = ? ORDER BY position').all(id) as Row[]).map((slide) => ({
      id: slide.id, presentationId: slide.presentation_id, title: slide.title, body: slide.body, notes: slide.notes,
      background: slide.background, foreground: slide.foreground, position: slide.position,
      transition: slide.transition_type, transitionDurationMs: slide.transition_duration_ms,
      durationSeconds: slide.duration_seconds, autoAdvance: Boolean(slide.auto_advance),
      layers: (layersStatement.all(String(slide.id)) as Row[]).map((layer) => ({ ...JSON.parse(String(layer.properties_json)) as object, id: layer.id, slideId: layer.slide_id, type: layer.layer_type, position: layer.position }))
    }))
    return presentationSchema.parse({ id: row.id, name: row.name, aspectRatio: row.aspect_ratio, width: row.width, height: row.height, createdAt: row.created_at, updatedAt: row.updated_at, slides })
  }

  savePresentation(input: Presentation): Presentation {
    const presentation = presentationSchema.parse(input)
    this.transaction(() => {
      this.db.prepare(`INSERT INTO presentations(id,name,aspect_ratio,width,height,created_at,updated_at) VALUES(@id,@name,@aspectRatio,@width,@height,@createdAt,@updatedAt)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name,aspect_ratio=excluded.aspect_ratio,width=excluded.width,height=excluded.height,updated_at=excluded.updated_at`).run({
          id: presentation.id, name: presentation.name, aspectRatio: presentation.aspectRatio, width: presentation.width,
          height: presentation.height, createdAt: presentation.createdAt, updatedAt: presentation.updatedAt
        })
      this.db.prepare('DELETE FROM slides WHERE presentation_id = ?').run(presentation.id)
      const insert = this.db.prepare('INSERT INTO slides(id,presentation_id,title,body,notes,background,foreground,position,transition_type,transition_duration_ms,duration_seconds,auto_advance) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
      const insertLayer = this.db.prepare('INSERT INTO presentation_layers(id,slide_id,layer_type,properties_json,position) VALUES(?,?,?,?,?)')
      presentation.slides.forEach((slide, position) => {
        insert.run(slide.id, presentation.id, slide.title, slide.body, slide.notes, slide.background, slide.foreground, position, slide.transition ?? 'cut', slide.transitionDurationMs ?? 0, slide.durationSeconds ?? 0, slide.autoAdvance ? 1 : 0)
        ;(slide.layers ?? []).forEach((layer, layerPosition) => insertLayer.run(layer.id, slide.id, layer.type, JSON.stringify({ ...layer, id: undefined, slideId: undefined, type: undefined, position: undefined }), layerPosition))
      })
    })
    return this.getPresentation(presentation.id)!
  }

  removePresentation(id: string): void {
    this.transaction(() => {
      this.db.prepare("UPDATE service_items SET reference_id = NULL WHERE item_type = 'presentation' AND reference_id = ?").run(id)
      const result = this.db.prepare('DELETE FROM presentations WHERE id = ?').run(id)
      if (result.changes === 0) throw new Error('Presentation not found')
    })
  }

  listMedia(): MediaAsset[] {
    return (this.db.prepare('SELECT * FROM media_assets ORDER BY updated_at DESC').all() as Row[]).map((row) => {
      const metadata = JSON.parse(String(row.metadata_json)) as Record<string, unknown>
      return mediaAssetSchema.parse({
        id: row.id, name: row.name, type: row.media_type, fileName: metadata.fileName,
        mimeType: metadata.mimeType, sizeBytes: metadata.sizeBytes,
        status: existsSync(String(row.file_path)) ? 'available' : 'missing',
        createdAt: row.created_at, updatedAt: row.updated_at
      })
    })
  }

  saveMediaAsset(asset: MediaAsset, filePath: string): MediaAsset {
    const value = mediaAssetSchema.parse(asset)
    this.db.prepare(`INSERT INTO media_assets(id,name,media_type,file_path,metadata_json,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,media_type=excluded.media_type,file_path=excluded.file_path,metadata_json=excluded.metadata_json,status=excluded.status,updated_at=excluded.updated_at`)
      .run(value.id, value.name, value.type, filePath, JSON.stringify({ fileName: value.fileName, mimeType: value.mimeType, sizeBytes: value.sizeBytes }), value.status, value.createdAt, value.updatedAt)
    return this.listMedia().find((item) => item.id === value.id)!
  }

  getMediaPath(id: string): string | null {
    const row = this.db.prepare('SELECT file_path FROM media_assets WHERE id = ?').get(id) as Row | undefined
    return row ? String(row.file_path) : null
  }

  renameMedia(id: string, name: string): MediaAsset {
    if (!name.trim()) throw new Error('Media name is required')
    const result = this.db.prepare('UPDATE media_assets SET name = ?, updated_at = ? WHERE id = ?').run(name.trim().slice(0, 240), new Date().toISOString(), id)
    if (result.changes === 0) throw new Error('Media asset not found')
    return this.listMedia().find((item) => item.id === id)!
  }

  removeMedia(id: string): string {
    const path = this.getMediaPath(id)
    if (!path) throw new Error('Media asset not found')
    this.db.prepare('DELETE FROM media_assets WHERE id = ?').run(id)
    return path
  }

  listServices(): ServicePlan[] {
    return (this.db.prepare('SELECT id FROM service_plans ORDER BY COALESCE(scheduled_at, updated_at) DESC').all() as Row[])
      .map((row) => this.getService(String(row.id))).filter((plan): plan is ServicePlan => Boolean(plan))
  }

  private getService(id: string): ServicePlan | null {
    const row = this.db.prepare('SELECT * FROM service_plans WHERE id = ?').get(id) as Row | undefined
    if (!row) return null
    const items = (this.db.prepare('SELECT * FROM service_items WHERE service_plan_id = ? ORDER BY position').all(id) as Row[]).map((item) => ({
      id: item.id, servicePlanId: item.service_plan_id, type: item.item_type, title: item.title, referenceId: item.reference_id,
      durationSeconds: item.duration_seconds, notes: item.notes, position: item.position
    }))
    return servicePlanSchema.parse({ id: row.id, name: row.name, scheduledAt: row.scheduled_at, rehearsalNotes: row.rehearsal_notes, items, createdAt: row.created_at, updatedAt: row.updated_at })
  }

  saveService(input: ServicePlan): ServicePlan {
    const plan = servicePlanSchema.parse(input)
    for (const item of plan.items) {
      if (item.type === 'song' && item.referenceId && !this.getSong(item.referenceId)) throw new Error(`Linked song not found: ${item.title}`)
      if (item.type === 'presentation' && item.referenceId && !this.getPresentation(item.referenceId)) throw new Error(`Linked presentation not found: ${item.title}`)
    }
    this.transaction(() => {
      this.db.prepare(`INSERT INTO service_plans(id,name,scheduled_at,rehearsal_notes,created_at,updated_at) VALUES(@id,@name,@scheduledAt,@rehearsalNotes,@createdAt,@updatedAt)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name,scheduled_at=excluded.scheduled_at,rehearsal_notes=excluded.rehearsal_notes,updated_at=excluded.updated_at`).run({
          id: plan.id, name: plan.name, scheduledAt: plan.scheduledAt, rehearsalNotes: plan.rehearsalNotes,
          createdAt: plan.createdAt, updatedAt: plan.updatedAt
        })
      this.db.prepare('DELETE FROM service_items WHERE service_plan_id = ?').run(plan.id)
      const insert = this.db.prepare('INSERT INTO service_items(id,service_plan_id,item_type,title,reference_id,duration_seconds,notes,position) VALUES(?,?,?,?,?,?,?,?)')
      plan.items.forEach((item, position) => insert.run(item.id, plan.id, item.type, item.title, item.referenceId, item.durationSeconds, item.notes, position))
    })
    return this.getService(plan.id)!
  }

  removeService(id: string): void {
    const result = this.db.prepare('DELETE FROM service_plans WHERE id = ?').run(id)
    if (result.changes === 0) throw new Error('Service plan not found')
  }

  getSettings(): AppSettings {
    const values = Object.fromEntries((this.db.prepare('SELECT setting_key, value_json FROM settings').all() as Row[]).map((row) => [String(row.setting_key), JSON.parse(String(row.value_json)) as unknown]))
    return settingsSchema.parse(values)
  }

  patchSettings(input: AppSettings): AppSettings {
    const values = settingsPatchSchema.parse(input)
    const upsert = this.db.prepare(`INSERT INTO settings(setting_key,value_json,updated_at) VALUES(?,?,?)
      ON CONFLICT(setting_key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at`)
    this.transaction(() => Object.entries(values).forEach(([key, value]) => upsert.run(key, JSON.stringify(value), new Date().toISOString())))
    return this.getSettings()
  }

  getOutputState(): LiveSnapshot {
    const row = this.db.prepare("SELECT value_json FROM app_state WHERE state_key = 'live_output'").get() as Row | undefined
    if (!row) return emptyLiveSnapshot()
    try {
      return liveSnapshotSchema.parse(JSON.parse(String(row.value_json)))
    } catch (error) {
      this.db.prepare("DELETE FROM app_state WHERE state_key = 'live_output'").run()
      this.log('warning', 'database', 'invalid_live_output_reset', { message: error instanceof Error ? error.message : String(error) })
      return emptyLiveSnapshot()
    }
  }

  setOutputState(state: LiveSnapshot): void {
    this.db.prepare(`INSERT INTO app_state(state_key,value_json,updated_at) VALUES('live_output',?,?)
      ON CONFLICT(state_key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at`).run(JSON.stringify(state), new Date().toISOString())
  }

  log(severity: string, source: string, eventType: string, details: unknown = {}): void {
    this.db.prepare('INSERT INTO system_event_logs(occurred_at,severity,source,event_type,details_json) VALUES(?,?,?,?,?)')
      .run(new Date().toISOString(), severity, source, eventType, JSON.stringify(details))
    this.db.prepare('DELETE FROM system_event_logs WHERE id <= (SELECT MAX(id) - 10000 FROM system_event_logs)').run()
  }
}
