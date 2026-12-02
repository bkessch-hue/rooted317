import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft, ArrowRight, AudioLines, ChevronDown, ChevronUp, CircleStop, Copy, ExternalLink, Eye,
  FileStack, Grid3X3, Images, KeyboardMusic, List, ListMusic, Maximize2, Moon, PanelBottomClose,
  PanelBottomOpen, Play, Redo2, RotateCcw, Save, Search, Settings as SettingsIcon,
  MessageSquareOff, MonitorCog, Snowflake, Sparkles, SquarePen, Trash2, Type, Undo2, VideoOff
} from 'lucide-react'
import type { AppSettings, MediaAsset, Presentation, ServicePlan, Slide, SlideLayer, Song } from '../../../shared/domain'
import { emptyLiveSnapshot, type LiveSnapshot, type OutputCommand } from '../../../shared/output'
import { SlideRenderer } from '../SlideRenderer'

type LibraryTab = 'presentations' | 'songs' | 'services' | 'favorites' | 'recent'
type BottomTab = NonNullable<AppSettings['productionBottomTab']>
type MonitorLayout = NonNullable<AppSettings['productionMonitorLayout']>

interface ProductionProps {
  settings: AppSettings
  onSettings: (settings: AppSettings) => void
  onNavigate: (page: string) => void
  report: (message: string, error?: boolean) => void
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}

function sectionTone(slide: Slide): string {
  const label = slide.title.toLowerCase()
  if (label.includes('chorus')) return 'chorus'
  if (label.includes('bridge')) return 'bridge'
  if (label.includes('verse')) return 'verse'
  if (label.includes('intro') || label.includes('ending')) return 'bookend'
  return 'default'
}

function ProductionMonitor({ label, slide, live, compact = false }: { label: string; slide: Slide | null; live?: LiveSnapshot; compact?: boolean }): React.JSX.Element {
  const blackout = Boolean(live?.blackout)
  const clearText = Boolean(live?.clearText)
  const clearBackground = Boolean(live?.clearBackground || live?.clearMedia)
  return <div className={`production-monitor ${compact ? 'compact' : ''} ${blackout ? 'blackout' : ''}`}>
    <header><span>{label}</span>{live?.frozen && <b>FROZEN</b>}</header>
    <SlideRenderer className="production-monitor-canvas" slide={slide} blackout={blackout} clearText={clearText} clearBackground={clearBackground} clearMedia={Boolean(live?.clearMedia)} revision={live?.revision ?? 0} />
  </div>
}

