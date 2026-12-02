# WorshipSync by EC7 Studios

WorshipSync is a cross-platform Electron application for church presentation and worship production. This directory is intentionally isolated from the existing ROOTED317 website in the repository root.

## Current milestone

Milestone 1 implements the secure desktop shell, SQLite persistence, songs, service planning, settings, and an independent preview/live presentation workflow. See `docs/IMPLEMENTATION_STATUS.md` for the exact completion and verification state. Modules not listed in the application navigation are not yet represented as complete.

## Development

Requirements: Node.js 22.12 through 24.x and npm 10 or newer.

```bash
npm install
npm run dev
```

## Verification

```bash
npm run typecheck
npm test
npm run build
```

Unsigned local packages can be produced with `npm run package:mac` or `npm run package:win`. Public distribution requires Apple Developer ID/notarization credentials and a Windows code-signing certificate; neither is stored in this repository.

## Security model

- Renderer Node integration is disabled.
- Context isolation and sandboxing are enabled.
- The preload bridge exposes a small allowlisted API.
- IPC input is validated in the main process.
- The renderer cannot access arbitrary files or SQLite directly.
- External integrations must complete a real handshake before showing a connected state.
