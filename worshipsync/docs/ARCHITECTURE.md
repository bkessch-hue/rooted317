# WorshipSync Architecture

## Design goals

WorshipSync must keep presentation output operational when optional network, AI, remote, or Ableton services fail. The architecture therefore treats local presentation and storage as the core, with all external systems behind capability adapters.

## Runtime processes

| Boundary | Responsibility | Allowed access |
| --- | --- | --- |
| Electron main | Window lifecycle, SQLite, backups, output windows, hardware and network adapters | Node.js and approved OS APIs |
| Preload | Typed, allowlisted IPC facade | `contextBridge` and `ipcRenderer` only |
| Operator renderer | React workspaces and local interaction state | Preload API only |
| Output renderer | GPU-friendly live composition | Read-only output events through preload |
| Optional local services | WebSocket remote, OSC, MIDI, Ableton/Max bridge | Main-process service interfaces |

Electron windows use `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`. Navigation and new-window creation are denied unless explicitly allowlisted.

## Service interfaces

- `DatabaseService`: migrations, integrity checks, transactions, WAL checkpointing.
- `SettingsRepository`: persistent namespaced preferences.
- `SongRepository`: songs, sections, arrangements, metadata, usage.
- `PresentationRepository`: presentations and ordered slides.
- `ServicePlanRepository`: plans and ordered typed service items.
- `OutputService`: immutable live snapshots, output-window lifecycle, emergency controls.
- `EventLogService`: append-only operational and integration events.
- Future adapters: Bible import/search, media indexer, MIDI, OSC, Ableton, OBS, AI, remote WebSocket.

Every repository returns serializable domain objects. IPC handlers validate input, invoke one service, and return a discriminated result. Renderer components do not construct SQL.

## State and event flow

1. Persistent domain state lives in SQLite.
2. Workspace drafts live in the renderer until explicitly saved or autosaved.
3. Presentation preview points at a persisted presentation plus a selected slide.
4. `Go Live` creates an immutable live snapshot. Later editing never mutates that snapshot.
5. Main broadcasts `output:changed` to output renderers and records the state for crash recovery.
6. Shared operational events use an allowlisted main-process event bus; integrations cannot call renderer internals.

## Module dependency map

```text
Desktop shell
  -> IPC validation -> repositories -> SQLite/migrations/backups
  -> output service -> audience/stage/broadcast renderers
  -> adapter registry -> MIDI/OSC/Ableton/OBS/AI/remote

Songs ---------> Presentations -------> Preview/Live Output
Bible ---------> Presentations -------> Output-specific layouts
Media ---------> Presentations
Themes --------> Presentations

Songs/Bible/Presentations/Media/Announcements
  ----------------> Service Planner ----------------> Automation
                                                    -> Ableton mapping
                                                    -> Stage display

Church Management -> assignments -> Service Planner/Reports
Settings ----------> every service and adapter
Event logs --------> Diagnostics/Reports/Recovery
```

Core modules never depend on optional integration adapters. Adapters publish normalized events and declare capabilities after a verified handshake.

## Failure boundaries

- SQLite writes are transactional and use foreign keys plus WAL mode.
- A corrupt optional integration message is rejected and logged, not rendered.
- Loss of Ableton, remote control, or internet does not alter live output.
- Output windows consume the last immutable snapshot after operator-window failure.
- Private musician cue routes require explicit output assignment and never default to audience audio.

## Packaging

Development uses Electron, React, TypeScript, Vite/electron-vite, Tailwind CSS, SQLite, Vitest, and Playwright. Production packaging will use electron-builder with separate macOS and Windows targets. Signing and notarization are release dependencies, not simulated features.
