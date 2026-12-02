import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, CircleStop, Copy, ExternalLink, Moon, Plus, Save, Snowflake, Trash2, Type, VideoOff } from 'lucide-react'
import type { Presentation, Slide } from '../../../shared/domain'
import { presentationSchema } from '../../../shared/domain'
import { emptyLiveSnapshot, type LiveSnapshot } from '../../../shared/output'
import { EmptyState, SearchField, WorkspaceHeader } from '../components'
import { createPresentation } from '../factories'
import { useAutosave } from '../useAutosave'
import { SlideRenderer } from '../SlideRenderer'

function SlideCanvas({ slide, label, clearText = false, clearBackground = false, blackout = false }: { slide: Slide | null; label: string; clearText?: boolean; clearBackground?: boolean; blackout?: boolean }): React.JSX.Element {
  return <div className={`monitor ${blackout ? 'is-blackout' : ''}`}><span className="monitor-label">{label}</span><SlideRenderer className="slide-canvas" slide={slide} clearText={clearText} clearBackground={clearBackground} blackout={blackout} /></div>
}

export function Presentations({ report, autosaveInterval }: { report: (message: string, error?: boolean) => void; autosaveInterval: number }): React.JSX.Element {
  const [presentations, setPresentations] = useState<Presentation[]>([])
  const [draft, setDraft] = useState<Presentation | null>(null)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [live, setLive] = useState<LiveSnapshot>(emptyLiveSnapshot())
  const [query, setQuery] = useState('')
  const [baseline, setBaseline] = useState<string | null>(null)
  const load = async (): Promise<void> => setPresentations(await window.worshipSync.presentations.list())
  useEffect(() => {
    let latestRevision = -1
    const apply = (state: LiveSnapshot): void => { if (state.revision >= latestRevision) { latestRevision = state.revision; setLive(state) } }
    void load().catch(() => report('Presentation library could not be loaded', true))
    const unsubscribe = window.worshipSync.output.onChanged(apply)
    void window.worshipSync.output.getState().then(apply).catch(() => report('Live output state could not be loaded', true))
    return unsubscribe
  }, [])
  const selectedSlide = draft?.slides[selectedIndex] ?? null
  const persist = async (presentation: Presentation): Promise<Presentation> => window.worshipSync.presentations.save({
    ...presentation,
    updatedAt: new Date().toISOString(),
    slides: presentation.slides.map((slide, position) => ({ ...slide, position }))
  })
  useAutosave({
    draft, baseline, intervalSeconds: autosaveInterval,
    validate: (presentation) => presentationSchema.safeParse(presentation).success,
    persist,
    onSaved: (saved) => { setDraft(saved); setBaseline(JSON.stringify(saved)); void load(); report('Presentation autosaved') },
    onError: (error) => report(error instanceof Error ? error.message : 'Presentation autosave failed', true)
  })

  const save = async (): Promise<void> => {
    if (!draft) return
    try {
      const saved = await persist(draft)
      await load(); setDraft(saved); setBaseline(JSON.stringify(saved)); report('Presentation saved')
    } catch (error) { report(error instanceof Error ? error.message : 'Unable to save presentation', true) }
  }
  const output = async (command: Parameters<typeof window.worshipSync.output.command>[0]): Promise<void> => {
    try { setLive(await window.worshipSync.output.command(command)) } catch (error) { report(error instanceof Error ? error.message : 'Output command failed', true) }
  }
  const addSlide = (): void => {
    if (!draft) return
    const slide: Slide = { id: crypto.randomUUID(), presentationId: draft.id, title: `Slide ${draft.slides.length + 1}`, body: '', notes: '', background: '#121a31', foreground: '#ffffff', position: draft.slides.length }
    setDraft({ ...draft, slides: [...draft.slides, slide] }); setSelectedIndex(draft.slides.length)
  }
  const duplicateSlide = (): void => {
    if (!draft || !selectedSlide) return
    const copyId = crypto.randomUUID()
    const copy = {
      ...selectedSlide,
      id: copyId,
      title: `${selectedSlide.title} copy`,
      position: selectedIndex + 1,
      layers: selectedSlide.layers?.map((layer) => ({ ...layer, id: crypto.randomUUID(), slideId: copyId }))
    }
    const slides = [...draft.slides]; slides.splice(selectedIndex + 1, 0, copy); setDraft({ ...draft, slides }); setSelectedIndex(selectedIndex + 1)
  }
  const deletePresentation = async (): Promise<void> => {
    if (!draft || !window.confirm(`Delete “${draft.name}”?`)) return
    if (!presentations.some((presentation) => presentation.id === draft.id)) { setDraft(null); setBaseline(null); setSelectedIndex(0); report('Unsaved presentation discarded'); return }
    try { await window.worshipSync.presentations.remove(draft.id); setDraft(null); setBaseline(null); setSelectedIndex(0); await load(); report('Presentation deleted') }
    catch (error) { report(error instanceof Error ? error.message : 'Unable to delete presentation', true) }
  }
  const updateSlide = (patch: Partial<Slide>): void => {
    if (!draft || !selectedSlide) return
    setDraft({ ...draft, slides: draft.slides.map((slide) => slide.id === selectedSlide.id ? { ...slide, ...patch } : slide) })
  }
  const filtered = presentations.filter((item) => item.name.toLowerCase().includes(query.toLowerCase()))
  const canNavigateLive = Boolean(draft && live.presentationId === draft.id && live.slide)
  return <>
    <WorkspaceHeader eyebrow="Production" title="Presentations" description="Build slides in preview, then explicitly take an immutable snapshot to the live program." actions={<><button className="button" onClick={() => { void window.worshipSync.output.openWindow().catch(() => report('Output window could not be opened', true)) }}><ExternalLink size={15} />Open output</button><button className="button primary" onClick={() => { const presentation = createPresentation(); setDraft(presentation); setBaseline(JSON.stringify(presentation)); setSelectedIndex(0) }}><Plus size={16} />New presentation</button></>} />
    <div className="presentation-layout">
      <aside className="library-pane"><SearchField value={query} onChange={setQuery} placeholder="Search presentations" /><div className="library-list">{filtered.map((item) => <button aria-pressed={draft?.id === item.id} className={draft?.id === item.id ? 'active' : ''} key={item.id} onClick={() => { const selected = structuredClone(item); setDraft(selected); setBaseline(JSON.stringify(selected)); setSelectedIndex(0) }}><span><strong>{item.name}</strong><small>{item.slides.length} slides · {item.aspectRatio}</small></span></button>)}</div></aside>
      <section className="production-pane">{!draft ? <EmptyState title="No presentation selected" detail="Select a presentation or create a new one to enter production mode." /> : <>
        <div className="editor-toolbar"><div className="title-edit"><input aria-label="Presentation name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /><span>{draft.width} × {draft.height}</span></div><div><button className="button" onClick={deletePresentation}><Trash2 size={15} />Delete</button><button className="button primary" onClick={save}><Save size={15} />Save</button></div></div>
        <div className="monitor-grid"><SlideCanvas slide={selectedSlide} label="PREVIEW" /><SlideCanvas slide={live.slide} label={live.frozen ? 'PROGRAM · FROZEN' : 'PROGRAM'} clearText={live.clearText} clearBackground={live.clearBackground} blackout={live.blackout} /></div>
        <div className="output-bar" role="toolbar" aria-label="Live output controls"><button disabled={!canNavigateLive || live.slideIndex <= 0} onClick={() => draft && output({ type: 'previous', presentation: draft })}><ChevronLeft />Previous</button><button className="take-live" onClick={() => output({ type: 'go-live', presentation: draft, slideIndex: selectedIndex })}>GO LIVE</button><button disabled={!canNavigateLive || live.slideIndex >= draft.slides.length - 1} onClick={() => draft && output({ type: 'next', presentation: draft })}>Next<ChevronRight /></button><span className="bar-divider" /><button aria-pressed={live.clearText} className={live.clearText ? 'active' : ''} onClick={() => output({ type: 'toggle-clear-text' })}><Type />Clear text</button><button aria-pressed={live.clearBackground} className={live.clearBackground ? 'active' : ''} onClick={() => output({ type: 'toggle-clear-background' })}><VideoOff />Clear background</button><button aria-pressed={live.frozen} className={live.frozen ? 'active' : ''} onClick={() => output({ type: 'toggle-freeze' })}><Snowflake />Freeze</button><button aria-pressed={live.blackout} className={live.blackout ? 'danger-active' : ''} onClick={() => output({ type: 'toggle-blackout' })}><Moon />Blackout</button><button onClick={() => output({ type: 'clear-all' })}><CircleStop />Clear all</button></div>
        <div className="slide-production"><aside className="slide-strip"><div className="slide-strip-header"><span>Slides</span><button className="icon-button" onClick={addSlide} title="Add slide"><Plus size={16} /></button></div>{draft.slides.map((slide, index) => <button aria-pressed={selectedIndex === index} className={selectedIndex === index ? 'active' : ''} key={slide.id} onClick={() => setSelectedIndex(index)}><span>{index + 1}</span><div style={{ background: slide.background, color: slide.foreground }}><small>{slide.title}</small><p>{slide.body || 'Empty slide'}</p></div></button>)}</aside>
          <section className="slide-editor">{selectedSlide && <><div className="section-heading"><div><span className="eyebrow">Slide {selectedIndex + 1}</span><h2>Content</h2></div><div><button className="button" onClick={duplicateSlide}><Copy size={15} />Duplicate</button><button className="button" disabled={draft.slides.length === 1} onClick={() => { const slides = draft.slides.filter((slide) => slide.id !== selectedSlide.id); setDraft({ ...draft, slides }); setSelectedIndex(Math.max(0, selectedIndex - 1)) }}><Trash2 size={15} />Remove</button></div></div><label className="field"><span>Slide label</span><input value={selectedSlide.title} onChange={(e) => updateSlide({ title: e.target.value })} /></label><label className="field"><span>On-screen text</span><textarea className="slide-textarea" value={selectedSlide.body} onChange={(e) => updateSlide({ body: e.target.value })} /></label><div className="color-row"><label>Background<input type="color" value={selectedSlide.background} onChange={(e) => updateSlide({ background: e.target.value })} /></label><label>Text<input type="color" value={selectedSlide.foreground} onChange={(e) => updateSlide({ foreground: e.target.value })} /></label></div><label className="field"><span>Operator notes</span><textarea value={selectedSlide.notes} onChange={(e) => updateSlide({ notes: e.target.value })} /></label></>}</section>
        </div>
      </>}</section>
    </div>
  </>
}
