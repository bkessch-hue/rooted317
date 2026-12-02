import { useEffect, useRef, useState } from 'react'
import { Activity, ChevronLeft, ChevronRight, CircleGauge, FileStack, Images, LayoutDashboard, ListMusic, MonitorUp, PenTool, Presentation, Settings as SettingsIcon } from 'lucide-react'
import type { AppSettings } from '../../shared/domain'
import { Dashboard } from './workspaces/Dashboard'
import { Presentations } from './workspaces/Presentations'
import { Services } from './workspaces/Services'
import { Settings } from './workspaces/Settings'
import { Songs } from './workspaces/Songs'
import { Production } from './workspaces/Production'
import { SlideDesigner } from './workspaces/SlideDesigner'
import { MediaLibrary } from './workspaces/MediaLibrary'

const navigation = [
  { id: 'production', label: 'Production', icon: MonitorUp, shortcut: '1' },
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, shortcut: '2' },
  { id: 'songs', label: 'Songs & Lyrics', icon: ListMusic, shortcut: '3' },
  { id: 'presentations', label: 'Presentations', icon: Presentation, shortcut: '4' },
  { id: 'designer', label: 'Slide Designer', icon: PenTool, shortcut: '5' },
  { id: 'media', label: 'Media Library', icon: Images, shortcut: '6' },
  { id: 'services', label: 'Service Planner', icon: FileStack, shortcut: '7' },
  { id: 'settings', label: 'Settings', icon: SettingsIcon, shortcut: ',' }
]

export function App(): React.JSX.Element {
  const [page, setPage] = useState('production')
  const [collapsed, setCollapsed] = useState(false)
  const [settings, setSettings] = useState<AppSettings>({ theme: 'dark', autosaveInterval: 30 })
  const [health, setHealth] = useState<'checking' | 'healthy' | 'error'>('checking')
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null)
  const noticeTimer = useRef<number | null>(null)
  const report = (message: string, error = false): void => {
    setNotice({ message, error })
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3500)
  }
  const navigate = (destination: string): void => {
    setPage(destination)
    void window.worshipSync.settings.patch({ activeWorkspace: destination as AppSettings['activeWorkspace'] }).then(setSettings).catch(() => report('Workspace preference could not be saved', true))
  }

  useEffect(() => {
    void window.worshipSync.settings.getAll().then((values) => {
      setSettings(values)
      if (typeof values.sidebarCollapsed === 'boolean') setCollapsed(values.sidebarCollapsed)
    }).catch(() => report('Settings could not be loaded', true))
    const checkHealth = (): void => { void window.worshipSync.system.health().then(() => setHealth('healthy')).catch(() => setHealth('error')) }
    checkHealth()
    const timer = window.setInterval(checkHealth, 30_000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => window.worshipSync.menu.onCommand((command) => {
    if (command.startsWith('navigate.')) navigate(command.slice('navigate.'.length))
    else window.dispatchEvent(new CustomEvent('worshipsync:command', { detail: command }))
  }), [])
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme === 'light' ? 'light' : 'dark'
    document.documentElement.classList.toggle('high-contrast', Boolean(settings.highContrast))
    document.documentElement.classList.toggle('reduce-motion', Boolean(settings.reduceMotion))
  }, [settings])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!(event.metaKey || event.ctrlKey)) return
      const destination = navigation.find((item) => item.shortcut === event.key)
      if (destination) { event.preventDefault(); navigate(destination.id) }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const autosaveInterval = settings.autosaveInterval ?? 30
  return <div className={`app-shell ${collapsed ? 'nav-collapsed' : ''}`}>
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><MonitorUp /></div><div><strong>WorshipSync</strong><span>by EC7 Studios</span></div></div>
      <nav aria-label="Primary navigation">{navigation.slice(0, -1).map(({ id, label, icon: Icon, shortcut }) => <button key={id} aria-current={page === id ? 'page' : undefined} className={page === id ? 'active' : ''} onClick={() => navigate(id)} title={`${label} (${navigator.platform.includes('Mac') ? '⌘' : 'Ctrl+'}${shortcut})`}><Icon /><span>{label}</span><kbd>{shortcut}</kbd></button>)}</nav>
      <div className="sidebar-bottom"><div className={`system-card health-${health}`}><span className="pulse-dot" /><div><strong>{health === 'healthy' ? 'Local core ready' : health === 'error' ? 'Core unavailable' : 'Checking core'}</strong><small>{health === 'healthy' ? 'Offline · SQLite verified' : 'Health check pending'}</small></div></div><button aria-current={page === 'settings' ? 'page' : undefined} title="Settings" className={page === 'settings' ? 'active' : ''} onClick={() => navigate('settings')}><SettingsIcon /><span>Settings</span><kbd>,</kbd></button></div>
      <button className="collapse-button" onClick={() => { const next = !collapsed; setCollapsed(next); void window.worshipSync.settings.patch({ sidebarCollapsed: next }).then(setSettings).catch(() => report('Sidebar preference could not be saved', true)) }} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <ChevronRight /> : <ChevronLeft />}</button>
    </aside>
    <section className="app-main">
      <header className="topbar"><div className="breadcrumb"><CircleGauge /><span>{settings.organizationName || 'WorshipSync'}</span><b>/</b><strong>{navigation.find((item) => item.id === page)?.label}</strong></div><div className="status-strip"><span><Activity />{health === 'healthy' ? 'Database verified' : health === 'error' ? 'Database unavailable' : 'Checking database'}</span>{settings.operatorName && <span>{settings.operatorName}</span>}<span className="status-clock">{new Date().toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</span></div></header>
      <main className={`workspace ${page === 'production' ? 'production-host' : ''}`}>
        {page === 'production' && <Production settings={settings} onSettings={setSettings} onNavigate={navigate} report={report} />}
        {page === 'overview' && <Dashboard onNavigate={navigate} report={report} />}
        {page === 'songs' && <Songs report={report} autosaveInterval={autosaveInterval} />}
        {page === 'presentations' && <Presentations report={report} autosaveInterval={autosaveInterval} />}
        {page === 'designer' && <SlideDesigner report={report} />}
        {page === 'media' && <MediaLibrary report={report} />}
        {page === 'services' && <Services report={report} autosaveInterval={autosaveInterval} />}
        {page === 'settings' && <Settings settings={settings} onSaved={setSettings} report={report} />}
      </main>
    </section>
    {notice && <div role="status" className={`toast ${notice.error ? 'error' : ''}`}>{notice.message}</div>}
  </div>
}
