
-- ============================================================
-- THE NIGHTJAR ARCHIVE
-- Migration 0005: Worldbuilding, Events & Timelines
-- ============================================================

-- ------------------------------------------------------------
-- 1. WORLDBUILDING CATEGORIES
-- Global defaults plus universe-specific custom categories.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS worldbuilding_categories (
  id TEXT PRIMARY KEY,
  scope_type TEXT NOT NULL DEFAULT 'global'
    CHECK (scope_type IN ('global', 'universe')),
  universe_id TEXT REFERENCES universes(record_id)
    ON DELETE CASCADE,
  category_key TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_system INTEGER NOT NULL DEFAULT 0
    CHECK (is_system IN (0, 1)),
  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (
    (scope_type = 'global' AND universe_id IS NULL)
    OR
    (scope_type = 'universe' AND universe_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_worldbuilding_categories_global
ON worldbuilding_categories(category_key)
WHERE scope_type = 'global';

CREATE UNIQUE INDEX IF NOT EXISTS idx_worldbuilding_categories_universe
ON worldbuilding_categories(universe_id, category_key)
WHERE scope_type = 'universe';

CREATE INDEX IF NOT EXISTS idx_worldbuilding_categories_universe_order
ON worldbuilding_categories(universe_id, sort_order);

-- Default categories available throughout the archive.

INSERT OR IGNORE INTO worldbuilding_categories
(id, scope_type, category_key, label, sort_order, is_system)
VALUES
('wbc_location', 'global', 'location', 'Locations', 1, 1),
('wbc_faction', 'global', 'faction', 'Factions', 2, 1),
('wbc_organisation', 'global', 'organisation', 'Organisations', 3, 1),
('wbc_culture', 'global', 'culture', 'Cultures', 4, 1),
('wbc_species', 'global', 'species', 'Species', 5, 1),
('wbc_object', 'global', 'object', 'Objects & Artefacts', 6, 1),
('wbc_belief', 'global', 'belief', 'Beliefs & Religions', 7, 1),
('wbc_other', 'global', 'other', 'Other', 8, 1);

-- ------------------------------------------------------------
-- 2. WORLDBUILDING ENTRIES
-- Each entry is also a central archive record.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS worldbuilding_entries (
  record_id TEXT PRIMARY KEY
    REFERENCES archive_records(id) ON DELETE CASCADE,

  universe_id TEXT NOT NULL
    REFERENCES universes(record_id) ON DELETE CASCADE,

  category_id TEXT NOT NULL
    REFERENCES worldbuilding_categories(id),

  parent_record_id TEXT
    REFERENCES worldbuilding_entries(record_id)
    ON DELETE SET NULL,

  description TEXT,
  notes TEXT,

  entry_data_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(entry_data_json)),

  sort_order INTEGER NOT NULL DEFAULT 0,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_worldbuilding_entries_universe
ON worldbuilding_entries(universe_id);

CREATE INDEX IF NOT EXISTS idx_worldbuilding_entries_category
ON worldbuilding_entries(category_id);

CREATE INDEX IF NOT EXISTS idx_worldbuilding_entries_parent
ON worldbuilding_entries(parent_record_id);

CREATE TRIGGER IF NOT EXISTS validate_worldbuilding_entry_insert
BEFORE INSERT ON worldbuilding_entries
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1
      FROM worldbuilding_categories c
      WHERE c.id = NEW.category_id
      AND (
        c.scope_type = 'global'
        OR c.universe_id = NEW.universe_id
      )
    )
    THEN RAISE(ABORT, 'Worldbuilding category does not belong to this universe')
  END;

  SELECT CASE
    WHEN NEW.parent_record_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM worldbuilding_entries p
      WHERE p.record_id = NEW.parent_record_id
      AND p.universe_id = NEW.universe_id
    )
    THEN RAISE(ABORT, 'Parent entry must belong to the same universe')
  END;
END;

CREATE TRIGGER IF NOT EXISTS validate_worldbuilding_entry_update
BEFORE UPDATE ON worldbuilding_entries
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1
      FROM worldbuilding_categories c
      WHERE c.id = NEW.category_id
      AND (
        c.scope_type = 'global'
        OR c.universe_id = NEW.universe_id
      )
    )
    THEN RAISE(ABORT, 'Worldbuilding category does not belong to this universe')
  END;

  SELECT CASE
    WHEN NEW.parent_record_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM worldbuilding_entries p
      WHERE p.record_id = NEW.parent_record_id
      AND p.universe_id = NEW.universe_id
      AND p.record_id != NEW.record_id
    )
    THEN RAISE(ABORT, 'Parent entry must belong to the same universe')
  END;
END;

