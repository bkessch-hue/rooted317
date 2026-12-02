import { useEffect, useRef, useState } from 'react'
import { Activity, AudioLines, BookOpen, Bot, BriefcaseBusiness, Cable, ChevronLeft, ChevronRight, Church, CircleGauge, Clock3, CloudCog, FileBarChart, FileStack, Gauge, Images, KeyboardMusic, LayoutDashboard, Library, ListMusic, Megaphone, MonitorCog, MonitorUp, MoreHorizontal, Music2, PanelTop, PenTool, Play, Presentation, Radio, Settings as SettingsIcon, ShieldCheck, Sparkles, TimerReset, WandSparkles, Workflow } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AppSettings } from '../../shared/domain'
import { Dashboard } from './workspaces/Dashboard'
import { Bible } from './workspaces/Bible'
import { MediaLibrary } from './workspaces/MediaLibrary'
import { ModuleWorkspace, type ModuleDefinition } from './workspaces/ModuleWorkspace'
import { Presentations } from './workspaces/Presentations'
import { Production } from './workspaces/Production'
import { Services } from './workspaces/Services'
import { ScreenManager } from './workspaces/ScreenManager'
import { OutputLayoutEditor } from './workspaces/OutputLayoutEditor'
import { Settings } from './workspaces/Settings'
import { SlideDesigner } from './workspaces/SlideDesigner'
import { Songs } from './workspaces/Songs'

type WorkspaceCategory = 'Presentation' | 'Media' | 'Music Production' | 'Live Production' | 'Administration'
interface WorkspaceRoute { id: NonNullable<AppSettings['activeWorkspace']>; label: string; category: WorkspaceCategory; icon: LucideIcon; shortcut?: string; toolbar?: boolean; module?: ModuleDefinition }
const module = (title: string, category: WorkspaceCategory, description: string, capability: string, blocker: string | undefined, actions: ModuleDefinition['actions']): ModuleDefinition => ({ title, category, description, capability, blocker, actions })

