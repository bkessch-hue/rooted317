import { useEffect, useState } from 'react'
import { emptyLiveSnapshot, type LiveSnapshot } from '../../shared/output'

export function OutputView(): React.JSX.Element {
  const [state, setState] = useState<LiveSnapshot>(emptyLiveSnapshot())

  useEffect(() => {
    let latestRevision = -1
    const apply = (next: LiveSnapshot): void => {
      if (next.revision >= latestRevision) { latestRevision = next.revision; setState(next) }
    }
    const unsubscribe = window.worshipSyncOutput.onChanged(apply)
    void window.worshipSyncOutput.getState().then(apply).catch(() => setState(emptyLiveSnapshot()))
    return unsubscribe
  }, [])

  if (state.blackout || !state.slide) return <main className="output-screen output-black" aria-label="Black output" />

  return (
    <main className="output-screen" style={{ background: state.clearBackground || state.clearMedia ? '#000000' : state.slide.background, color: state.slide.foreground }}>
      {!state.clearText && (
        <div className="output-content">
          <h1>{state.slide.body}</h1>
        </div>
      )}
    </main>
  )
}
