import { useEffect, useState } from 'react'
import { ExternalLink, Monitor, RefreshCw } from 'lucide-react'
import type { ConnectedDisplay } from '../../../shared/domain'
import { WorkspaceHeader } from '../components'

export function ScreenManager({report}:{report:(message:string,error?:boolean)=>void}):React.JSX.Element{
  const [displays,setDisplays]=useState<ConnectedDisplay[]>([]);const [loading,setLoading]=useState(true)
  const load=async():Promise<void>=>{setLoading(true);try{setDisplays(await window.worshipSync.screens.list())}catch(error){report(error instanceof Error?error.message:'Displays could not be enumerated',true)}finally{setLoading(false)}}
  useEffect(()=>{void load()},[])
  const open=async(display:ConnectedDisplay):Promise<void>=>{try{await window.worshipSync.output.openWindow(display.id);report(`Audience output opened on ${display.label}`)}catch(error){report(error instanceof Error?error.message:'Output window could not be opened',true)}}
  return <><WorkspaceHeader eyebrow="Live Production" title="Screen Manager" description="Detected Electron displays are listed from the operating system, not simulated." actions={<button className="button" onClick={load}><RefreshCw/>Refresh displays</button>}/><div className="screen-manager-grid">{displays.map((display)=><article className="panel screen-card" key={display.id}><div className="screen-diagram"><Monitor/><span>{display.width} × {display.height}</span></div><div><span className="eyebrow">{display.primary?'Primary display':'Connected display'}</span><h2>{display.label}</h2><p>Display ID {display.id} · Position {display.x}, {display.y}</p></div><button className="button" onClick={()=>open(display)}><ExternalLink/>Open audience test</button></article>)}{!loading&&!displays.length&&<div className="panel">No operating-system displays were reported.</div>}</div><section className="panel output-boundary"><strong>Output engine boundary</strong><p>Audience test windows are functional. Independent stage, pastor, broadcast, lobby, output-look filtering, disconnect recovery, and persisted physical assignments require the multi-output state engine and are not reported as connected in this build.</p></section></>
}
