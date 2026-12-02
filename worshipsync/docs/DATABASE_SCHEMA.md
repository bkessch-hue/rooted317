# Database Schema

SQLite is the local source of truth. Migrations are append-only and run inside a transaction. Foreign keys, WAL journaling, and an integrity check are enabled at startup.

## Identity and organization

- `users`, `roles`, `user_roles`
- `church_profiles`, `ministry_teams`, `team_members`

## Scripture and songs

- `bible_translations`: language, edition, canon, license, source, attribution, install status
- `bible_books`, `bible_verses`, `scripture_collections`, `scripture_history`
- `songs`, `song_sections`, `song_arrangements`, `chord_charts`, `song_usage`

Bible text is never bundled without verified permission. Translation records distinguish public-domain, licensed, API-backed, and user-imported sources.

## Presentation and assets

- `presentations`, `slides`, `presentation_layers`
- `media_assets`, `audio_assets`, `multitrack_projects`, `multitrack_stems`
- `themes`, `templates`

Slides and layers use structured JSON only for evolving visual properties; identity, order, timestamps, and relationships remain indexed columns.

## Planning and production

- `service_plans`, `service_items`
- `ableton_mappings`, `midi_mappings`, `osc_configurations`
- `musician_cues`, `screen_configurations`, `stage_layouts`, `broadcast_layouts`
- `timers`, `automation_rules`, `remote_devices`

## Operations

- `settings`: namespaced JSON preferences
- `usage_reports`, `licensing_metadata`
- `app_state`: crash-recoverable preview/live and active-service state
- `system_event_logs`: severity, source, event type, serializable details
- `schema_migrations`: applied migration versions and timestamps

## Integrity policy

- Ordered children use `(parent_id, position)` indexes.
- Deletes cascade only for owned children such as slides and song sections.
- Shared assets use restrictive references and soft status fields.
- Timestamps are UTC ISO-8601 strings.
- Write workflows that alter multiple rows use one transaction.
- Backups use SQLite's online backup API after a WAL checkpoint.

The executable schema is in `src/main/database/migrations.ts`; this document describes its stable domain ownership.