const routes: WorkspaceRoute[] = [
  { id:'production', label:'Production', category:'Presentation', icon:MonitorUp, shortcut:'1', toolbar:true },
  { id:'presentations', label:'Presentations', category:'Presentation', icon:Presentation, shortcut:'2' },
  { id:'designer', label:'Slide Designer', category:'Presentation', icon:PenTool, shortcut:'3', toolbar:true },
  { id:'bible', label:'Bible', category:'Presentation', icon:BookOpen, shortcut:'4', toolbar:true },
  { id:'songs', label:'Songs & Lyrics', category:'Presentation', icon:ListMusic, shortcut:'5', toolbar:true },
  { id:'themes', label:'Themes & Templates', category:'Presentation', icon:Sparkles, toolbar:true, module:module('Themes & Templates','Presentation','Manage editable visual systems for lyrics, scripture, sermons and announcements.','Editable layered presentation templates',undefined,[{ label:'Open Slide Designer', destination:'designer' },{ label:'Browse presentations', destination:'presentations' }]) },
  { id:'media', label:'Media Library', category:'Media', icon:Images, shortcut:'6', toolbar:true },
  { id:'motion', label:'Motion Backgrounds', category:'Media', icon:Play, module:module('Motion Backgrounds','Media','Organize looping videos and animated backgrounds for independent background playback.','Video assets and live background layers',undefined,[{ label:'Browse media', destination:'media' },{ label:'Open production', destination:'production' }]) },
  { id:'audio', label:'Audio Library', category:'Media', icon:AudioLines, toolbar:true, module:module('Audio Library','Media','Review and play locally imported audio while preserving external audio routing.','Local audio asset playback',undefined,[{ label:'Browse media', destination:'media' },{ label:'Open production', destination:'production' }]) },
  { id:'ableton', label:'Ableton Live', category:'Music Production', icon:KeyboardMusic, toolbar:true, module:module('Ableton Live','Music Production','Configure verified transport and lyric synchronization adapters.','MIDI and Max for Live connection setup','No MIDI adapter or signed Max for Live companion is installed.',[{ label:'Open MIDI & OSC', destination:'midi' },{ label:'Open Settings', destination:'settings' }]) },
  { id:'multitracks', label:'Multitracks', category:'Music Production', icon:Music2, module:module('Multitracks','Music Production','Catalog rehearsal projects and multitrack metadata without taking over Ableton audio routing.','Project catalog and routing metadata','Audio stem import and routing require an audio-engine adapter.',[{ label:'Configure Ableton', destination:'ableton' }]) },
  { id:'cues', label:'Musician Cues', category:'Music Production', icon:Megaphone, module:module('Musician Cues','Music Production','Prepare private musician prompts that remain isolated from audience and broadcast outputs.','Private cue definitions','Cue playback requires a dedicated private audio output.',[{ label:'Configure screens', destination:'screens' }]) },
  { id:'midi', label:'MIDI & OSC', category:'Music Production', icon:Cable, module:module('MIDI & OSC','Music Production','Map trusted MIDI and OSC triggers to WorshipSync production commands.','Control mapping configuration','No native MIDI backend is installed.',[{ label:'Configure Ableton', destination:'ableton' },{ label:'Open automation', destination:'automation' }]) },
  { id:'stage', label:'Stage Display', category:'Live Production', icon:PanelTop, toolbar:true },
  { id:'screens', label:'Screen Manager', category:'Live Production', icon:MonitorCog, toolbar:true },
  { id:'broadcast', label:'Broadcast', category:'Live Production', icon:Radio, toolbar:true },
  { id:'timers', label:'Timers', category:'Live Production', icon:Clock3, toolbar:true, module:module('Timers','Live Production','Create countdown and count-up cues for services and stage displays.','Timer configuration','Timer output layers are not connected to the renderer yet.',[{ label:'Open Stage Display', destination:'stage' }]) },
  { id:'macros', label:'Macros', category:'Live Production', icon:WandSparkles, toolbar:true, module:module('Macros','Live Production','Group repeatable operator actions into controlled production sequences.','Macro definitions','Execution is gated until transactional command rollback is implemented.',[{ label:'Open automation', destination:'automation' }]) },
  { id:'automation', label:'Automation', category:'Live Production', icon:Workflow, toolbar:true, module:module('Automation','Live Production','Configure event-driven production actions with explicit enablement.','Automation rule definitions','Hardware and network triggers require verified adapters.',[{ label:'Open MIDI & OSC', destination:'midi' }]) },
  { id:'services', label:'Service Planner', category:'Administration', icon:FileStack, shortcut:'7' },
  { id:'church', label:'Church Management', category:'Administration', icon:Church, module:module('Church Management','Administration','Maintain local organization and ministry production information.','Organization profile settings',undefined,[{ label:'Edit organization', destination:'settings' },{ label:'Plan a service', destination:'services' }]) },
  { id:'reports', label:'Reports', category:'Administration', icon:FileBarChart, module:module('Reports','Administration','Review locally stored usage and production health records.','Local operational reporting','Report generation is not connected to the usage repository yet.',[{ label:'Open Overview', destination:'overview' }]) },
  { id:'remote', label:'Remote Control', category:'Administration', icon:Gauge, module:module('Remote Control','Administration','Pair restricted operator devices without exposing the Electron renderer.','Secure device pairing','No authenticated remote-control server is running.',[{ label:'Open Settings', destination:'settings' }]) },
  { id:'assistant', label:'AI Assistant', category:'Administration', icon:Bot, module:module('AI Assistant','Administration','Prepare production content with explicit review before saving or presenting.','Provider configuration','No AI provider or credentials are configured.',[{ label:'Open Settings', destination:'settings' }]) },
  { id:'backup', label:'Backup & Recovery', category:'Administration', icon:CloudCog, module:module('Backup & Recovery','Administration','Protect the SQLite library and managed media together.','Recovery readiness','Atomic database plus media backup is not implemented yet.',[{ label:'Open Settings', destination:'settings' }]) },
  { id:'overview', label:'Overview', category:'Administration', icon:LayoutDashboard },
  { id:'settings', label:'Settings', category:'Administration', icon:SettingsIcon, shortcut:',' , toolbar:true }
]
const routeIds = new Set(routes.map((route) => route.id))
const categories: WorkspaceCategory[] = ['Presentation','Media','Music Production','Live Production','Administration']
const toolbarRoutes = routes.filter((route) => route.toolbar)

