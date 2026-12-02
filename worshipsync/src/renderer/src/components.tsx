import type { ReactNode } from 'react'
import { Search } from 'lucide-react'

export function WorkspaceHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }): React.JSX.Element {
  return (
    <header className="workspace-header">
      <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
      {actions && <div className="header-actions">{actions}</div>}
    </header>
  )
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }): React.JSX.Element {
  return <label className="search-field"><span className="sr-only">{placeholder}</span><Search size={15} /><input aria-label={placeholder} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>
}

export function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }): React.JSX.Element {
  return <div className="empty-state"><div className="empty-mark">WS</div><h3>{title}</h3><p>{detail}</p>{action}</div>
}

export function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }): React.JSX.Element {
  return <label className={`field ${wide ? 'field-wide' : ''}`}><span>{label}</span>{children}</label>
}
