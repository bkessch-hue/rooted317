import { useEffect, useState } from 'react'
import { CalendarClock, FileStack, ListMusic, Presentation } from 'lucide-react'
import type { DashboardStats } from '../../../shared/domain'
import { WorkspaceHeader } from '../components'

export function Dashboard({ onNavigate, report }: { onNavigate: (page: string) => void; report: (message: string, error?: boolean) => void }): React.JSX.Element {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  useEffect(() => { void window.worshipSync.dashboard.stats().then(setStats).catch(() => report('Dashboard data could not be loaded', true)) }, [])
  const cards = [
    { label: 'Songs', value: stats?.songs, icon: ListMusic, page: 'songs' },
    { label: 'Presentations', value: stats?.presentations, icon: Presentation, page: 'presentations' },
    { label: 'Service plans', value: stats?.servicePlans, icon: FileStack, page: 'services' }
  ]
  return <>
    <WorkspaceHeader eyebrow="System overview" title="Production overview" description="Review your local library and upcoming services, then enter the Production workspace to run the show." actions={<button className="button primary" onClick={() => onNavigate('production')}>Open Production</button>} />
    <section className="stat-grid">{cards.map(({ label, value, icon: Icon, page }) => <button className="stat-card" key={label} onClick={() => onNavigate(page)}><Icon /><span>{label}</span><strong>{value ?? '—'}</strong><small>Open workspace</small></button>)}</section>
    <section className="dashboard-grid">
      <article className="panel feature-panel"><span className="eyebrow">Live workflow</span><h2>Preview first. Take live with confidence.</h2><p>Editing remains isolated from the live program until the operator explicitly takes a slide live.</p><button className="button primary" onClick={() => onNavigate('presentations')}>Open presentations</button></article>
      <article className="panel"><div className="panel-title"><div><span className="eyebrow">Schedule</span><h2>Upcoming services</h2></div><CalendarClock /></div>{stats?.upcomingServices.length ? <div className="upcoming-list">{stats.upcomingServices.map((plan) => <button key={plan.id} onClick={() => onNavigate('services')}><strong>{plan.name}</strong><span>{plan.scheduledAt ? new Date(plan.scheduledAt).toLocaleString() : 'Unscheduled'}</span></button>)}</div> : <p className="muted">No upcoming services scheduled.</p>}</article>
    </section>
  </>
}
