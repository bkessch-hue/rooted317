import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it } from 'vitest'
import { WorshipSyncDatabase } from './database'
import type { Presentation, ServicePlan, Song } from '../../shared/domain'
import { migrations } from './migrations'
import { installStarterLibrary } from '../starterLibrary'

const directories: string[] = []

function createDatabase(): { database: WorshipSyncDatabase; path: string } {
  const directory = mkdtempSync(join(tmpdir(), 'worshipsync-test-'))
  directories.push(directory)
  const path = join(directory, 'test.sqlite3')
  return { database: new WorshipSyncDatabase(path), path }
}

afterEach(() => {
  while (directories.length) rmSync(directories.pop()!, { recursive: true, force: true })
})

describe('SQLite persistence', () => {
  it('migrates and restores core records after reopening', () => {
    const { database, path } = createDatabase()
    const now = new Date().toISOString()
    const songId = crypto.randomUUID()
    const sectionId = crypto.randomUUID()
    const song: Song = {
      id: songId, title: 'Public Domain Hymn', author: 'Traditional', copyright: 'Public domain', ccliNumber: '', key: 'G', bpm: 82,
      timeSignature: '4/4', language: 'en', favorite: true, createdAt: now, updatedAt: now,
      sections: [{ id: sectionId, songId, type: 'verse', label: 'Verse 1', lyrics: 'Test lyric', position: 0 }], arrangement: [sectionId]
    }
    const presentationId = crypto.randomUUID()
    const slideId = crypto.randomUUID()
    const presentation: Presentation = {
      id: presentationId, name: 'Welcome', aspectRatio: '16:9', width: 1920, height: 1080, createdAt: now, updatedAt: now,
      slides: [{
        id: slideId, presentationId, title: 'Welcome', body: 'Welcome home', notes: '', background: '#121a31', foreground: '#ffffff', position: 0,
        transition: 'fade', transitionDurationMs: 500, durationSeconds: 8, autoAdvance: true,
        layers: [{ id: crypto.randomUUID(), slideId, type: 'text', name: 'Title', visible: true, locked: false, x: 20, y: 25, width: 60, height: 20, rotation: 0, opacity: 1, content: 'Layer text', mediaAssetId: null, fill: '#000000', color: '#ffffff', fontFamily: 'Inter', fontSize: 64, fontWeight: 700, textAlign: 'center', lineHeight: 1.1, letterSpacing: 0, borderRadius: 0, position: 0 }]
      }]
    }
    const serviceId = crypto.randomUUID()
    const service: ServicePlan = {
      id: serviceId, name: 'Sunday Service', scheduledAt: null, rehearsalNotes: 'Soundcheck', createdAt: now, updatedAt: now,
      items: [{ id: crypto.randomUUID(), servicePlanId: serviceId, type: 'song', title: song.title, referenceId: song.id, durationSeconds: 300, notes: '', position: 0 }]
    }

    database.saveSong(song)
    database.savePresentation(presentation)
    database.saveService(service)
    database.patchSettings({ theme: 'dark', autosaveInterval: 30 })
    expect(database.getStats()).toMatchObject({ songs: 1, presentations: 1, servicePlans: 1 })
    database.close()

    const reopened = new WorshipSyncDatabase(path)
    expect(reopened.listSongs()[0].arrangement).toEqual([sectionId])
    expect(reopened.listPresentations()[0].slides[0].body).toBe('Welcome home')
    expect(reopened.listPresentations()[0].slides[0]).toMatchObject({ transition: 'fade', transitionDurationMs: 500, durationSeconds: 8, autoAdvance: true })
    expect(reopened.listPresentations()[0].slides[0].layers?.[0].content).toBe('Layer text')
    expect(reopened.listServices()[0].items[0].referenceId).toBe(songId)
    expect(reopened.getSettings()).toMatchObject({ theme: 'dark', autosaveInterval: 30 })
    reopened.close()
  })

  it('resets malformed persisted output state instead of crashing', () => {
    const { database, path } = createDatabase()
    database.close()
    const raw = new DatabaseSync(path)
    raw.prepare("INSERT INTO app_state(state_key,value_json,updated_at) VALUES('live_output',?,?)").run('{"broken":true}', new Date().toISOString())
    raw.close()

    const reopened = new WorshipSyncDatabase(path)
    expect(reopened.getOutputState()).toMatchObject({ presentationId: null, slide: null, revision: 0 })
    reopened.close()
  })

  it('clears service links when a linked library record is deleted', () => {
    const { database } = createDatabase()
    const now = new Date().toISOString()
    const songId = crypto.randomUUID()
    const sectionId = crypto.randomUUID()
    database.saveSong({
      id: songId, title: 'Temporary Song', author: '', copyright: '', ccliNumber: '', key: '', bpm: null,
      timeSignature: '4/4', language: 'en', favorite: false, createdAt: now, updatedAt: now,
      sections: [{ id: sectionId, songId, type: 'verse', label: 'Verse 1', lyrics: '', position: 0 }], arrangement: [sectionId]
    })
    const serviceId = crypto.randomUUID()
    database.saveService({
      id: serviceId, name: 'Linked Service', scheduledAt: null, rehearsalNotes: '', createdAt: now, updatedAt: now,
      items: [{ id: crypto.randomUUID(), servicePlanId: serviceId, type: 'song', title: 'Temporary Song', referenceId: songId, durationSeconds: 60, notes: '', position: 0 }]
    })
    database.removeSong(songId)
    expect(database.listServices()[0].items[0].referenceId).toBeNull()
    expect(database.getHealth().database).toBe('healthy')
    database.close()
  })

  it('indexes, renames, and removes real local media records', () => {
    const { database, path } = createDatabase()
    const mediaPath = join(path, '..', 'asset.png')
    writeFileSync(mediaPath, 'image-bytes')
    const now = new Date().toISOString()
    const id = crypto.randomUUID()
    database.saveMediaAsset({ id, name: 'Original', type: 'image', fileName: 'asset.png', mimeType: 'image/png', sizeBytes: 11, status: 'available', createdAt: now, updatedAt: now }, mediaPath)
    expect(database.listMedia()[0]).toMatchObject({ id, status: 'available', type: 'image' })
    expect(database.renameMedia(id, 'Renamed').name).toBe('Renamed')
    expect(database.removeMedia(id)).toBe(mediaPath)
    expect(database.listMedia()).toHaveLength(0)
    database.close()
  })

  it('upgrades an existing version 2 library without losing slide content', () => {
    const directory=mkdtempSync(join(tmpdir(),'worshipsync-v2-'));directories.push(directory);const path=join(directory,'legacy.sqlite3');const raw=new DatabaseSync(path)
    raw.exec('CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)')
    for(const migration of migrations.slice(0,2)){raw.exec(migration.sql);raw.prepare('INSERT INTO schema_migrations(version,name,applied_at) VALUES(?,?,?)').run(migration.version,migration.name,new Date().toISOString())}
    const presentationId=crypto.randomUUID();const slideId=crypto.randomUUID();const now=new Date().toISOString();raw.prepare('INSERT INTO presentations(id,name,aspect_ratio,width,height,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(presentationId,'Legacy Deck','16:9',1920,1080,now,now);raw.prepare('INSERT INTO slides(id,presentation_id,title,body,notes,background,foreground,position) VALUES(?,?,?,?,?,?,?,?)').run(slideId,presentationId,'Legacy','Preserved words','','#111111','#ffffff',0);raw.close()
    const upgraded=new WorshipSyncDatabase(path);expect(upgraded.listPresentations()[0].slides[0]).toMatchObject({body:'Preserved words',transition:'cut',transitionDurationMs:0,durationSeconds:0,autoAdvance:false});upgraded.close()
  })

  it('installs and searches only actual imported Bible content', () => {
    const {database}=createDatabase();const translationId=crypto.randomUUID();const bookId=crypto.randomUUID();database.installBibleTranslation({id:translationId,abbreviation:'TEST',name:'Licensed Test Edition',language:'English',edition:'1',licenseType:'Test fixture',licenseText:'Test-only content',source:'Automated test',attribution:'Fixture',books:[{id:bookId,order:1,name:'Example',abbreviation:'Ex',chapters:[['Verified fixture verse','Another searchable line']]}]})
    expect(database.searchBible(translationId,'Example 1:1')[0]).toMatchObject({translation:'TEST',book:'Example',text:'Verified fixture verse'});expect(database.searchBible(translationId,'searchable')[0].verse).toBe(2);database.close()
  })

  it('installs the optional starter library once with editable records', () => {
    const {database,path}=createDatabase();const first=installStarterLibrary(database,join(path,'..','media'));expect(first).toEqual({alreadyInstalled:false,media:30,presentations:55,songs:3,services:3});expect(database.listMedia()).toHaveLength(30);expect(database.listPresentations()).toHaveLength(55);expect(database.listSongs()).toHaveLength(3);expect(database.listServices()).toHaveLength(3);expect(installStarterLibrary(database,join(path,'..','media')).alreadyInstalled).toBe(true);database.close()
  })
})
