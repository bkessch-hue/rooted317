import { useEffect, useState } from 'react'
import { FileAudio, FileImage, FileVideo, FolderOpen, Link, Search, Trash2, Upload } from 'lucide-react'
import type { MediaAsset } from '../../../shared/domain'
import { EmptyState, WorkspaceHeader } from '../components'
import { mediaUrl } from '../SlideRenderer'

type MediaFilter = 'all' | MediaAsset['type'] | 'missing'

export function MediaLibrary({ report }: { report: (message: string, error?: boolean) => void }): React.JSX.Element {
  const [assets, setAssets] = useState<MediaAsset[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<MediaFilter>('all')
  const selected = assets.find((asset) => asset.id === selectedId) ?? null
  const load = async (): Promise<void> => setAssets(await window.worshipSync.media.list())
  useEffect(() => { void load().catch(() => report('Media library could not be loaded', true)) }, [])

  const importFiles = async (): Promise<void> => {
    try {
      const imported = await window.worshipSync.media.importFiles()
      await load()
      if (imported[0]) setSelectedId(imported[0].id)
      if (imported.length) report(`${imported.length} media ${imported.length === 1 ? 'file' : 'files'} imported`)
    } catch (error) { report(error instanceof Error ? error.message : 'Media import failed', true) }
  }
  const relink = async (): Promise<void> => {
    if (!selected) return
    try { const asset = await window.worshipSync.media.relink(selected.id); await load(); setSelectedId(asset.id); report('Media file relinked') }
    catch (error) { report(error instanceof Error ? error.message : 'Media relink failed', true) }
  }
  const remove = async (): Promise<void> => {
    if (!selected || !window.confirm(`Remove “${selected.name}” from the media library?`)) return
    try { await window.worshipSync.media.remove(selected.id); setSelectedId(null); await load(); report('Media removed') }
    catch (error) { report(error instanceof Error ? error.message : 'Media removal failed', true) }
  }
  const rename = async (name: string): Promise<void> => {
    if (!selected || name.trim() === selected.name) return
    try { await window.worshipSync.media.rename(selected.id, name); await load(); report('Media renamed') }
    catch (error) { report(error instanceof Error ? error.message : 'Media rename failed', true) }
  }

  const filtered = assets.filter((asset) => {
    const matchesFilter = filter === 'all' || filter === 'missing' ? filter !== 'missing' || asset.status === 'missing' : asset.type === filter
    return matchesFilter && `${asset.name} ${asset.fileName}`.toLowerCase().includes(query.toLowerCase())
  })

  return <>
    <WorkspaceHeader eyebrow="Assets" title="Media Library" description="Import supported local files into application-managed storage and detect missing assets." actions={<button className="button primary" onClick={importFiles}><Upload size={15} />Import media</button>} />
    <div className="media-workspace">
      <section className="media-browser">
        <header><label><Search /><input aria-label="Search media" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search media" /></label><div>{(['all', 'image', 'video', 'audio', 'missing'] as MediaFilter[]).map((item) => <button key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}</div></header>
        {filtered.length ? <div className="media-grid">{filtered.map((asset) => <button key={asset.id} className={`${selectedId === asset.id ? 'active' : ''} ${asset.status}`} onClick={() => setSelectedId(asset.id)}>{asset.type === 'image' && asset.status === 'available' ? <img src={mediaUrl(asset.id)} alt="" /> : <span>{asset.type === 'image' ? <FileImage /> : asset.type === 'video' ? <FileVideo /> : <FileAudio />}</span>}<strong>{asset.name}</strong><small>{asset.status === 'missing' ? 'Missing file' : `${asset.type} · ${(asset.sizeBytes / 1_048_576).toFixed(1)} MB`}</small></button>)}</div> : <EmptyState title="No matching media" detail="Import JPG, PNG, GIF, WebP, MP4, WebM, MOV, MP3, WAV, M4A, or OGG files." action={<button className="button primary" onClick={importFiles}><FolderOpen size={14} />Choose files</button>} />}
      </section>
      <aside className="media-preview">{selected ? <><div className="media-preview-stage">{selected.status === 'missing' ? <div className="missing-media"><Link /><strong>File missing</strong><button className="button" onClick={relink}>Relink file</button></div> : selected.type === 'image' ? <img src={mediaUrl(selected.id)} alt={selected.name} /> : selected.type === 'video' ? <video key={selected.id} src={mediaUrl(selected.id)} controls loop /> : <div className="audio-preview"><FileAudio /><audio key={selected.id} src={mediaUrl(selected.id)} controls loop /></div>}</div><label className="field"><span>Name</span><input defaultValue={selected.name} key={selected.id} onBlur={(event) => { void rename(event.target.value) }} /></label><dl><div><dt>File</dt><dd>{selected.fileName}</dd></div><div><dt>Format</dt><dd>{selected.mimeType}</dd></div><div><dt>Size</dt><dd>{(selected.sizeBytes / 1_048_576).toFixed(2)} MB</dd></div><div><dt>Status</dt><dd>{selected.status}</dd></div></dl><div className="media-preview-actions"><button className="button" onClick={relink}><Link size={14} />Relink</button><button className="button" onClick={remove}><Trash2 size={14} />Remove</button></div></> : <EmptyState title="Select media" detail="Choose an imported asset to preview or manage it." />}</aside>
    </div>
  </>
}