export function App(): React.JSX.Element {
  const [page, setPage] = useState<WorkspaceRoute['id']>('production')
  const [collapsed, setCollapsed] = useState(true)
  const [overflowOpen, setOverflowOpen] = useState(false)
  const [ready, setReady] = useState(false)
  const [settings, setSettings] = useState<AppSettings>({ theme:'dark', autosaveInterval:30 })
  const [health, setHealth] = useState<'checking'|'healthy'|'error'>('checking')
  const [notice, setNotice] = useState<{ message:string; error:boolean }|null>(null)
  const noticeTimer = useRef<number|null>(null)
  const report = (message:string,error=false):void => { setNotice({message,error}); if(noticeTimer.current!==null) window.clearTimeout(noticeTimer.current); noticeTimer.current=window.setTimeout(()=>setNotice(null),3500) }
  const navigate = (destination:string):void => { if(!routeIds.has(destination as WorkspaceRoute['id'])) { report(`Unknown workspace: ${destination}`,true); return } const next=destination as WorkspaceRoute['id']; setPage(next); setOverflowOpen(false); void window.worshipSync.settings.patch({activeWorkspace:next}).then(setSettings).catch(()=>report('Workspace preference could not be saved',true)) }

  useEffect(()=>{ void window.worshipSync.settings.getAll().then((values)=>{ setSettings(values); setCollapsed(values.sidebarCollapsed ?? true); const active=values.activeWorkspace==='dashboard'?'overview':values.activeWorkspace; setPage(active&&routeIds.has(active)?active:'production'); setReady(true) }).catch(()=>{setReady(true);report('Settings could not be loaded',true)}); const check=():void=>{void window.worshipSync.system.health().then(()=>setHealth('healthy')).catch(()=>setHealth('error'))}; check(); const timer=window.setInterval(check,30000); return()=>window.clearInterval(timer)},[])
  useEffect(()=>window.worshipSync.menu.onCommand((command)=>{if(command.startsWith('navigate.')) navigate(command.slice(9)); else window.dispatchEvent(new CustomEvent('worshipsync:command',{detail:command}))}),[])
  useEffect(()=>{document.documentElement.dataset.theme=settings.theme==='light'?'light':'dark';document.documentElement.classList.toggle('high-contrast',Boolean(settings.highContrast));document.documentElement.classList.toggle('reduce-motion',Boolean(settings.reduceMotion))},[settings])
  useEffect(()=>{document.querySelector('.workspace')?.scrollTo(0,0)},[page])
  useEffect(()=>{const key=(event:KeyboardEvent):void=>{if(!(event.metaKey||event.ctrlKey))return;const route=routes.find((item)=>item.shortcut===event.key);if(route){event.preventDefault();navigate(route.id)}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])

  const current=routes.find((route)=>route.id===page) ?? routes[0]
  const autosaveInterval=settings.autosaveInterval??30
  const toggleSidebar=():void=>{const next=!collapsed;setCollapsed(next);void window.worshipSync.settings.patch({sidebarCollapsed:next}).then(setSettings).catch(()=>report('Sidebar preference could not be saved',true))}
  return <div className={`app-shell ${collapsed?'nav-collapsed':''}`}>
    <aside className="sidebar"><div className="brand"><div className="brand-mark"><MonitorUp /></div><div><strong>WorshipSync</strong><span>EC7 Studios</span></div></div><nav aria-label="Workspace navigation">{categories.map((category)=><div className="nav-group" key={category}><h2>{category}</h2>{routes.filter((route)=>route.category===category).map(({id,label,icon:Icon,shortcut})=><button key={id} aria-current={page===id?'page':undefined} className={page===id?'active':''} onClick={()=>navigate(id)} title={`${label}${shortcut?` (${navigator.platform.includes('Mac')?'⌘':'Ctrl+'}${shortcut})`:''}`}><Icon/><span>{label}</span></button>)}</div>)}</nav><button className="collapse-button" onClick={toggleSidebar} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'}>{collapsed?<ChevronRight/>:<ChevronLeft/>}</button></aside>
    <section className="app-main">
      <header className="production-app-toolbar"><div className="toolbar-brand"><CircleGauge/><strong>{current.label}</strong></div><div className="toolbar-routes">{toolbarRoutes.map(({id,label,icon:Icon})=><button key={id} className={page===id?'active':''} aria-pressed={page===id} onClick={()=>navigate(id)} title={label}><Icon/><span>{label}</span></button>)}</div><button className="toolbar-overflow" aria-expanded={overflowOpen} onClick={()=>setOverflowOpen(!overflowOpen)} title="More workspaces"><MoreHorizontal/></button>{overflowOpen&&<div className="toolbar-overflow-menu">{routes.map(({id,label,icon:Icon})=><button key={id} className={page===id?'active':''} onClick={()=>navigate(id)}><Icon/>{label}</button>)}</div>}</header>
      <main className={`workspace ${page==='production'?'production-host':''}`}>{!ready?<div className="workspace-loading">Loading local workspace…</div>:<>
        {page==='production'&&<Production settings={settings} onSettings={setSettings} onNavigate={navigate} report={report}/>} {page==='overview'&&<Dashboard onNavigate={navigate} report={report}/>} {page==='bible'&&<Bible onNavigate={navigate} report={report}/>} {page==='screens'&&<ScreenManager report={report}/>} {(page==='stage'||page==='broadcast')&&<OutputLayoutEditor mode={page} settings={settings} onSettings={setSettings} onNavigate={navigate} report={report}/>} {page==='songs'&&<Songs report={report} autosaveInterval={autosaveInterval}/>} {page==='presentations'&&<Presentations report={report} autosaveInterval={autosaveInterval}/>} {page==='designer'&&<SlideDesigner report={report}/>} {page==='media'&&<MediaLibrary report={report}/>} {page==='services'&&<Services report={report} autosaveInterval={autosaveInterval}/>} {page==='settings'&&<Settings settings={settings} onSaved={setSettings} report={report}/>} {current.module&&<ModuleWorkspace id={page} module={current.module} settings={settings} onSettings={setSettings} onNavigate={navigate} report={report}/>}</>}</main>
      <footer className="app-statusbar"><span className={`status-dot ${health}`}/><span>{health==='healthy'?'SQLite ready':health==='error'?'Local core unavailable':'Checking local core'}</span><span className="status-spacer"/><span><ShieldCheck/>Sandboxed renderer</span>{settings.operatorName&&<span>{settings.operatorName}</span>}<span>{new Date().toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})}</span></footer>
    </section>{notice&&<div role="status" className={`toast ${notice.error?'error':''}`}>{notice.message}</div>}
  </div>
}
