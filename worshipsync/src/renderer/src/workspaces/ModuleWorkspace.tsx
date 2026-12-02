import { Cable, CheckCircle2, ExternalLink, Save, ShieldAlert, Wrench } from 'lucide-react'
import type { AppSettings } from '../../../shared/domain'
import { WorkspaceHeader } from '../components'

export interface ModuleDefinition {
  title: string
  category: string
  description: string
  capability: string
  blocker?: string
  actions: Array<{ label: string; destination: string }>
}

export function ModuleWorkspace({ id, module, settings, onSettings, onNavigate, report }: { id: string; module: ModuleDefinition; settings: AppSettings; onSettings: (settings: AppSettings) => void; onNavigate: (destination: string) => void; report: (message: string, error?: boolean) => void }): React.JSX.Element {
  const note = settings.moduleNotes?.[id] ?? ''
  const saveNote = async (value: string): Promise<void> => {
    try {
      const saved = await window.worshipSync.settings.patch({ moduleNotes: { ...settings.moduleNotes, [id]: value } })
      onSettings(saved)
      report(`${module.title} configuration saved`)
    } catch (error) { report(error instanceof Error ? error.message : 'Configuration could not be saved', true) }
  }

  return <>
    <WorkspaceHeader eyebrow={module.category} title={module.title} description={module.description} />
    <div className="module-console">
      <section className="module-capability panel">
        <header><div className={`module-status ${module.blocker ? 'blocked' : 'ready'}`}>{module.blocker ? <ShieldAlert /> : <CheckCircle2 />}<span>{module.blocker ? 'External dependency required' : 'Local capability ready'}</span></div><Wrench /></header>
        <h2>{module.capability}</h2>
        <p>{module.blocker ?? 'This workspace uses the local WorshipSync repositories and is available offline.'}</p>
        <div className="module-actions">{module.actions.map((action) => <button className="button" key={action.label} onClick={() => onNavigate(action.destination)}>{action.destination === 'settings' ? <Cable /> : <ExternalLink />}{action.label}</button>)}</div>
      </section>
      <section className="panel module-notes">
        <span className="eyebrow">Persistent setup notes</span>
        <h2>Operator configuration</h2>
        <p>Store routing, credential locations, display assignments, or setup notes here. Secrets should remain in the operating system keychain.</p>
        <textarea aria-label={`${module.title} setup notes`} defaultValue={note} placeholder="Document this workstation's setup..." onBlur={(event) => void saveNote(event.currentTarget.value)} />
        <small><Save />Saved to the local WorshipSync database when this field loses focus.</small>
      </section>
    </div>
  </>
}
