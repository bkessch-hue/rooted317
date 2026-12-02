import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Clock3, Plus, Save, Trash2 } from 'lucide-react'
import type { Presentation, ServiceItem, ServicePlan, Song } from '../../../shared/domain'
import { serviceItemTypes, servicePlanSchema } from '../../../shared/domain'
import { EmptyState, Field, SearchField, WorkspaceHeader } from '../components'
import { createServicePlan } from '../factories'
import { useAutosave } from '../useAutosave'

function toLocalDateTime(iso: string): string {
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function libraryTitle(item: Song | Presentation): string {
  return 'name' in item ? item.name : item.title
}

export function Services({ report, autosaveInterval }: { report: (message: string, error?: boolean) => void; autosaveInterval: number }): React.JSX.Element {
  const [plans, setPlans] = useState<ServicePlan[]>([])
  const [draft, setDraft] = useState<ServicePlan | null>(null)
  const [query, setQuery] = useState('')
  const [songs, setSongs] = useState<Song[]>([])
  const [presentations, setPresentations] = useState<Presentation[]>([])
  const [baseline, setBaseline] = useState<string | null>(null)
  const load = async (): Promise<void> => setPlans(await window.worshipSync.services.list())
  useEffect(() => {
    void Promise.all([window.worshipSync.services.list(), window.worshipSync.songs.list(), window.worshipSync.presentations.list()])
      .then(([servicePlans, songLibrary, presentationLibrary]) => { setPlans(servicePlans); setSongs(songLibrary); setPresentations(presentationLibrary) })
      .catch(() => report('Service planning libraries could not be loaded', true))
  }, [])
  const persist = async (plan: ServicePlan): Promise<ServicePlan> => window.worshipSync.services.save({
    ...plan,
    updatedAt: new Date().toISOString(),
    items: plan.items.map((item, position) => ({ ...item, position }))
  })
  useAutosave({
    draft, baseline, intervalSeconds: autosaveInterval,
    validate: (plan) => servicePlanSchema.safeParse(plan).success,
    persist,
    onSaved: (saved) => { setDraft(saved); setBaseline(JSON.stringify(saved)); void load(); report('Service plan autosaved') },
    onError: (error) => report(error instanceof Error ? error.message : 'Service autosave failed', true)
  })
  const save = async (): Promise<void> => {
    if (!draft) return
    try { const saved = await persist(draft); await load(); setDraft(saved); setBaseline(JSON.stringify(saved)); report('Service plan saved') }
    catch (error) { report(error instanceof Error ? error.message : 'Unable to save service', true) }
  }
  const addItem = (): void => {
    if (!draft) return
    const item: ServiceItem = { id: crypto.randomUUID(), servicePlanId: draft.id, type: 'note', title: 'New service item', referenceId: null, durationSeconds: 300, notes: '', position: draft.items.length }
    setDraft({ ...draft, items: [...draft.items, item] })
  }
  const updateItem = (id: string, patch: Partial<ServiceItem>): void => {
    if (draft) setDraft({ ...draft, items: draft.items.map((item) => item.id === id ? { ...item, ...patch } : item) })
  }
  const move = (index: number, delta: number): void => {
    if (!draft) return
    const destination = index + delta
    if (destination < 0 || destination >= draft.items.length) return
    const items = [...draft.items]; [items[index], items[destination]] = [items[destination], items[index]]; setDraft({ ...draft, items })
  }
  const duration = draft?.items.reduce((sum, item) => sum + item.durationSeconds, 0) ?? 0
  return <>
    <WorkspaceHeader eyebrow="Planning" title="Service planner" description="Schedule and order production items with durations and operator notes." actions={<button className="button primary" onClick={() => { const plan = createServicePlan(); setDraft(plan); setBaseline(JSON.stringify(plan)) }}><Plus size={16} />New service</button>} />
    <div className="split-workspace"><aside className="library-pane"><SearchField value={query} onChange={setQuery} placeholder="Search services" /><div className="library-list">{plans.filter((plan) => plan.name.toLowerCase().includes(query.toLowerCase())).map((plan) => <button aria-pressed={draft?.id === plan.id} className={draft?.id === plan.id ? 'active' : ''} key={plan.id} onClick={() => { const selected = structuredClone(plan); setDraft(selected); setBaseline(JSON.stringify(selected)) }}><span><strong>{plan.name}</strong><small>{plan.scheduledAt ? new Date(plan.scheduledAt).toLocaleString() : 'Unscheduled'}</small></span></button>)}</div></aside>
      <section className="editor-pane">{!draft ? <EmptyState title="Select a service" detail="Create or choose a service plan to assemble its production order." /> : <><div className="editor-toolbar"><div className="title-edit"><input value={draft.name} aria-label="Service name" onChange={(e) => setDraft({ ...draft, name: e.target.value })} /><span><Clock3 size={13} /> {Math.floor(duration / 60)} min total</span></div><div><button className="button" onClick={async () => { if (!window.confirm(`Delete “${draft.name}”?`)) return; if (!plans.some((plan) => plan.id === draft.id)) { setDraft(null); setBaseline(null); report('Unsaved service discarded'); return } try { await window.worshipSync.services.remove(draft.id); setDraft(null); setBaseline(null); await load(); report('Service deleted') } catch (error) { report(error instanceof Error ? error.message : 'Unable to delete service', true) } }}><Trash2 size={15} />Delete</button><button className="button primary" onClick={save}><Save size={15} />Save</button></div></div>
        <div className="form-grid"><Field label="Scheduled date and time"><input type="datetime-local" value={draft.scheduledAt ? toLocalDateTime(draft.scheduledAt) : ''} onChange={(e) => setDraft({ ...draft, scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : null })} /></Field><Field label="Rehearsal notes" wide><textarea value={draft.rehearsalNotes} onChange={(e) => setDraft({ ...draft, rehearsalNotes: e.target.value })} /></Field></div>
        <div className="section-heading"><div><span className="eyebrow">Run of service</span><h2>{draft.items.length} items</h2></div><button className="button" onClick={addItem}><Plus size={15} />Add item</button></div>
        {draft.items.length === 0 ? <EmptyState title="No service items" detail="Add a song, scripture, presentation, media, announcement, or operator note." action={<button className="button primary" onClick={addItem}>Add first item</button>} /> : <div className="service-items">{draft.items.map((item, index) => {
          const linkedOptions = item.type === 'song' ? songs : item.type === 'presentation' ? presentations : []
          return <article key={item.id}><span className="service-order">{String(index + 1).padStart(2, '0')}</span><select aria-label={`Item ${index + 1} type`} value={item.type} onChange={(e) => updateItem(item.id, { type: e.target.value as ServiceItem['type'], referenceId: null })}>{serviceItemTypes.map((type) => <option key={type}>{type}</option>)}</select><div className="service-item-copy"><input value={item.title} aria-label="Item title" onChange={(e) => updateItem(item.id, { title: e.target.value })} />{linkedOptions.length > 0 && <select aria-label={`Link ${item.type} library item`} value={item.referenceId ?? ''} onChange={(e) => { const linked = linkedOptions.find((option) => option.id === e.target.value); updateItem(item.id, { referenceId: linked?.id ?? null, title: linked ? libraryTitle(linked) : item.title }) }}><option value="">Manual / unlinked</option>{linkedOptions.map((option) => <option key={option.id} value={option.id}>{libraryTitle(option)}</option>)}</select>}<textarea aria-label={`Notes for ${item.title}`} value={item.notes} placeholder="Operator or rehearsal notes" onChange={(e) => updateItem(item.id, { notes: e.target.value })} /></div><label className="duration-field"><span>Minutes</span><input type="number" min="0" max="1440" value={Math.round(item.durationSeconds / 60)} onChange={(e) => updateItem(item.id, { durationSeconds: Math.max(0, Math.min(86_400, Math.round(Number(e.target.value) * 60))) })} /></label><div className="item-actions"><button aria-label={`Move ${item.title} up`} className="icon-button" disabled={index === 0} onClick={() => move(index, -1)}><ChevronUp /></button><button aria-label={`Move ${item.title} down`} className="icon-button" disabled={index === draft.items.length - 1} onClick={() => move(index, 1)}><ChevronDown /></button><button aria-label={`Remove ${item.title}`} className="icon-button danger" onClick={() => setDraft({ ...draft, items: draft.items.filter((candidate) => candidate.id !== item.id) })}><Trash2 /></button></div></article>
        })}</div>}
      </>}</section></div>
  </>
}
