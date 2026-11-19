
-- ============================================================
-- THE NIGHTJAR ARCHIVE
-- Migration 0008: Community, Comments, Kudos & Moderation
-- ============================================================

-- ------------------------------------------------------------
-- 1. GLOBAL COMMUNITY SETTINGS
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS community_settings (
  id TEXT PRIMARY KEY,

  comments_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (comments_enabled IN (0, 1)),

  kudos_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (kudos_enabled IN (0, 1)),

  replies_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (replies_enabled IN (0, 1)),

  maximum_reply_depth INTEGER NOT NULL DEFAULT 3
    CHECK (maximum_reply_depth BETWEEN 1 AND 3),

  require_display_name INTEGER NOT NULL DEFAULT 1
    CHECK (require_display_name IN (0, 1)),

  default_comment_status TEXT NOT NULL DEFAULT 'visible'
    CHECK (default_comment_status IN ('visible', 'pending')),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO community_settings (id)
VALUES ('global');

-- ------------------------------------------------------------
-- 2. PER-RECORD COMMUNITY SETTINGS
-- Comments can be disabled or closed independently.
-- Closing comments preserves existing comments.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS record_community_settings (
  record_id TEXT PRIMARY KEY
    REFERENCES archive_records(id) ON DELETE CASCADE,

  comments_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (comments_enabled IN (0, 1)),

  comments_closed INTEGER NOT NULL DEFAULT 0
    CHECK (comments_closed IN (0, 1)),

  kudos_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (kudos_enabled IN (0, 1)),

  moderation_mode TEXT NOT NULL DEFAULT 'standard'
    CHECK (moderation_mode IN (
      'standard',
      'approval_required',
      'closed'
    )),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- 3. COMMENTS AND REPLIES
-- Visitor display names are pseudonyms, not user accounts.
-- Visitor identifiers are stored as privacy-conscious hashes.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS community_comments (
  id TEXT PRIMARY KEY,

  record_id TEXT NOT NULL
    REFERENCES archive_records(id) ON DELETE CASCADE,

  parent_comment_id TEXT
    REFERENCES community_comments(id) ON DELETE CASCADE,

  visitor_hash TEXT NOT NULL,

  display_name TEXT NOT NULL,

  comment_text TEXT NOT NULL,

  content_hash TEXT,

  depth INTEGER NOT NULL DEFAULT 0
    CHECK (depth BETWEEN 0 AND 3),

  status TEXT NOT NULL DEFAULT 'visible'
    CHECK (status IN (
      'visible',
      'pending',
      'hidden',
      'deleted'
    )),

  edited_at TEXT,
  moderated_at TEXT,
  moderation_note TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CHECK (length(trim(display_name)) > 0),
  CHECK (length(trim(comment_text)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_community_comments_record
ON community_comments(record_id, created_at);

CREATE INDEX IF NOT EXISTS idx_community_comments_parent
ON community_comments(parent_comment_id, created_at);

CREATE INDEX IF NOT EXISTS idx_community_comments_status
ON community_comments(status, created_at);

CREATE INDEX IF NOT EXISTS idx_community_comments_visitor
ON community_comments(visitor_hash, created_at);

CREATE INDEX IF NOT EXISTS idx_community_comments_content_hash
ON community_comments(content_hash);

-- Replies must belong to the same archive record as their parent
-- and must be exactly one level deeper.

CREATE TRIGGER IF NOT EXISTS validate_community_comment_insert
BEFORE INSERT ON community_comments
BEGIN
  SELECT CASE
    WHEN NEW.parent_comment_id IS NULL AND NEW.depth != 0
    THEN RAISE(ABORT, 'Top-level comments must have depth zero')
  END;

  SELECT CASE
    WHEN NEW.parent_comment_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM community_comments p
      WHERE p.id = NEW.parent_comment_id
      AND p.record_id = NEW.record_id
      AND p.depth + 1 = NEW.depth
      AND p.depth < 3
    )
    THEN RAISE(ABORT, 'Reply must belong to the same record and follow the reply depth limit')
  END;
END;

CREATE TRIGGER IF NOT EXISTS validate_community_comment_update
BEFORE UPDATE ON community_comments
BEGIN
  SELECT CASE
    WHEN NEW.parent_comment_id IS NULL AND NEW.depth != 0
    THEN RAISE(ABORT, 'Top-level comments must have depth zero')
  END;

  SELECT CASE
    WHEN NEW.parent_comment_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
      FROM community_comments p
      WHERE p.id = NEW.parent_comment_id
      AND p.record_id = NEW.record_id
      AND p.depth + 1 = NEW.depth
      AND p.depth < 3
      AND p.id != NEW.id
    )
    THEN RAISE(ABORT, 'Reply must belong to the same record and follow the reply depth limit')
  END;
END;

-- ------------------------------------------------------------
-- 4. COMMENT REPORTS
-- Reports enter a private moderation queue.
-- Repeated reports by the same visitor on the same comment
-- are prevented.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS community_comment_reports (
  id TEXT PRIMARY KEY,

  comment_id TEXT NOT NULL
    REFERENCES community_comments(id) ON DELETE CASCADE,

  reporter_hash TEXT NOT NULL,

  reason TEXT NOT NULL
    CHECK (reason IN (
      'harassment',
      'spam',
      'inappropriate_content',
      'hate_speech',
      'discrimination',
      'other'
    )),

  explanation TEXT,

  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending',
      'reviewed',
      'dismissed',
      'action_taken'
    )),

  moderation_notes TEXT,
  reviewed_at TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE(comment_id, reporter_hash)
);

CREATE INDEX IF NOT EXISTS idx_comment_reports_status
ON community_comment_reports(status, created_at);

CREATE INDEX IF NOT EXISTS idx_comment_reports_comment
ON community_comment_reports(comment_id);

-- ------------------------------------------------------------
-- 5. KUDOS
-- One kudos per visitor per archive record.
-- Independent of comments.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS community_kudos (
  id TEXT PRIMARY KEY,

  record_id TEXT NOT NULL
    REFERENCES archive_records(id) ON DELETE CASCADE,

  visitor_hash TEXT NOT NULL,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE(record_id, visitor_hash)
);

CREATE INDEX IF NOT EXISTS idx_community_kudos_record
ON community_kudos(record_id);

-- ------------------------------------------------------------
-- 6. KUDOS PRESENTATION
-- Custom decorative artwork and display settings.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS community_kudos_settings (
  record_id TEXT PRIMARY KEY
    REFERENCES archive_records(id) ON DELETE CASCADE,

  artwork_asset_id TEXT
    REFERENCES media_assets(id) ON DELETE SET NULL,

  display_label TEXT DEFAULT 'Kudos',

  presentation_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(presentation_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- 7. BLACKLISTED WORDS AND PHRASES
-- Global and optional record-specific filtering.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS community_blacklist_terms (
  id TEXT PRIMARY KEY,

  term TEXT NOT NULL,

  normalized_term TEXT NOT NULL,

  scope_type TEXT NOT NULL DEFAULT 'global'
    CHECK (scope_type IN ('global', 'record')),

  record_id TEXT
    REFERENCES archive_records(id) ON DELETE CASCADE,

  is_active INTEGER NOT NULL DEFAULT 1
    CHECK (is_active IN (0, 1)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CHECK (
    (scope_type = 'global' AND record_id IS NULL)
    OR
    (scope_type = 'record' AND record_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_community_blacklist_global
ON community_blacklist_terms(normalized_term)
WHERE scope_type = 'global';

CREATE UNIQUE INDEX IF NOT EXISTS idx_community_blacklist_record
ON community_blacklist_terms(record_id, normalized_term)
WHERE scope_type = 'record';

CREATE INDEX IF NOT EXISTS idx_community_blacklist_active
ON community_blacklist_terms(is_active);

-- ------------------------------------------------------------
-- 8. RATE LIMITING
-- Tracks visitor activity for spam protection.
-- The application controls the rate-limit windows.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS community_rate_limits (
  id TEXT PRIMARY KEY,

  visitor_hash TEXT NOT NULL,

  action_type TEXT NOT NULL
    CHECK (action_type IN (
      'comment',
      'reply',
      'report',
      'kudos'
    )),

  window_started_at TEXT NOT NULL,

  action_count INTEGER NOT NULL DEFAULT 1
    CHECK (action_count >= 0),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE(visitor_hash, action_type, window_started_at)
);

CREATE INDEX IF NOT EXISTS idx_community_rate_limits_visitor
ON community_rate_limits(visitor_hash, action_type);

-- ------------------------------------------------------------
-- 9. MODERATION ACTION HISTORY
-- Private records of owner moderation actions.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS community_moderation_actions (
  id TEXT PRIMARY KEY,

  comment_id TEXT
    REFERENCES community_comments(id) ON DELETE SET NULL,

  report_id TEXT
    REFERENCES community_comment_reports(id) ON DELETE SET NULL,

  action TEXT NOT NULL
    CHECK (action IN (
      'approved',
      'hidden',
      'deleted',
      'restored',
      'report_dismissed',
      'report_action_taken',
      'other'
    )),

  previous_status TEXT,
  new_status TEXT,

  notes TEXT,

  performed_by TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_community_moderation_comment
ON community_moderation_actions(comment_id, created_at);

CREATE INDEX IF NOT EXISTS idx_community_moderation_report
ON community_moderation_actions(report_id, created_at);

-- ------------------------------------------------------------
-- 10. END OF MIGRATION 0008
-- ------------------------------------------------------------
