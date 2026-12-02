import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Layers, Lock, Plus, Redo2, Save, Shapes, Trash2, Type, Undo2, Unlock } from 'lucide-react'
import type { MediaAsset, Presentation, Slide, SlideLayer } from '../../../shared/domain'
import { slideLayerTypes, transitionTypes } from '../../../shared/domain'
import { EmptyState, Field, WorkspaceHeader } from '../components'
import { SlideRenderer } from '../SlideRenderer'

function createLayer(slideId: string, type: SlideLayer['type'], position: number): SlideLayer {
  return {
    id: crypto.randomUUID(), slideId, type, name: type === 'text' ? 'Text Layer' : type === 'shape' ? 'Shape Layer' : `${type} Layer`,
    visible: true, locked: false, x: 20, y: 25, width: 60, height: type === 'text' ? 25 : 45,
    rotation: 0, opacity: 1, content: type === 'text' ? 'New text' : '', mediaAssetId: null,
    fill: '#5967d8', color: '#ffffff', fontFamily: 'Inter', fontSize: 64, fontWeight: 700,
    textAlign: 'center', lineHeight: 1.15, letterSpacing: 0, borderRadius: 0, position
  }
}

export function SlideDesigner({ report }: { report: (message: string, error?: boolean) => void }): React.JSX.Element {
  const [presentations, setPresentations] = useState<Presentation[]>([])
  const [media, setMedia] = useState<MediaAsset[]>([])
  const [draft, setDraft] = useState<Presentation | null>(null)
  const [slideId, setSlideId] = useState<string | null>(null)
  const [selectedLayerIds, setSelectedLayerIds] = useState<Set<string>>(new Set())
  const [history, setHistory] = useState<Presentation[]>([])
  const [future, setFuture] = useState<Presentation[]>([])
  const [copiedLayer, setCopiedLayer] = useState<SlideLayer | null>(null)
  const [zoom, setZoom] = useState(70)
  const [snap, setSnap] = useState(true)
  const canvasRef = useRef<HTMLDivElement>(null)

  const slide = draft?.slides.find((item) => item.id === slideId) ?? draft?.slides[0] ?? null
  const layers = slide?.layers ?? []
  const selectedLayer = layers.find((layer) => selectedLayerIds.has(layer.id)) ?? null

  useEffect(() => {
    void Promise.all([window.worshipSync.presentations.list(), window.worshipSync.media.list()]).then(([items, mediaItems]) => {
      setPresentations(items); setMedia(mediaItems)
      if (items[0]) { const selected = structuredClone(items[0]); setDraft(selected); setSlideId(selected.slides[0]?.id ?? null) }
    }).catch((error) => report(error instanceof Error ? error.message : 'Slide Designer data could not be loaded', true))
  }, [])

  const applyDraft = (next: Presentation, recordHistory = true): void => {
    if (draft && recordHistory) { setHistory((items) => [...items.slice(-49), structuredClone(draft)]); setFuture([]) }
    setDraft(next)
  }

  const updateSlide = (patch: Partial<Slide>, recordHistory = true): void => {
    if (!draft || !slide) return
    applyDraft({ ...draft, slides: draft.slides.map((item) => item.id === slide.id ? { ...item, ...patch } : item) }, recordHistory)
  }

  const updateLayer = (id: string, patch: Partial<SlideLayer>, recordHistory = true): void => {
    if (!slide) return
    updateSlide({ layers: layers.map((layer) => layer.id === id ? { ...layer, ...patch } : layer) }, recordHistory)
  }

  const addLayer = (type: SlideLayer['type']): void => {
    if (!slide) return
    const layer = createLayer(slide.id, type, layers.length)
    updateSlide({ layers: [...layers, layer] })
    setSelectedLayerIds(new Set([layer.id]))
  }

  const save = async (): Promise<void> => {
    if (!draft) return
    try {
      const saved = await window.worshipSync.presentations.save({ ...draft, updatedAt: new Date().toISOString() })
      setDraft(saved); setPresentations((items) => items.map((item) => item.id === saved.id ? saved : item)); setHistory([]); setFuture([]); report('Slide design saved')
    } catch (error) { report(error instanceof Error ? error.message : 'Slide design could not be saved', true) }
  }

  const undo = (): void => {
    if (!draft || !history.length) return
    const previous = history[history.length - 1]
    setHistory((items) => items.slice(0, -1)); setFuture((items) => [...items, structuredClone(draft)]); setDraft(previous)
  }
  const redo = (): void => {
    if (!draft || !future.length) return
    const next = future[future.length - 1]
    setFuture((items) => items.slice(0, -1)); setHistory((items) => [...items, structuredClone(draft)]); setDraft(next)
  }

  const beginLayerDrag = (layer: SlideLayer, event: React.PointerEvent): void => {
    if (layer.locked || !canvasRef.current || !draft) return
    event.preventDefault()
    const rect = canvasRef.current.getBoundingClientRect()
    const origin = structuredClone(draft)
    const startX = event.clientX; const startY = event.clientY
    const move = (moveEvent: PointerEvent): void => {
      const grid = snap ? 2 : 0.1
      const x = Math.round(clamp(layer.x + ((moveEvent.clientX - startX) / rect.width) * 100, 0, 100 - layer.width) / grid) * grid
      const y = Math.round(clamp(layer.y + ((moveEvent.clientY - startY) / rect.height) * 100, 0, 100 - layer.height) / grid) * grid
      updateLayer(layer.id, { x, y }, false)
    }
    const end = (): void => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); setHistory((items) => [...items.slice(-49), origin]); setFuture([]) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end)
  }

  const moveLayer = (delta: number): void => {
    if (!selectedLayer || !slide) return
    const index = layers.findIndex((layer) => layer.id === selectedLayer.id)
    const destination = clamp(index + delta, 0, layers.length - 1)
    if (destination === index) return
    const next = [...layers]; const [moved] = next.splice(index, 1); next.splice(destination, 0, moved)
    updateSlide({ layers: next.map((layer, position) => ({ ...layer, position })) })
  }

  const pasteLayer = (): void => {
    if (!copiedLayer || !slide) return
    const pasted = { ...copiedLayer, id: crypto.randomUUID(), slideId: slide.id, name: `${copiedLayer.name} copy`, x: clamp(copiedLayer.x + 2, 0, 100 - copiedLayer.width), y: clamp(copiedLayer.y + 2, 0, 100 - copiedLayer.height), position: layers.length }
    updateSlide({ layers: [...layers, pasted] }); setSelectedLayerIds(new Set([pasted.id]))
  }

  return <>
    <WorkspaceHeader eyebrow="Graphics" title="Slide Designer" description="Design persisted slide layers using the same renderer as preview and live output." actions={<><button className="button" disabled={!history.length} onClick={undo}><Undo2 size={14} />Undo</button><button className="button" disabled={!future.length} onClick={redo}><Redo2 size={14} />Redo</button><button className="button primary" disabled={!draft} onClick={save}><Save size={14} />Save</button></>} />
    <div className="designer-workspace">
      <aside className="designer-slides">
        <select aria-label="Designer presentation" value={draft?.id ?? ''} onChange={(event) => { const selected = presentations.find((item) => item.id === event.target.value); if (selected) { const next = structuredClone(selected); setDraft(next); setSlideId(next.slides[0]?.id ?? null); setSelectedLayerIds(new Set()); setHistory([]); setFuture([]) } }}><option value="">Select presentation</option>{presentations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <div className="designer-slide-list">{draft?.slides.map((item, index) => <button key={item.id} className={slide?.id === item.id ? 'active' : ''} onClick={() => { setSlideId(item.id); setSelectedLayerIds(new Set()) }}><span>{index + 1}</span><SlideRenderer slide={item} /></button>)}</div>
      </aside>
      <section className="designer-center">
        <div className="designer-toolbar"><button onClick={() => addLayer('text')} disabled={!slide}><Type />Text</button><button onClick={() => addLayer('shape')} disabled={!slide}><Shapes />Shape</button><button onClick={() => addLayer('image')} disabled={!slide || !media.some((item) => item.type === 'image')}><Plus />Image</button><span /><label>Snap<input type="checkbox" checked={snap} onChange={(event) => setSnap(event.target.checked)} /></label><label>Zoom<input type="range" min="35" max="120" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label><b>{zoom}%</b></div>
        <div className="designer-canvas-area">{slide ? <div ref={canvasRef} className="designer-canvas-stage" style={{ width: `${zoom}%`, aspectRatio: `${draft?.width ?? 1920}/${draft?.height ?? 1080}` }}><SlideRenderer slide={slide} selectedLayerIds={selectedLayerIds} onLayerPointerDown={beginLayerDrag} onLayerSelect={(layer, event) => { event.stopPropagation(); if (event.metaKey || event.ctrlKey) setSelectedLayerIds((ids) => new Set([...ids, layer.id])); else setSelectedLayerIds(new Set([layer.id])) }} /></div> : <EmptyState title="No slide selected" detail="Create a presentation before opening the designer." />}</div>
      </section>
      <aside className="designer-inspector">
        <section className="designer-layers"><header><Layers /><strong>Layers</strong><div><button title="Move layer up" disabled={!selectedLayer} onClick={() => moveLayer(1)}><ArrowUp /></button><button title="Move layer down" disabled={!selectedLayer} onClick={() => moveLayer(-1)}><ArrowDown /></button></div></header>{[...layers].reverse().map((layer) => <button key={layer.id} className={selectedLayerIds.has(layer.id) ? 'active' : ''} onClick={(event) => { if (event.metaKey || event.ctrlKey) setSelectedLayerIds((ids) => new Set([...ids, layer.id])); else setSelectedLayerIds(new Set([layer.id])) }}><span>{layer.type === 'text' ? <Type /> : layer.type === 'shape' ? <Shapes /> : <Eye />}{layer.name}</span><i onClick={(event) => { event.stopPropagation(); updateLayer(layer.id, { visible: !layer.visible }) }}>{layer.visible ? <Eye /> : <EyeOff />}</i><i onClick={(event) => { event.stopPropagation(); updateLayer(layer.id, { locked: !layer.locked }) }}>{layer.locked ? <Lock /> : <Unlock />}</i></button>)}</section>
        {slide && <section className="designer-properties"><span className="eyebrow">Slide</span><div className="designer-property-grid"><Field label="Transition"><select value={slide.transition ?? 'cut'} onChange={(event) => updateSlide({ transition: event.target.value as Slide['transition'] })}>{transitionTypes.map((type) => <option key={type}>{type}</option>)}</select></Field><Field label="Duration ms"><input type="number" min="0" max="10000" value={slide.transitionDurationMs ?? 0} onChange={(event) => updateSlide({ transitionDurationMs: Number(event.target.value) })} /></Field><Field label="Auto advance"><input type="checkbox" checked={slide.autoAdvance ?? false} onChange={(event) => updateSlide({ autoAdvance: event.target.checked })} /></Field><Field label="Slide seconds"><input type="number" min="0" value={slide.durationSeconds ?? 0} onChange={(event) => updateSlide({ durationSeconds: Number(event.target.value) })} /></Field></div></section>}
        {selectedLayer && <section className="designer-properties"><div className="designer-property-heading"><span className="eyebrow">Selected layer</span><div><button title="Copy layer" onClick={() => setCopiedLayer(structuredClone(selectedLayer))}><Copy /></button><button title="Paste layer" disabled={!copiedLayer} onClick={pasteLayer}><Plus /></button><button title="Delete layer" onClick={() => { updateSlide({ layers: layers.filter((layer) => !selectedLayerIds.has(layer.id)) }); setSelectedLayerIds(new Set()) }}><Trash2 /></button></div></div><Field label="Name"><input value={selectedLayer.name} onChange={(event) => updateLayer(selectedLayer.id, { name: event.target.value })} /></Field>{selectedLayer.type === 'text' && <><Field label="Text"><textarea value={selectedLayer.content} onChange={(event) => updateLayer(selectedLayer.id, { content: event.target.value })} /></Field><div className="designer-property-grid"><Field label="Font"><select value={selectedLayer.fontFamily} onChange={(event) => updateLayer(selectedLayer.id, { fontFamily: event.target.value })}><option>Inter</option><option>Arial</option><option>Georgia</option><option>Times New Roman</option><option>Trebuchet MS</option></select></Field><Field label="Size"><input type="number" min="6" max="500" value={selectedLayer.fontSize} onChange={(event) => updateLayer(selectedLayer.id, { fontSize: Number(event.target.value) })} /></Field><Field label="Color"><input type="color" value={selectedLayer.color} onChange={(event) => updateLayer(selectedLayer.id, { color: event.target.value })} /></Field><Field label="Align"><select value={selectedLayer.textAlign} onChange={(event) => updateLayer(selectedLayer.id, { textAlign: event.target.value as SlideLayer['textAlign'] })}><option>left</option><option>center</option><option>right</option></select></Field></div></>}{selectedLayer.type === 'shape' && <Field label="Fill"><input type="color" value={selectedLayer.fill} onChange={(event) => updateLayer(selectedLayer.id, { fill: event.target.value })} /></Field>}{(selectedLayer.type === 'image' || selectedLayer.type === 'video') && <Field label="Media"><select value={selectedLayer.mediaAssetId ?? ''} onChange={(event) => updateLayer(selectedLayer.id, { mediaAssetId: event.target.value || null })}><option value="">Select media</option>{media.filter((item) => item.type === selectedLayer.type).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>}<div className="designer-property-grid"><Field label="X"><input type="number" value={selectedLayer.x} onChange={(event) => updateLayer(selectedLayer.id, { x: Number(event.target.value) })} /></Field><Field label="Y"><input type="number" value={selectedLayer.y} onChange={(event) => updateLayer(selectedLayer.id, { y: Number(event.target.value) })} /></Field><Field label="Width"><input type="number" value={selectedLayer.width} onChange={(event) => updateLayer(selectedLayer.id, { width: Number(event.target.value) })} /></Field><Field label="Height"><input type="number" value={selectedLayer.height} onChange={(event) => updateLayer(selectedLayer.id, { height: Number(event.target.value) })} /></Field><Field label="Rotation"><input type="number" value={selectedLayer.rotation} onChange={(event) => updateLayer(selectedLayer.id, { rotation: Number(event.target.value) })} /></Field><Field label="Opacity"><input type="number" min="0" max="1" step="0.05" value={selectedLayer.opacity} onChange={(event) => updateLayer(selectedLayer.id, { opacity: Number(event.target.value) })} /></Field></div></section>}
      </aside>
    </div>
  </>
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}
