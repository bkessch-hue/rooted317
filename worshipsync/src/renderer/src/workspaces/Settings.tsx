import { useEffect, useState } from 'react'
import { Save, ShieldCheck } from 'lucide-react'
import type { AppSettings } from '../../../shared/domain'
import { Field, WorkspaceHeader } from '../components'

export function Settings({ settings, onSaved, report }: { settings: AppSettings; onSaved: (values: AppSettings) => void; report: (message: string, error?: boolean) => void }): React.JSX.Element {
  const [draft, setDraft] = useState(settings)
  useEffect(() => setDraft(settings), [settings])
  const save = async (): Promise<void> => {
    try { const saved = await window.worshipSync.settings.patch(draft); onSaved(saved); report('Settings saved and applied') }
    catch (error) { report(error instanceof Error ? error.message : 'Unable to save settings', true) }
  }
  return <>
    <WorkspaceHeader eyebrow="Application" title="Settings" description="Configure preferences that persist on this workstation." actions={<button className="button primary" onClick={save}><Save size={15} />Save settings</button>} />
    <div className="settings-grid"><section className="panel settings-section"><span className="eyebrow">General</span><h2>Workspace</h2><Field label="Church or organization name"><input value={draft.organizationName ?? ''} onChange={(e) => setDraft({ ...draft, organizationName: e.target.value })} placeholder="Your church" /></Field><Field label="Operator display name"><input value={draft.operatorName ?? ''} onChange={(e) => setDraft({ ...draft, operatorName: e.target.value })} placeholder="Production operator" /></Field><Field label="Autosave interval"><select value={String(draft.autosaveInterval ?? 30)} onChange={(e) => setDraft({ ...draft, autosaveInterval: Number(e.target.value) as 15 | 30 | 60 })}><option value="15">15 seconds</option><option value="30">30 seconds</option><option value="60">1 minute</option></select></Field></section>
      <section className="panel settings-section"><span className="eyebrow">Appearance</span><h2>Operator interface</h2><div className="choice-row"><button aria-pressed={draft.theme !== 'light'} className={draft.theme !== 'light' ? 'active' : ''} onClick={() => setDraft({ ...draft, theme: 'dark' })}>Midnight</button><button aria-pressed={draft.theme === 'light'} className={draft.theme === 'light' ? 'active' : ''} onClick={() => setDraft({ ...draft, theme: 'light' })}>Studio light</button></div><label className="switch-row"><span><strong>High contrast</strong><small>Increase boundary and text contrast.</small></span><input type="checkbox" checked={Boolean(draft.highContrast)} onChange={(e) => setDraft({ ...draft, highContrast: e.target.checked })} /></label><label className="switch-row"><span><strong>Reduce motion</strong><small>Disable nonessential interface animation.</small></span><input type="checkbox" checked={Boolean(draft.reduceMotion)} onChange={(e) => setDraft({ ...draft, reduceMotion: e.target.checked })} /></label></section>
      <section className="panel settings-section security-card"><ShieldCheck /><div><span className="eyebrow">Security</span><h2>Local-first protection</h2><p>Node integration is disabled in the renderer. Context isolation and sandboxing are active. External integration adapters are not installed in this build.</p></div></section>
    </div>
  </>
}