export function Production({ settings, onSettings, onNavigate, report }: ProductionProps): React.JSX.Element {
  const [presentations, setPresentations] = useState<Presentation[]>([])
  const [songs, setSongs] = useState<Song[]>([])
  const [services, setServices] = useState<ServicePlan[]>([])
  const [media, setMedia] = useState<MediaAsset[]>([])
  const [selectedPresentationId, setSelectedPresentationId] = useState<string | null>(settings.productionSelectedPresentationId ?? null)
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null)
  const [previewSlideId, setPreviewSlideId] = useState<string | null>(null)
  const [selectedSlideIds, setSelectedSlideIds] = useState<Set<string>>(new Set())
  const [live, setLive] = useState<LiveSnapshot>(emptyLiveSnapshot())
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('presentations')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<'grid' | 'list'>(settings.productionView ?? 'grid')
  const [thumbnailSize, setThumbnailSize] = useState(settings.productionThumbnailSize ?? 190)
  const [leftWidth, setLeftWidth] = useState(settings.productionLibraryWidth ?? 284)
  const [rightWidth, setRightWidth] = useState(settings.productionInspectorWidth ?? 376)
  const [bottomHeight, setBottomHeight] = useState(settings.productionBottomHeight ?? 180)
  const [bottomCollapsed, setBottomCollapsed] = useState(settings.productionBottomCollapsed ?? false)
  const [history, setHistory] = useState<Presentation[]>([])
  const [future, setFuture] = useState<Presentation[]>([])
  const [autoAdvanceSeconds, setAutoAdvanceSeconds] = useState(0)
  const [directLive, setDirectLive] = useState(settings.productionDirectLive ?? false)
  const [monitorLayout, setMonitorLayout] = useState<MonitorLayout>(settings.productionMonitorLayout ?? 'side-by-side')
  const [bottomTab, setBottomTab] = useState<BottomTab>(settings.productionBottomTab ?? 'service')
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; slideId: string } | null>(null)

  const selectedPresentation = presentations.find((item) => item.id === selectedPresentationId) ?? null
  const selectedService = services.find((item) => item.id === selectedServiceId) ?? services[0] ?? null
  const previewIndex = Math.max(0, selectedPresentation?.slides.findIndex((slide) => slide.id === previewSlideId) ?? 0)
  const previewSlide = selectedPresentation?.slides[previewIndex] ?? null
  const canNavigateLive = Boolean(selectedPresentation && live.presentationId === selectedPresentation.id && live.slide)

  useEffect(() => {
    let latestRevision = -1
    const applyLive = (state: LiveSnapshot): void => { if (state.revision >= latestRevision) { latestRevision = state.revision; setLive(state) } }
    const unsubscribe = window.worshipSync.output.onChanged(applyLive)
    void Promise.all([
      window.worshipSync.presentations.list(),
      window.worshipSync.songs.list(),
      window.worshipSync.services.list(),
      window.worshipSync.media.list(),
      window.worshipSync.output.getState()
    ]).then(([presentationLibrary, songLibrary, serviceLibrary, mediaLibrary, outputState]) => {
      setPresentations(presentationLibrary)
      setSongs(songLibrary)
      setServices(serviceLibrary)
      setMedia(mediaLibrary)
      applyLive(outputState)
      const selected = presentationLibrary.find((item) => item.id === settings.productionSelectedPresentationId) ?? presentationLibrary[0]
      if (selected) { setSelectedPresentationId(selected.id); setPreviewSlideId(selected.slides[0]?.id ?? null) }
      if (serviceLibrary[0]) setSelectedServiceId(serviceLibrary[0].id)
    }).catch((error) => report(error instanceof Error ? error.message : 'Production libraries could not be loaded', true))
    const closeContextMenu = (): void => setContextMenu(null)
    window.addEventListener('click', closeContextMenu)
    return () => { unsubscribe(); window.removeEventListener('click', closeContextMenu) }
  }, [])

  useEffect(() => {
    const delay = live.slide?.autoAdvance && live.slide.durationSeconds ? live.slide.durationSeconds : autoAdvanceSeconds
    if (!delay || !selectedPresentation || !canNavigateLive || live.frozen || live.slideIndex >= selectedPresentation.slides.length - 1) return
    const timer = window.setTimeout(() => { void sendOutput({ type: 'next', presentation: selectedPresentation }) }, delay * 1000)
    return () => window.clearTimeout(timer)
  }, [autoAdvanceSeconds, live.revision, selectedPresentationId])

  useEffect(() => {
    const handleCommand = (event: Event): void => {
      const command = (event as CustomEvent<string>).detail
      if (command === 'production.go-live') takePreviewLive()
      if (command === 'production.previous' && selectedPresentation && canNavigateLive && live.slideIndex > 0) void sendOutput({ type: 'previous', presentation: selectedPresentation })
      if (command === 'production.next' && selectedPresentation && canNavigateLive && live.slideIndex < selectedPresentation.slides.length - 1) void sendOutput({ type: 'next', presentation: selectedPresentation })
      if (command === 'production.clear-text') void sendOutput({ type: 'toggle-clear-text' })
      if (command === 'production.clear-background') void sendOutput({ type: 'toggle-clear-background' })
      if (command === 'production.blackout') void sendOutput({ type: 'toggle-blackout' })
      if (command === 'production.restore') void sendOutput({ type: 'restore-output' })
    }
    window.addEventListener('worshipsync:command', handleCommand)
    return () => window.removeEventListener('worshipsync:command', handleCommand)
  }, [selectedPresentation, previewSlideId, live.revision])

  const saveSettings = async (patch: AppSettings): Promise<void> => {
    try { onSettings(await window.worshipSync.settings.patch(patch)) }
    catch (error) { report(error instanceof Error ? error.message : 'Production layout could not be saved', true) }
  }

  const selectPresentation = (presentation: Presentation): void => {
    setSelectedPresentationId(presentation.id)
    setPreviewSlideId(presentation.slides[0]?.id ?? null)
    setSelectedSlideIds(new Set())
    setHistory([])
    setFuture([])
    void saveSettings({ productionSelectedPresentationId: presentation.id })
  }

  const persistPresentation = async (next: Presentation, previous?: Presentation): Promise<void> => {
    const updated = { ...next, updatedAt: new Date().toISOString(), slides: next.slides.map((slide, position) => ({ ...slide, position })) }
    if (previous) { setHistory((items) => [...items.slice(-29), structuredClone(previous)]); setFuture([]) }
    setPresentations((items) => items.map((item) => item.id === updated.id ? updated : item))
    try {
      const saved = await window.worshipSync.presentations.save(updated)
      setPresentations((items) => items.map((item) => item.id === saved.id ? saved : item))
    } catch (error) {
      if (previous) setPresentations((items) => items.map((item) => item.id === previous.id ? previous : item))
      report(error instanceof Error ? error.message : 'Presentation change could not be saved', true)
    }
  }

  const undo = (): void => {
    if (!selectedPresentation || history.length === 0) return
    const previous = history[history.length - 1]
    setHistory((items) => items.slice(0, -1))
    setFuture((items) => [...items, structuredClone(selectedPresentation)])
    void persistPresentation(previous)
  }

  const redo = (): void => {
    if (!selectedPresentation || future.length === 0) return
    const next = future[future.length - 1]
    setFuture((items) => items.slice(0, -1))
    setHistory((items) => [...items, structuredClone(selectedPresentation)])
    void persistPresentation(next)
  }

  const sendOutput = async (command: OutputCommand): Promise<void> => {
    try { setLive(await window.worshipSync.output.command(command)) }
    catch (error) { report(error instanceof Error ? error.message : 'Output command failed', true) }
  }

  const takePreviewLive = (): void => {
    if (selectedPresentation && previewSlide) void sendOutput({ type: 'go-live', presentation: selectedPresentation, slideIndex: previewIndex })
  }

  const duplicateSlide = (slideId: string): void => {
    if (!selectedPresentation) return
    const index = selectedPresentation.slides.findIndex((slide) => slide.id === slideId)
    const source = selectedPresentation.slides[index]
    if (!source) return
    const duplicateId = crypto.randomUUID()
    const duplicate = {
      ...source,
      id: duplicateId,
      title: `${source.title} copy`,
      layers: source.layers?.map((layer) => ({ ...layer, id: crypto.randomUUID(), slideId: duplicateId }))
    }
    const slides = [...selectedPresentation.slides]
    slides.splice(index + 1, 0, duplicate)
    setPreviewSlideId(duplicate.id)
    void persistPresentation({ ...selectedPresentation, slides }, selectedPresentation)
  }

  const removeSlides = (slideId: string): void => {
    if (!selectedPresentation) return
    const ids = selectedSlideIds.has(slideId) ? selectedSlideIds : new Set([slideId])
    if (selectedPresentation.slides.length - ids.size < 1) { report('A presentation must contain at least one slide', true); return }
    const slides = selectedPresentation.slides.filter((slide) => !ids.has(slide.id))
    setSelectedSlideIds(new Set())
    setPreviewSlideId(slides[0]?.id ?? null)
    void persistPresentation({ ...selectedPresentation, slides }, selectedPresentation)
  }

  const reorderSlide = (sourceId: string, destinationId: string): void => {
    if (!selectedPresentation || sourceId === destinationId) return
    const slides = [...selectedPresentation.slides]
    const sourceIndex = slides.findIndex((slide) => slide.id === sourceId)
    const destinationIndex = slides.findIndex((slide) => slide.id === destinationId)
    if (sourceIndex < 0 || destinationIndex < 0) return
    const [moved] = slides.splice(sourceIndex, 1)
    slides.splice(destinationIndex, 0, moved)
    void persistPresentation({ ...selectedPresentation, slides }, selectedPresentation)
  }

  const applyMediaToPreview = (asset: MediaAsset): void => {
    if (!selectedPresentation || !previewSlide || asset.type === 'audio') return
    const existingLayers: SlideLayer[] = previewSlide.layers?.length ? previewSlide.layers : previewSlide.body ? [{ id:crypto.randomUUID(), slideId:previewSlide.id, type:'text', name:'Slide text', visible:true, locked:false, x:8, y:12, width:84, height:76, rotation:0, opacity:1, content:previewSlide.body, mediaAssetId:null, fill:'#000000', color:previewSlide.foreground, fontFamily:'Inter', fontSize:72, fontWeight:700, textAlign:'center', lineHeight:1.12, letterSpacing:0, borderRadius:0, position:1 }] : []
    const background: SlideLayer = { id:crypto.randomUUID(), slideId:previewSlide.id, type:asset.type, name:asset.name, visible:true, locked:false, x:0, y:0, width:100, height:100, rotation:0, opacity:1, content:'', mediaAssetId:asset.id, fill:'#000000', color:'#ffffff', fontFamily:'Inter', fontSize:64, fontWeight:700, textAlign:'center', lineHeight:1, letterSpacing:0, borderRadius:0, position:0 }
    const layers = [background, ...existingLayers.filter((layer)=>!(layer.position===0&&(layer.type==='image'||layer.type==='video')))].map((layer,position)=>({...layer,position}))
    const slides=selectedPresentation.slides.map((slide)=>slide.id===previewSlide.id?{...slide,layers}:slide)
    void persistPresentation({...selectedPresentation,slides},selectedPresentation)
    report(`${asset.name} applied without removing slide text`)
  }

  const setPreviewTransition = (transition: Slide['transition']): void => {
    if(!selectedPresentation||!previewSlide)return
    const slides=selectedPresentation.slides.map((slide)=>slide.id===previewSlide.id?{...slide,transition,transitionDurationMs:transition==='cut'?0:500}:slide)
    void persistPresentation({...selectedPresentation,slides},selectedPresentation)
  }

  const beginResize = (panel: 'left' | 'right' | 'bottom', event: React.PointerEvent): void => {
    event.currentTarget.setPointerCapture(event.pointerId)
    let nextValue = panel === 'left' ? leftWidth : panel === 'right' ? rightWidth : bottomHeight
    const move = (moveEvent: PointerEvent): void => {
      if (panel === 'left') { nextValue = clamp(moveEvent.clientX - 74, 220, 480); setLeftWidth(nextValue) }
      if (panel === 'right') { nextValue = clamp(window.innerWidth - moveEvent.clientX, 280, 520); setRightWidth(nextValue) }
      if (panel === 'bottom') { nextValue = clamp(window.innerHeight - moveEvent.clientY, 120, 360); setBottomHeight(nextValue) }
    }
    const end = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      const patch = panel === 'left' ? { productionLibraryWidth: Math.round(nextValue) } : panel === 'right' ? { productionInspectorWidth: Math.round(nextValue) } : { productionBottomHeight: Math.round(nextValue) }
      void saveSettings(patch)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
  }

  const recentItems = useMemo(() => [
    ...presentations.map((item) => ({ id: item.id, label: item.name, kind: 'Presentation', updatedAt: item.updatedAt, action: () => selectPresentation(item) })),
    ...songs.map((item) => ({ id: item.id, label: item.title, kind: 'Song', updatedAt: item.updatedAt, action: () => onNavigate('songs') }))
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12), [presentations, songs])

  const filteredPresentations = presentations.filter((item) => item.name.toLowerCase().includes(query.toLowerCase()))
  const filteredSongs = songs.filter((item) => `${item.title} ${item.author}`.toLowerCase().includes(query.toLowerCase()))
  const filteredServices = services.filter((item) => item.name.toLowerCase().includes(query.toLowerCase()))

  return <div className="production-workspace">
    <header className="production-toolbar">
      <div className="production-mode-group">
        <button className="active"><Play />Show</button>
        <button onClick={() => onNavigate('designer')}><SquarePen />Edit</button>
        <button onClick={() => onNavigate('songs')}><ListMusic />Songs</button>
        <button onClick={() => onNavigate('media')}><Images />Media</button>
        <button onClick={() => onNavigate('services')}><FileStack />Service</button>
      </div>
      <label className="production-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the production library" /></label>
      <div className="production-history">
        <button aria-label="Undo production change" disabled={!history.length} onClick={undo}><Undo2 /></button>
        <button aria-label="Redo production change" disabled={!future.length} onClick={redo}><Redo2 /></button>
      </div>
      <div className="production-status"><span className={live.slide ? 'online' : ''} /><div><b>{live.slide ? 'Audience active' : 'Output idle'}</b><small>{live.presentationName || 'No slide live'}</small></div></div>
      <div className="production-status"><span /><div><b>Devices unavailable</b><small>No adapters installed</small></div></div>
      <button className="toolbar-icon" title="Open output window" onClick={() => { void window.worshipSync.output.openWindow().catch(() => report('Output window could not be opened', true)) }}><ExternalLink /></button>
      <button className="toolbar-icon" title="Settings" onClick={() => onNavigate('settings')}><SettingsIcon /></button>
    </header>

    <div className={`production-grid ${bottomCollapsed ? 'bottom-collapsed' : ''}`} style={{ gridTemplateColumns: `${leftWidth}px 5px minmax(360px, 1fr) 5px ${rightWidth}px`, gridTemplateRows: `minmax(340px, 1fr) 5px ${bottomCollapsed ? 36 : bottomHeight}px` }}>
      <aside className="production-library">
        <div className="production-panel-title"><div><span>LIBRARY</span><strong>Show Content</strong></div><button title="Collapse application sidebar" onClick={() => onNavigate('overview')}><Maximize2 /></button></div>
        <div className="library-tab-row">
          {(['presentations', 'songs', 'services', 'favorites', 'recent'] as LibraryTab[]).map((tab) => <button key={tab} aria-label={`${tab} library`} className={libraryTab === tab ? 'active' : ''} onClick={() => setLibraryTab(tab)}>{tab.slice(0, 4)}</button>)}
        </div>
        <div className="production-library-list">
          {libraryTab === 'presentations' && filteredPresentations.map((item) => <button key={item.id} className={selectedPresentationId === item.id ? 'active' : ''} onClick={() => selectPresentation(item)}><Eye /><span><strong>{item.name}</strong><small>{item.slides.length} slides · {item.aspectRatio}</small></span></button>)}
          {libraryTab === 'songs' && filteredSongs.map((item) => <button key={item.id} onClick={() => onNavigate('songs')}><ListMusic /><span><strong>{item.title}</strong><small>{item.author || 'Unknown author'}</small></span></button>)}
          {libraryTab === 'services' && filteredServices.map((item) => <button key={item.id} className={selectedServiceId === item.id ? 'active' : ''} onClick={() => { setSelectedServiceId(item.id); const linked = item.items.find((serviceItem) => serviceItem.type === 'presentation' && serviceItem.referenceId); const presentation = presentations.find((candidate) => candidate.id === linked?.referenceId); if (presentation) selectPresentation(presentation) }}><FileStack /><span><strong>{item.name}</strong><small>{item.items.length} items</small></span></button>)}
          {libraryTab === 'favorites' && filteredSongs.filter((item) => item.favorite).map((item) => <button key={item.id} onClick={() => onNavigate('songs')}><ListMusic /><span><strong>{item.title}</strong><small>Favorite song</small></span></button>)}
          {libraryTab === 'recent' && recentItems.map((item) => <button key={`${item.kind}-${item.id}`} onClick={item.action}><RotateCcw /><span><strong>{item.label}</strong><small>{item.kind}</small></span></button>)}
          {((libraryTab === 'presentations' && !filteredPresentations.length) || (libraryTab === 'songs' && !filteredSongs.length) || (libraryTab === 'services' && !filteredServices.length) || (libraryTab === 'favorites' && !filteredSongs.some((item) => item.favorite)) || (libraryTab === 'recent' && !recentItems.length)) && <div className="production-empty"><p>No matching local content.</p><button onClick={()=>onNavigate(libraryTab==='songs'?'songs':libraryTab==='services'?'services':'presentations')}>Create or import content</button></div>}
        </div>
      </aside>

      <div className="production-resizer vertical" onPointerDown={(event) => beginResize('left', event)} />

      <main className="production-slides">
        <header className="slides-header">
          <div><span>PRESENTATION</span><h1>{selectedPresentation?.name ?? 'Select a presentation'}</h1></div>
          <div className="slides-view-controls">
            <button aria-label="Grid slide view" aria-pressed={view === 'grid'} onClick={() => { setView('grid'); void saveSettings({ productionView: 'grid' }) }}><Grid3X3 /></button>
            <button aria-label="List slide view" aria-pressed={view === 'list'} onClick={() => { setView('list'); void saveSettings({ productionView: 'list' }) }}><List /></button>
            <input aria-label="Slide thumbnail size" type="range" min="140" max="300" value={thumbnailSize} onChange={(event) => setThumbnailSize(Number(event.target.value))} onPointerUp={() => { void saveSettings({ productionThumbnailSize: thumbnailSize }) }} />
            <label>Auto<select aria-label="Automatic slide advancement" value={autoAdvanceSeconds} onChange={(event) => setAutoAdvanceSeconds(Number(event.target.value))}><option value="0">Off</option><option value="5">5 sec</option><option value="10">10 sec</option></select></label>
            <button className={directLive ? 'direct-live-active' : ''} aria-pressed={directLive} title="Toggle slide click behavior" onClick={() => { const next = !directLive; setDirectLive(next); void saveSettings({ productionDirectLive: next }) }}>{directLive ? 'DIRECT' : 'PREVIEW'}</button>
            <button title="Edit presentation" disabled={!selectedPresentation} onClick={() => onNavigate('designer')}><SquarePen /></button>
            <button title="Save presentation" disabled={!selectedPresentation} onClick={() => selectedPresentation && persistPresentation(selectedPresentation)}><Save /></button>
          </div>
        </header>
        {!selectedPresentation ? <div className="production-empty large"><Eye /><h2>No presentation selected</h2><p>Choose a real presentation from the production library.</p></div> : <div className={`production-slide-board ${view}`} style={{ '--thumbnail-size': `${thumbnailSize}px` } as React.CSSProperties}>
          {selectedPresentation.slides.map((slide, index) => {
            const selected = selectedSlideIds.has(slide.id)
            const previewed = slide.id === previewSlideId
            const isLive = live.slideId === slide.id && live.presentationId === selectedPresentation.id
            return <article
              key={slide.id}
              draggable
              className={`production-slide-card tone-${sectionTone(slide)} ${selected ? 'selected' : ''} ${previewed ? 'previewed' : ''} ${isLive ? 'live' : ''}`}
              onDragStart={(event) => event.dataTransfer.setData('text/worshipsync-slide', slide.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => { event.preventDefault(); reorderSlide(event.dataTransfer.getData('text/worshipsync-slide'), slide.id) }}
              onClick={(event) => { setPreviewSlideId(slide.id); if (event.metaKey || event.ctrlKey) setSelectedSlideIds((ids) => { const next = new Set(ids); if (next.has(slide.id)) next.delete(slide.id); else next.add(slide.id); return next }); else setSelectedSlideIds(new Set([slide.id])); if (directLive && !(event.metaKey || event.ctrlKey)) void sendOutput({ type: 'go-live', presentation: selectedPresentation, slideIndex: index }) }}
              onDoubleClick={takePreviewLive}
              onContextMenu={(event) => { event.preventDefault(); setContextMenu({ x: event.clientX, y: event.clientY, slideId: slide.id }) }}
            >
              <header><span>{index + 1}</span><b>{slide.title || `Slide ${index + 1}`} · {slide.durationSeconds ? `${slide.durationSeconds}s` : 'manual'} · {slide.transition ?? 'cut'}</b>{isLive && <em>LIVE</em>}{previewed && !isLive && <em>PREVIEW</em>}</header>
              <SlideRenderer className="production-slide-image" slide={slide} />
            </article>
          })}
        </div>}
      </main>

      <div className="production-resizer vertical" onPointerDown={(event) => beginResize('right', event)} />

      <aside className="production-output-panel">
        <div className="monitor-layout-picker"><MonitorCog/><select aria-label="Monitor layout" value={monitorLayout} onChange={(event)=>{const next=event.target.value as MonitorLayout;setMonitorLayout(next);void saveSettings({productionMonitorLayout:next})}}><option value="side-by-side">Preview + Program</option><option value="stacked">Stacked</option><option value="program">Program only</option><option value="multiview">Output multiview</option></select></div>
        <div className={`production-monitor-grid layout-${monitorLayout}`}>{monitorLayout!=='program'&&<ProductionMonitor label="PREVIEW" slide={previewSlide} />}<ProductionMonitor label="PROGRAM" slide={live.slide} live={live} /></div>
        <div className="production-output-actions">
          <button disabled={!canNavigateLive || live.slideIndex <= 0} onClick={() => selectedPresentation && sendOutput({ type: 'previous', presentation: selectedPresentation })}><ArrowLeft />Previous</button>
          <button className="go-live" disabled={!previewSlide} onClick={takePreviewLive}><Play />GO LIVE</button>
          <button disabled={!canNavigateLive || !selectedPresentation || live.slideIndex >= selectedPresentation.slides.length - 1} onClick={() => selectedPresentation && sendOutput({ type: 'next', presentation: selectedPresentation })}>Next<ArrowRight /></button>
        </div>
        <div className="production-clear-grid">
          <button aria-pressed={live.clearText} className={live.clearText ? 'active' : ''} onClick={() => sendOutput({ type: 'toggle-clear-text' })}><Type />Text</button>
          <button aria-pressed={live.clearMedia} className={live.clearMedia ? 'active' : ''} onClick={() => sendOutput({ type: 'toggle-clear-media' })}><Images />Media</button>
          <button aria-pressed={live.clearBackground} className={live.clearBackground ? 'active' : ''} onClick={() => sendOutput({ type: 'toggle-clear-background' })}><VideoOff />Background</button>
          <button aria-pressed={live.clearAudio} className={live.clearAudio ? 'active' : ''} onClick={() => sendOutput({ type: 'toggle-clear-audio' })}><AudioLines />Audio</button>
          <button aria-pressed={live.clearMessages} className={live.clearMessages ? 'active' : ''} onClick={() => sendOutput({ type: 'toggle-clear-messages' })}><MessageSquareOff />Messages</button>
          <button aria-pressed={live.frozen} className={live.frozen ? 'active' : ''} onClick={() => sendOutput({ type: 'toggle-freeze' })}><Snowflake />Freeze</button>
          <button aria-pressed={live.blackout} className={live.blackout ? 'danger' : ''} onClick={() => sendOutput({ type: 'toggle-blackout' })}><Moon />Blackout</button>
          <button onClick={() => sendOutput({ type: 'restore-output' })}><RotateCcw />Restore</button>
          <button onClick={() => sendOutput({ type: 'clear-all' })}><CircleStop />Clear all</button>
        </div>
        <section className="production-output-previews">
          <ProductionMonitor label="AUDIENCE OUTPUT" slide={live.slide} live={live} compact />
          <div className="unavailable-output"><span>STAGE</span><b>Not configured</b><small>Stage Display module unavailable</small></div>
          <div className="unavailable-output"><span>BROADCAST</span><b>Not configured</b><small>Broadcast module unavailable</small></div>
        </section>
      </aside>

      <div className="production-resizer horizontal" onPointerDown={(event) => beginResize('bottom', event)} />
      <section className="production-run-order">
        <header><div className="production-dock-tabs">{(['service','media','audio','themes','transitions','ableton'] as BottomTab[]).map((tab)=><button key={tab} className={bottomTab===tab?'active':''} onClick={()=>{setBottomTab(tab);void saveSettings({productionBottomTab:tab})}}>{tab}</button>)}</div><div>{bottomTab==='service'&&<select aria-label="Active service plan" value={selectedService?.id ?? ''} onChange={(event) => setSelectedServiceId(event.target.value)}><option value="">No service selected</option>{services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select>}<button onClick={() => { const next = !bottomCollapsed; setBottomCollapsed(next); void saveSettings({ productionBottomCollapsed: next }) }}>{bottomCollapsed ? <PanelBottomOpen /> : <PanelBottomClose />}{bottomCollapsed ? 'Expand' : 'Collapse'}</button></div></header>
        {!bottomCollapsed&&bottomTab==='service'&&<div className="run-order-items">{selectedService?.items.length ? selectedService.items.map((item, index) => {
          const linkedPresentation = item.type === 'presentation' ? presentations.find((presentation) => presentation.id === item.referenceId) : null
          const linkedSong = item.type === 'song' && item.referenceId
          const content = <><span>{String(index + 1).padStart(2, '0')}</span><strong>{item.title}</strong><small>{item.type} · {Math.round(item.durationSeconds / 60)} min</small></>
          if (linkedPresentation) return <button key={item.id} onClick={() => selectPresentation(linkedPresentation)}>{content}</button>
          if (linkedSong) return <button key={item.id} onClick={() => onNavigate('songs')}>{content}</button>
          return <div key={item.id}>{content}</div>
        }) : <div className="production-empty"><p>No service items are scheduled.</p><button onClick={()=>onNavigate('services')}>Build a service</button></div>}</div>}
        {!bottomCollapsed&&(bottomTab==='media'||bottomTab==='audio')&&<div className="production-media-bin">{media.filter((asset)=>bottomTab==='audio'?asset.type==='audio':asset.type!=='audio').map((asset)=><button key={asset.id} disabled={asset.status!=='available'} onClick={()=>asset.type==='audio'?onNavigate('audio'):applyMediaToPreview(asset)} title={asset.type==='audio'?'Open audio controls':`Apply ${asset.name} to preview slide`}><span>{asset.type==='image'?<img src={`worshipsync-media://asset/${asset.id}`} alt=""/>:asset.type==='video'?<VideoOff/>:<AudioLines/>}</span><strong>{asset.name}</strong><small>{asset.type}</small></button>)}{!media.some((asset)=>bottomTab==='audio'?asset.type==='audio':asset.type!=='audio')&&<div className="production-empty"><p>No {bottomTab} assets imported.</p><button onClick={()=>onNavigate('media')}>Import media</button></div>}</div>}
        {!bottomCollapsed&&bottomTab==='themes'&&<div className="production-dock-actions"><Sparkles/><div><strong>Editable themes and templates</strong><small>Apply and edit layered looks in the designer.</small></div><button onClick={()=>onNavigate('themes')}>Open library</button></div>}
        {!bottomCollapsed&&bottomTab==='transitions'&&<div className="production-transition-bin">{(['cut','fade','crossfade','dissolve','slide','push','wipe','zoom'] as const).map((transition)=><button key={transition} className={previewSlide?.transition===transition?'active':''} onClick={()=>setPreviewTransition(transition)}>{transition}</button>)}</div>}
        {!bottomCollapsed&&bottomTab==='ableton'&&<div className="production-dock-actions"><KeyboardMusic/><div><strong>Ableton not connected</strong><small>Transport remains disabled until a verified MIDI or Max for Live adapter is installed.</small></div><button onClick={()=>onNavigate('ableton')}>Connection setup</button></div>}
      </section>
    </div>

    {contextMenu && <div className="production-context-menu" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={(event) => event.stopPropagation()}>
      <button onClick={() => { setPreviewSlideId(contextMenu.slideId); const index = selectedPresentation?.slides.findIndex((slide) => slide.id === contextMenu.slideId) ?? -1; if (selectedPresentation && index >= 0) void sendOutput({ type: 'go-live', presentation: selectedPresentation, slideIndex: index }); setContextMenu(null) }}><Play />Go Live</button>
      <button onClick={() => { duplicateSlide(contextMenu.slideId); setContextMenu(null) }}><Copy />Duplicate</button>
      <button onClick={() => { removeSlides(contextMenu.slideId); setContextMenu(null) }}><Trash2 />Delete</button>
    </div>}
  </div>
}
