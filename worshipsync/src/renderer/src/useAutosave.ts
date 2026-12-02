import { useEffect } from 'react'

interface AutosaveOptions<T> {
  draft: T | null
  baseline: string | null
  intervalSeconds: number
  validate: (draft: T) => boolean
  persist: (draft: T) => Promise<T>
  onSaved: (saved: T) => void
  onError: (error: unknown) => void
}

export function useAutosave<T>({ draft, baseline, intervalSeconds, validate, persist, onSaved, onError }: AutosaveOptions<T>): void {
  useEffect(() => {
    if (!draft || baseline === null || JSON.stringify(draft) === baseline || !validate(draft)) return
    const timer = window.setTimeout(() => {
      void persist(draft).then(onSaved).catch(onError)
    }, intervalSeconds * 1000)
    return () => window.clearTimeout(timer)
  }, [draft, baseline, intervalSeconds])
}
