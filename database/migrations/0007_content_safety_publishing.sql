
-- ============================================================
-- THE NIGHTJAR ARCHIVE
-- Migration 0007: Content Safety & Publishing
-- ============================================================

-- ------------------------------------------------------------
-- 1. CONTENT WARNING DEFINITIONS
-- Global defaults and custom universe-specific warnings.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS content_warning_definitions (
  id TEXT PRIMARY KEY,

  scope_type TEXT NOT NULL DEFAULT 'global'
    CHECK (scope_type IN ('global', 'universe')),

  universe_id TEXT
    REFERENCES universes(record_id) ON DELETE CASCADE,

  warning_key TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT,

  category TEXT NOT NULL DEFAULT 'custom',

  is_system INTEGER NOT NULL DEFAULT 0
    CHECK (is_system IN (0, 1)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  sort_order INTEGER NOT NULL DEFAULT 0,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CHECK (
    (scope_type = 'global' AND universe_id IS NULL)
    OR
    (scope_type = 'universe' AND universe_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_content_warnings_global
ON content_warning_definitions(warning_key)
WHERE scope_type = 'global';

CREATE UNIQUE INDEX IF NOT EXISTS idx_content_warnings_universe
ON content_warning_definitions(universe_id, warning_key)
WHERE scope_type = 'universe';

CREATE INDEX IF NOT EXISTS idx_content_warnings_category
ON content_warning_definitions(category);

-- Default warning definitions.

INSERT OR IGNORE INTO content_warning_definitions
(id, scope_type, warning_key, label, category, is_system, sort_order)
VALUES
('cw_violence', 'global', 'violence', 'Violence', 'violence', 1, 1),
('cw_graphic_violence', 'global', 'graphic_violence', 'Graphic Violence', 'violence', 1, 2),
('cw_death', 'global', 'death', 'Death', 'death', 1, 3),
('cw_grief', 'global', 'grief', 'Grief & Bereavement', 'emotional', 1, 4),
('cw_abuse', 'global', 'abuse', 'Abuse', 'abuse', 1, 5),
('cw_assault', 'global', 'assault', 'Sexual Assault', 'abuse', 1, 6),
('cw_self_harm', 'global', 'self_harm', 'Self-Harm', 'mental_health', 1, 7),
('cw_suicide', 'global', 'suicide', 'Suicide', 'mental_health', 1, 8),
('cw_substance', 'global', 'substance_use', 'Substance Use', 'other', 1, 9),
('cw_discrimination', 'global', 'discrimination', 'Discrimination', 'other', 1, 10),
('cw_language', 'global', 'strong_language', 'Strong Language', 'other', 1, 11),
('cw_custom', 'global', 'custom', 'Other Content Warning', 'custom', 1, 12);

-- ------------------------------------------------------------
-- 2. CONTENT WARNING ASSIGNMENTS
-- Supports whole records and individual content elements.
-- target_type identifies the element within its record.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS content_warning_assignments (
  id TEXT PRIMARY KEY,

  record_id TEXT NOT NULL
    REFERENCES archive_records(id) ON DELETE CASCADE,

  target_type TEXT NOT NULL DEFAULT 'record'
    CHECK (target_type IN (
      'record',
      'block',
      'media_asset',
      'media_link',
      'gallery_item',
      'supplement',
      'literature_chapter',
      'other'
    )),

  target_id TEXT,

  warning_id TEXT NOT NULL
    REFERENCES content_warning_definitions(id)
    ON DELETE CASCADE,

  custom_label TEXT,
  additional_details TEXT,

  display_order INTEGER NOT NULL DEFAULT 0,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE (
    record_id,
    target_type,
    target_id,
    warning_id
  )
);

CREATE INDEX IF NOT EXISTS idx_warning_assignments_record
ON content_warning_assignments(record_id);

CREATE INDEX IF NOT EXISTS idx_warning_assignments_target
ON content_warning_assignments(target_type, target_id);

CREATE INDEX IF NOT EXISTS idx_warning_assignments_warning
ON content_warning_assignments(warning_id);

-- ------------------------------------------------------------
-- 3. SPOILER REVEAL REGIONS
-- Individually revealable passages, images and other elements.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS spoiler_reveal_regions (
  id TEXT PRIMARY KEY,

  record_id TEXT NOT NULL
    REFERENCES archive_records(id) ON DELETE CASCADE,

  target_type TEXT NOT NULL DEFAULT 'block'
    CHECK (target_type IN (
      'record',
      'block',
      'media_asset',
      'media_link',
      'gallery_item',
      'supplement',
      'literature_chapter',
      'other'
    )),

  target_id TEXT,

  spoiler_label TEXT NOT NULL DEFAULT 'Spoiler',

  reveal_message TEXT,

  concealment_mode TEXT NOT NULL DEFAULT 'hidden'
    CHECK (concealment_mode IN (
      'hidden',
      'blurred',
      'covered'
    )),

  reveal_individually INTEGER NOT NULL DEFAULT 1
    CHECK (reveal_individually IN (0, 1)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  sort_order INTEGER NOT NULL DEFAULT 0,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_spoiler_regions_record
ON spoiler_reveal_regions(record_id);

CREATE INDEX IF NOT EXISTS idx_spoiler_regions_target
ON spoiler_reveal_regions(target_type, target_id);

-- ------------------------------------------------------------
-- 4. RECORD PUBLICATION SETTINGS
-- Controls approval and publication behaviour per record.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS record_publication_settings (
  record_id TEXT PRIMARY KEY
    REFERENCES archive_records(id) ON DELETE CASCADE,

  approval_required INTEGER NOT NULL DEFAULT 1
    CHECK (approval_required IN (0, 1)),

  allow_public_preview INTEGER NOT NULL DEFAULT 0
    CHECK (allow_public_preview IN (0, 1)),

  show_unpublished_changes_to_visitors INTEGER NOT NULL DEFAULT 0
    CHECK (show_unpublished_changes_to_visitors IN (0, 1)),

  publication_notes TEXT,

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- 5. PUBLISHED RECORD VERSIONS
-- Stores the approved public snapshot separately from
-- the current editable record.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS record_publications (
  id TEXT PRIMARY KEY,

  record_id TEXT NOT NULL
    REFERENCES archive_records(id) ON DELETE CASCADE,

  version_number INTEGER NOT NULL,

  snapshot_json TEXT NOT NULL
    CHECK (json_valid(snapshot_json)),

  publication_status TEXT NOT NULL DEFAULT 'published'
    CHECK (publication_status IN (
      'published',
      'superseded',
      'withdrawn'
    )),

  published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  published_by TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE(record_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_record_publications_record
ON record_publications(record_id, version_number DESC);

CREATE INDEX IF NOT EXISTS idx_record_publications_status
ON record_publications(publication_status);

-- Only one currently published snapshot per record.

CREATE UNIQUE INDEX IF NOT EXISTS idx_record_publications_current
ON record_publications(record_id)
WHERE publication_status = 'published';

-- ------------------------------------------------------------
-- 6. PUBLICATION HISTORY
-- Records publishing, approval, withdrawal and restoration.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS publication_history (
  id TEXT PRIMARY KEY,

  record_id TEXT NOT NULL
    REFERENCES archive_records(id) ON DELETE CASCADE,

  publication_id TEXT
    REFERENCES record_publications(id)
    ON DELETE SET NULL,

  action TEXT NOT NULL
    CHECK (action IN (
      'submitted',
      'approved',
      'published',
      'updated',
      'unpublished',
      'archived',
      'restored',
      'rejected'
    )),

  previous_status TEXT,
  new_status TEXT,

  notes TEXT,

  performed_by TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_publication_history_record
ON publication_history(record_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_publication_history_action
ON publication_history(action);

-- ------------------------------------------------------------
-- 7. PUBLISHING QUEUE
-- Explicit approval workflow for entries awaiting publication.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS publication_approvals (
  id TEXT PRIMARY KEY,

  record_id TEXT NOT NULL
    REFERENCES archive_records(id) ON DELETE CASCADE,

  revision_id TEXT
    REFERENCES record_revisions(id)
    ON DELETE SET NULL,

  requested_action TEXT NOT NULL DEFAULT 'publish'
    CHECK (requested_action IN (
      'publish',
      'update',
      'restore'
    )),

  approval_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN (
      'pending',
      'approved',
      'rejected',
      'cancelled'
    )),

  request_notes TEXT,
  decision_notes TEXT,

  requested_by TEXT,
  decided_by TEXT,

  requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_publication_approvals_record
ON publication_approvals(record_id);

CREATE INDEX IF NOT EXISTS idx_publication_approvals_status
ON publication_approvals(approval_status, requested_at);

-- ------------------------------------------------------------
-- 8. PUBLICATION SNAPSHOT VALIDATION
-- Ensure a record cannot have multiple current publications.
-- The unique index above enforces this at database level.
-- ------------------------------------------------------------

-- ------------------------------------------------------------
-- END OF MIGRATION 0007
-- ------------------------------------------------------------
