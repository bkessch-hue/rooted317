import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, CopyPlus, Heart, Plus, Save, Trash2 } from 'lucide-react'
import type { Song, SongSection } from '../../../shared/domain'
import { songSchema, songSectionTypes } from '../../../shared/domain'
import { EmptyState, Field, SearchField, WorkspaceHeader } from '../components'
import { createSong } from '../factories'
import { useAutosave } from '../useAutosave'

export function Songs({ report, autosaveInterval }: { report: (message: string, error?: boolean) => void; autosaveInterval: number }): React.JSX.Element {
  const [songs, setSongs] = useState<Song[]>([])
  const [draft, setDraft] = useState<Song | null>(null)
  const [query, setQuery] = useState('')
  const [baseline, setBaseline] = useState<string | null>(null)
  const load = async (): Promise<void> => setSongs(await window.worshipSync.songs.list())
  useEffect(() => { void load().catch(() => report('Song library could not be loaded', true)) }, [])
  const persist = async (song: Song): Promise<Song> => window.worshipSync.songs.save({
    ...song,
    updatedAt: new Date().toISOString(),
    sections: song.sections.map((section, position) => ({ ...section, position }))
  })
  useAutosave({
    draft, baseline, intervalSeconds: autosaveInterval,
    validate: (song) => songSchema.safeParse(song).success,
    persist,
    onSaved: (saved) => { setDraft(saved); setBaseline(JSON.stringify(saved)); void load(); report('Song autosaved') },
    onError: (error) => report(error instanceof Error ? error.message : 'Song autosave failed', true)
  })

  const save = async (): Promise<void> => {
    if (!draft) return
    try {
      const saved = await persist(draft)
      await load(); setDraft(saved); setBaseline(JSON.stringify(saved)); report('Song saved')
    } catch (error) { report(error instanceof Error ? error.message : 'Unable to save song', true) }
  }
  const remove = async (): Promise<void> => {
    if (!draft || !window.confirm(`Delete “${draft.title}”?`)) return
    if (!songs.some((song) => song.id === draft.id)) { setDraft(null); setBaseline(null); report('Unsaved song discarded'); return }
    try { await window.worshipSync.songs.remove(draft.id); setDraft(null); setBaseline(null); await load(); report('Song deleted') }
    catch (error) { report(error instanceof Error ? error.message : 'Unable to delete song', true) }
  }
  const addSection = (): void => {
    if (!draft) return
    const section: SongSection = { id: crypto.randomUUID(), songId: draft.id, type: 'verse', label: `Verse ${draft.sections.length + 1}`, lyrics: '', position: draft.sections.length }
    setDraft({ ...draft, sections: [...draft.sections, section], arrangement: [...draft.arrangement, section.id] })
  }
  const move = (index: number, delta: number): void => {
    if (!draft) return
    const destination = index + delta
    if (destination < 0 || destination >= draft.sections.length) return
    const sections = [...draft.sections]; [sections[index], sections[destination]] = [sections[destination], sections[index]]
    setDraft({ ...draft, sections, arrangement: sections.map((section) => section.id) })
  }
  const filtered = songs.filter((song) => `${song.title} ${song.author}`.toLowerCase().includes(query.toLowerCase()))
  return <>
    <WorkspaceHeader eyebrow="Library" title="Songs & lyrics" description="Create licensed local songs, arrange sections, and prepare lyric content." actions={<button className="button primary" onClick={() => { const song = createSong(); setDraft(song); setBaseline(JSON.stringify(song)) }}><Plus size={16} />New song</button>} />
    <div className="split-workspace">
      <aside className="library-pane"><SearchField value={query} onChange={setQuery} placeholder="Search songs" /><div className="library-list">{filtered.map((song) => <button aria-pressed={draft?.id === song.id} className={draft?.id === song.id ? 'active' : ''} key={song.id} onClick={() => { const selected = structuredClone(song); setDraft(selected); setBaseline(JSON.stringify(selected)) }}><span><strong>{song.title}</strong><small>{song.author || 'Unknown author'}</small></span>{song.favorite && <Heart size={14} fill="currentColor" />}</button>)}</div></aside>
      <section className="editor-pane">{!draft ? <EmptyState title="Select a song" detail="Choose a song from the library or create one to begin." /> : <>
        <div className="editor-toolbar"><div className="title-edit"><input aria-label="Song title" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /><span>{draft.sections.length} sections</span></div><div><button className="icon-button" aria-pressed={draft.favorite} title="Toggle favorite" onClick={() => setDraft({ ...draft, favorite: !draft.favorite })}><Heart size={17} fill={draft.favorite ? 'currentColor' : 'none'} /></button><button className="button" onClick={remove}><Trash2 size={15} />Delete</button><button className="button primary" onClick={save}><Save size={15} />Save</button></div></div>
        <div className="form-grid compact"><Field label="Author"><input value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} /></Field><Field label="Key"><input value={draft.key} maxLength={12} onChange={(e) => setDraft({ ...draft, key: e.target.value })} /></Field><Field label="BPM"><input type="number" min="1" max="400" value={draft.bpm ?? ''} onChange={(e) => setDraft({ ...draft, bpm: e.target.value ? Number(e.target.value) : null })} /></Field><Field label="Time signature"><input value={draft.timeSignature} onChange={(e) => setDraft({ ...draft, timeSignature: e.target.value })} /></Field><Field label="Language"><input value={draft.language} onChange={(e) => setDraft({ ...draft, language: e.target.value })} /></Field><Field label="CCLI number"><input value={draft.ccliNumber} onChange={(e) => setDraft({ ...draft, ccliNumber: e.target.value })} /></Field><Field label="Copyright" wide><input value={draft.copyright} onChange={(e) => setDraft({ ...draft, copyright: e.target.value })} /></Field></div>
        <div className="section-heading"><div><span className="eyebrow">Arrangement</span><h2>Lyric sections</h2></div><button className="button" onClick={addSection}><CopyPlus size={15} />Add section</button></div>
        <div className="section-stack">{draft.sections.map((section, index) => <article className="lyric-section" key={section.id}><div className="section-controls"><span className="drag-index">{String(index + 1).padStart(2, '0')}</span><select aria-label={`${section.label} type`} value={section.type} onChange={(e) => setDraft({ ...draft, sections: draft.sections.map((item) => item.id === section.id ? { ...item, type: e.target.value as SongSection['type'] } : item) })}>{songSectionTypes.map((type) => <option key={type}>{type}</option>)}</select><input aria-label="Section label" value={section.label} onChange={(e) => setDraft({ ...draft, sections: draft.sections.map((item) => item.id === section.id ? { ...item, label: e.target.value } : item) })} /><button className="icon-button" onClick={() => move(index, -1)} disabled={index === 0} title="Move up"><ChevronUp size={16} /></button><button className="icon-button" onClick={() => move(index, 1)} disabled={index === draft.sections.length - 1} title="Move down"><ChevronDown size={16} /></button><button className="icon-button danger" title="Remove section" onClick={() => setDraft({ ...draft, sections: draft.sections.filter((item) => item.id !== section.id), arrangement: draft.arrangement.filter((id) => id !== section.id) })}><Trash2 size={15} /></button></div><textarea aria-label={`${section.label} lyrics`} value={section.lyrics} placeholder="Enter lyrics. Use one line per lyric line." onChange={(e) => setDraft({ ...draft, sections: draft.sections.map((item) => item.id === section.id ? { ...item, lyrics: e.target.value } : item) })} /></article>)}</div>
      </>}</section>
    </div>
  </>
}