-- ------------------------------------------------------------
-- 3. WORLDBUILDING ALIASES
-- Alternate names, historical names and nicknames.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS worldbuilding_entry_aliases (
  id TEXT PRIMARY KEY,
  entry_record_id TEXT NOT NULL
    REFERENCES worldbuilding_entries(record_id)
    ON DELETE CASCADE,

  alias TEXT NOT NULL,
  alias_type TEXT NOT NULL DEFAULT 'alternate'
    CHECK (alias_type IN (
      'alternate',
      'historical',
      'nickname',
      'translation',
      'other'
    )),

  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_worldbuilding_aliases_entry
ON worldbuilding_entry_aliases(entry_record_id);

CREATE INDEX IF NOT EXISTS idx_worldbuilding_aliases_name
ON worldbuilding_entry_aliases(alias);

-- ------------------------------------------------------------
-- 4. WORLD EVENTS
-- Events have their own chronology and can appear on
-- multiple timelines.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS world_events (
  record_id TEXT PRIMARY KEY
    REFERENCES archive_records(id) ON DELETE CASCADE,

  universe_id TEXT NOT NULL
    REFERENCES universes(record_id) ON DELETE CASCADE,

  event_type TEXT NOT NULL DEFAULT 'other',

  description TEXT,
  notes TEXT,

  date_start TEXT,
  date_end TEXT,
  date_display TEXT,

  date_precision TEXT NOT NULL DEFAULT 'unknown'
    CHECK (date_precision IN (
      'exact',
      'day',
      'month',
      'year',
      'approximate',
      'range',
      'unknown',
      'custom'
    )),

  calendar_system TEXT,

  chronology_status TEXT NOT NULL DEFAULT 'accepted'
    CHECK (chronology_status IN (
      'accepted',
      'uncertain',
      'disputed',
      'reconstructed'
    )),

  chronology_notes TEXT,

  chronology_order REAL,

  event_data_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(event_data_json)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_world_events_universe
ON world_events(universe_id);

CREATE INDEX IF NOT EXISTS idx_world_events_dates
ON world_events(date_start, date_end);

CREATE INDEX IF NOT EXISTS idx_world_events_chronology
ON world_events(chronology_order);

CREATE INDEX IF NOT EXISTS idx_world_events_status
ON world_events(chronology_status);

-- ------------------------------------------------------------
-- 5. EVENT CONNECTIONS
-- Connect events to characters, locations, factions,
-- stories and other archive records.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS world_event_links (
  id TEXT PRIMARY KEY,

  event_record_id TEXT NOT NULL
    REFERENCES world_events(record_id) ON DELETE CASCADE,

  related_record_id TEXT NOT NULL
    REFERENCES archive_records(id) ON DELETE CASCADE,

  relationship_type TEXT NOT NULL DEFAULT 'related',

  custom_label TEXT,
  notes TEXT,

  sort_order INTEGER NOT NULL DEFAULT 0,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE (
    event_record_id,
    related_record_id,
    relationship_type
  )
);

CREATE INDEX IF NOT EXISTS idx_world_event_links_event
ON world_event_links(event_record_id);

CREATE INDEX IF NOT EXISTS idx_world_event_links_related
ON world_event_links(related_record_id);

-- ------------------------------------------------------------
-- 6. TIMELINES
-- Each timeline is an archive record and can represent
-- a universe, character, faction, location, story or
-- another custom subject.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS world_timelines (
  record_id TEXT PRIMARY KEY
    REFERENCES archive_records(id) ON DELETE CASCADE,

  universe_id TEXT NOT NULL
    REFERENCES universes(record_id) ON DELETE CASCADE,

  timeline_type TEXT NOT NULL DEFAULT 'custom'
    CHECK (timeline_type IN (
      'universe',
      'character',
      'faction',
      'location',
      'story',
      'custom'
    )),

  subject_record_id TEXT
    REFERENCES archive_records(id) ON DELETE SET NULL,

  description TEXT,

  ordering_mode TEXT NOT NULL DEFAULT 'chronological'
    CHECK (ordering_mode IN (
      'chronological',
      'reverse_chronological',
      'manual',
      'custom'
    )),

  display_mode TEXT NOT NULL DEFAULT 'both'
    CHECK (display_mode IN (
      'list',
      'visual',
      'both'
    )),

  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN (
      'private',
      'unlisted',
      'public'
    )),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_world_timelines_universe
ON world_timelines(universe_id);

CREATE INDEX IF NOT EXISTS idx_world_timelines_subject
ON world_timelines(subject_record_id);

-- ------------------------------------------------------------
-- 7. TIMELINE ENTRIES
-- The same event can appear on multiple timelines.
-- Each appearance can have its own label, notes and order.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS timeline_entries (
  id TEXT PRIMARY KEY,

  timeline_record_id TEXT NOT NULL
    REFERENCES world_timelines(record_id) ON DELETE CASCADE,

  event_record_id TEXT NOT NULL
    REFERENCES world_events(record_id) ON DELETE CASCADE,

  sort_order INTEGER NOT NULL DEFAULT 0,

  display_title TEXT,
  display_notes TEXT,

  chronology_override REAL,

  display_settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(display_settings_json)),

  visibility TEXT NOT NULL DEFAULT 'public'
    CHECK (visibility IN (
      'private',
      'unlisted',
      'public'
    )),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE (timeline_record_id, event_record_id)
);

CREATE INDEX IF NOT EXISTS idx_timeline_entries_timeline
ON timeline_entries(timeline_record_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_timeline_entries_event
ON timeline_entries(event_record_id);

CREATE TRIGGER IF NOT EXISTS validate_timeline_entry_insert
BEFORE INSERT ON timeline_entries
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1
      FROM world_timelines t
      JOIN world_events e
        ON e.record_id = NEW.event_record_id
      WHERE t.record_id = NEW.timeline_record_id
      AND t.universe_id = e.universe_id
    )
    THEN RAISE(ABORT, 'Timeline and event must belong to the same universe')
  END;
END;

CREATE TRIGGER IF NOT EXISTS validate_timeline_entry_update
BEFORE UPDATE ON timeline_entries
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1
      FROM world_timelines t
      JOIN world_events e
        ON e.record_id = NEW.event_record_id
      WHERE t.record_id = NEW.timeline_record_id
      AND t.universe_id = e.universe_id
    )
    THEN RAISE(ABORT, 'Timeline and event must belong to the same universe')
  END;
END;

-- ------------------------------------------------------------
-- END OF MIGRATION 0005
-- ------------------------------------------------------------
