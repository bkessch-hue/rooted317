# Test Plan

No test is marked passed until its command or manual procedure has actually completed.

## Automated unit tests

- Validate presentation reducer independence between preview and live snapshots.
- Validate next/previous, clear text, clear media, clear all, freeze, and blackout transitions.
- Validate domain input schemas reject malformed IPC payloads.
- Validate service-item ordering and duration calculations.

## Automated integration tests

- Start a temporary SQLite database, apply every migration, and run `PRAGMA integrity_check`.
- Create/update/delete songs and restore arrangements.
- Create a presentation and slides; reload and compare ordering.
- Save/reload settings and service plans.
- Reopen a database and verify persisted records.
- Create a backup, restore it into a temporary database, and verify integrity.

## Electron end-to-end tests

- Launch the packaged development application.
- Open every visible navigation item.
- Exercise create, edit, save, and delete actions.
- Verify preview changes do not alter the live program until Go Live.
- Open an output window and verify live, clear, freeze, and blackout commands.
- Restart the app and verify records remain.
- Verify denied external navigation and absence of renderer Node APIs.

## Simulated integration tests

- MIDI messages through a virtual port.
- OSC packets over loopback.
- Ableton/Max protocol through explicitly labeled simulation mode.
- OBS WebSocket through a local test server.
- Remote pairing and permission checks with loopback clients.
- AI provider error, timeout, approval, and privacy behavior using a deterministic mock server.

Simulation proves protocol behavior only; it is not a hardware acceptance pass.

## Real hardware/manual verification

- macOS and Windows display enumeration, disconnect, reconnect, and reassignment.
- MIDI input/output with supported hardware.
- Ableton Live Lite, Standard, and Suite capability profiles with supported Max for Live configurations.
- Independent audience, stage, and broadcast outputs at HD, Full HD, 4K, and a custom LED resolution.
- Audio device isolation for media, Ableton, audience, and private cues.
- OBS browser source and supported SDK output adapters.
- Network loss, remote loss, Ableton loss, missing media, and crash recovery during an active service.
- Accessibility keyboard navigation, screen-reader labels, contrast, and reduced motion.

## Release gate

A release requires passing typecheck, unit, integration, E2E, database migration, offline, recovery, and supported-platform packaging suites. Hardware-dependent features remain explicitly unverified until tested on each supported configuration.
