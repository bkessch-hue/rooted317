import { useEffect, useState } from 'react'
import { emptyLiveSnapshot, type LiveSnapshot } from '../../shared/output'
import { SlideRenderer } from './SlideRenderer'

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

  return <main className="output-screen"><SlideRenderer className="output-renderer" slide={state.slide} clearText={state.clearText} clearBackground={state.clearBackground} clearMedia={state.clearMedia} blackout={state.blackout} revision={state.revision} /></main>
}
