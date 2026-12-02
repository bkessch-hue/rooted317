export interface Migration {
  version: number
  name: string
  sql: string
}

export const migrations: Migration[] = [{
  version: 1,
  name: 'initial_domain_schema',
  sql: `
    CREATE TABLE roles (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, permissions_json TEXT NOT NULL DEFAULT '[]');
    CREATE TABLE users (id TEXT PRIMARY KEY, display_name TEXT NOT NULL, email TEXT, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE user_roles (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE, PRIMARY KEY(user_id, role_id));
    CREATE TABLE church_profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, details_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE ministry_teams (id TEXT PRIMARY KEY, church_id TEXT REFERENCES church_profiles(id), name TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE team_members (team_id TEXT NOT NULL REFERENCES ministry_teams(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id), role_label TEXT NOT NULL DEFAULT '', PRIMARY KEY(team_id, user_id));

    CREATE TABLE bible_translations (id TEXT PRIMARY KEY, abbreviation TEXT NOT NULL, name TEXT NOT NULL, language TEXT NOT NULL, edition TEXT NOT NULL DEFAULT '', canon TEXT NOT NULL DEFAULT 'protestant', license_type TEXT NOT NULL, license_text TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', attribution TEXT NOT NULL DEFAULT '', install_status TEXT NOT NULL DEFAULT 'not_installed', installed_at TEXT);
    CREATE TABLE bible_books (id TEXT PRIMARY KEY, translation_id TEXT NOT NULL REFERENCES bible_translations(id) ON DELETE CASCADE, canon_order INTEGER NOT NULL, name TEXT NOT NULL, abbreviation TEXT NOT NULL, chapter_count INTEGER NOT NULL);
    CREATE TABLE bible_verses (id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES bible_books(id) ON DELETE CASCADE, chapter INTEGER NOT NULL, verse INTEGER NOT NULL, text TEXT NOT NULL, UNIQUE(book_id, chapter, verse));
    CREATE INDEX bible_verses_reference_idx ON bible_verses(book_id, chapter, verse);
    CREATE TABLE scripture_collections (id TEXT PRIMARY KEY, name TEXT NOT NULL, references_json TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE scripture_history (id TEXT PRIMARY KEY, translation_id TEXT REFERENCES bible_translations(id), reference TEXT NOT NULL, used_at TEXT NOT NULL, context TEXT NOT NULL DEFAULT '');

    CREATE TABLE songs (id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL DEFAULT '', copyright TEXT NOT NULL DEFAULT '', ccli_number TEXT NOT NULL DEFAULT '', song_key TEXT NOT NULL DEFAULT '', bpm INTEGER, time_signature TEXT NOT NULL DEFAULT '4/4', language TEXT NOT NULL DEFAULT 'en', favorite INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX songs_title_idx ON songs(title COLLATE NOCASE);
    CREATE TABLE song_sections (id TEXT PRIMARY KEY, song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE, section_type TEXT NOT NULL, label TEXT NOT NULL, lyrics TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL);
    CREATE INDEX song_sections_order_idx ON song_sections(song_id, position);
    CREATE TABLE song_arrangements (song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE, section_id TEXT NOT NULL REFERENCES song_sections(id) ON DELETE CASCADE, position INTEGER NOT NULL, PRIMARY KEY(song_id, position));
    CREATE TABLE chord_charts (id TEXT PRIMARY KEY, song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE, song_key TEXT NOT NULL, chordpro TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE song_usage (id TEXT PRIMARY KEY, song_id TEXT NOT NULL REFERENCES songs(id), service_plan_id TEXT, used_at TEXT NOT NULL);

    CREATE TABLE presentations (id TEXT PRIMARY KEY, name TEXT NOT NULL, aspect_ratio TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE slides (id TEXT PRIMARY KEY, presentation_id TEXT NOT NULL REFERENCES presentations(id) ON DELETE CASCADE, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', background TEXT NOT NULL, foreground TEXT NOT NULL, position INTEGER NOT NULL);
    CREATE INDEX slides_order_idx ON slides(presentation_id, position);
    CREATE TABLE presentation_layers (id TEXT PRIMARY KEY, slide_id TEXT NOT NULL REFERENCES slides(id) ON DELETE CASCADE, layer_type TEXT NOT NULL, properties_json TEXT NOT NULL, position INTEGER NOT NULL);
    CREATE TABLE media_assets (id TEXT PRIMARY KEY, name TEXT NOT NULL, media_type TEXT NOT NULL, file_path TEXT NOT NULL, checksum TEXT, metadata_json TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'available', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE audio_assets (id TEXT PRIMARY KEY, media_asset_id TEXT REFERENCES media_assets(id), routing_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE multitrack_projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, song_key TEXT NOT NULL DEFAULT '', bpm INTEGER, ableton_path TEXT, metadata_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE multitrack_stems (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES multitrack_projects(id) ON DELETE CASCADE, name TEXT NOT NULL, file_path TEXT NOT NULL, stem_group TEXT NOT NULL DEFAULT '', private_route INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL);
    CREATE TABLE themes (id TEXT PRIMARY KEY, name TEXT NOT NULL, definition_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, template_type TEXT NOT NULL, definition_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);

    CREATE TABLE service_plans (id TEXT PRIMARY KEY, name TEXT NOT NULL, scheduled_at TEXT, rehearsal_notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE service_items (id TEXT PRIMARY KEY, service_plan_id TEXT NOT NULL REFERENCES service_plans(id) ON DELETE CASCADE, item_type TEXT NOT NULL, title TEXT NOT NULL, reference_id TEXT, duration_seconds INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL);
    CREATE INDEX service_items_order_idx ON service_items(service_plan_id, position);
    CREATE TABLE ableton_mappings (id TEXT PRIMARY KEY, owner_type TEXT NOT NULL, owner_id TEXT NOT NULL, mapping_json TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE midi_mappings (id TEXT PRIMARY KEY, name TEXT NOT NULL, trigger_json TEXT NOT NULL, action_json TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
    CREATE TABLE osc_configurations (id TEXT PRIMARY KEY, name TEXT NOT NULL, host TEXT NOT NULL, port INTEGER NOT NULL, mappings_json TEXT NOT NULL DEFAULT '[]', enabled INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
    CREATE TABLE musician_cues (id TEXT PRIMARY KEY, name TEXT NOT NULL, language TEXT NOT NULL DEFAULT 'en', audio_asset_id TEXT REFERENCES audio_assets(id), cue_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE screen_configurations (id TEXT PRIMARY KEY, name TEXT NOT NULL, output_type TEXT NOT NULL, display_id TEXT, configuration_json TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
    CREATE TABLE stage_layouts (id TEXT PRIMARY KEY, name TEXT NOT NULL, audience TEXT NOT NULL, definition_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE broadcast_layouts (id TEXT PRIMARY KEY, name TEXT NOT NULL, definition_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE timers (id TEXT PRIMARY KEY, name TEXT NOT NULL, timer_type TEXT NOT NULL, configuration_json TEXT NOT NULL, state_json TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE automation_rules (id TEXT PRIMARY KEY, name TEXT NOT NULL, trigger_json TEXT NOT NULL, actions_json TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
    CREATE TABLE remote_devices (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, permissions_json TEXT NOT NULL DEFAULT '[]', credential_hash TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'revoked', paired_at TEXT, last_seen_at TEXT);

    CREATE TABLE settings (setting_key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE usage_reports (id TEXT PRIMARY KEY, report_type TEXT NOT NULL, period_start TEXT NOT NULL, period_end TEXT NOT NULL, data_json TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE licensing_metadata (id TEXT PRIMARY KEY, provider TEXT NOT NULL, license_type TEXT NOT NULL, metadata_json TEXT NOT NULL, expires_at TEXT, updated_at TEXT NOT NULL);
    CREATE TABLE app_state (state_key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE system_event_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, occurred_at TEXT NOT NULL, severity TEXT NOT NULL, source TEXT NOT NULL, event_type TEXT NOT NULL, details_json TEXT NOT NULL DEFAULT '{}');
    CREATE INDEX system_event_logs_time_idx ON system_event_logs(occurred_at DESC);
  `
}, {
  version: 2,
  name: 'operational_indexes',
  sql: `
    CREATE INDEX IF NOT EXISTS service_plans_scheduled_idx ON service_plans(scheduled_at);
    CREATE INDEX IF NOT EXISTS service_items_reference_idx ON service_items(item_type, reference_id);
  `
}, {
  version: 3,
  name: 'slide_timing_and_transitions',
  sql: `
    ALTER TABLE slides ADD COLUMN transition_type TEXT NOT NULL DEFAULT 'cut';
    ALTER TABLE slides ADD COLUMN transition_duration_ms INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE slides ADD COLUMN duration_seconds REAL NOT NULL DEFAULT 0;
    ALTER TABLE slides ADD COLUMN auto_advance INTEGER NOT NULL DEFAULT 0;
    CREATE INDEX IF NOT EXISTS presentation_layers_slide_idx ON presentation_layers(slide_id, position);
    CREATE INDEX IF NOT EXISTS media_assets_type_idx ON media_assets(media_type, updated_at DESC);
  `
}]
