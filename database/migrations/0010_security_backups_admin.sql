
-- ============================================================
-- THE NIGHTJAR ARCHIVE
-- Migration 0010: Security, Backups & Admin
-- ============================================================

-- ------------------------------------------------------------
-- 1. ADMIN ACTIVITY LOG
-- Private history of important archive changes.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS admin_activity_log (
  id TEXT PRIMARY KEY,

  action_type TEXT NOT NULL,

  target_record_id TEXT
    REFERENCES archive_records(id) ON DELETE SET NULL,

  target_type TEXT,

  target_label TEXT,

  description TEXT,

  changes_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(changes_json)),

  performed_by TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_admin_activity_created
ON admin_activity_log(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_activity_target
ON admin_activity_log(target_record_id);

CREATE INDEX IF NOT EXISTS idx_admin_activity_type
ON admin_activity_log(action_type);

-- ------------------------------------------------------------
-- 2. ADMIN NOTIFICATIONS
-- Private notifications for the archive owner.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS admin_notifications (
  id TEXT PRIMARY KEY,

  notification_type TEXT NOT NULL,

  category TEXT NOT NULL DEFAULT 'general'
    CHECK (category IN (
      'content',
      'relationships',
      'media',
      'publishing',
      'timeline',
      'backups',
      'security',
      'community',
      'general'
    )),

  title TEXT NOT NULL,

  message TEXT,

  severity TEXT NOT NULL DEFAULT 'info'
    CHECK (severity IN (
      'info',
      'warning',
      'critical'
    )),

  target_record_id TEXT
    REFERENCES archive_records(id) ON DELETE SET NULL,

  target_type TEXT,

  target_id TEXT,

  action_url TEXT,

  is_read INTEGER NOT NULL DEFAULT 0
    CHECK (is_read IN (0, 1)),

  is_dismissed INTEGER NOT NULL DEFAULT 0
    CHECK (is_dismissed IN (0, 1)),

  metadata_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(metadata_json)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at TEXT,
  dismissed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_unread
ON admin_notifications(is_read, is_dismissed, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_category
ON admin_notifications(category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_target
ON admin_notifications(target_record_id);

-- ------------------------------------------------------------
-- 3. ADMIN NOTIFICATION PREFERENCES
-- Controls which notifications are generated and displayed.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS admin_notification_preferences (
  id TEXT PRIMARY KEY,

  notification_type TEXT NOT NULL UNIQUE,

  is_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (is_enabled IN (0, 1)),

  email_enabled INTEGER NOT NULL DEFAULT 0
    CHECK (email_enabled IN (0, 1)),

  severity_threshold TEXT NOT NULL DEFAULT 'info'
    CHECK (severity_threshold IN (
      'info',
      'warning',
      'critical'
    )),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Default notification categories.

INSERT OR IGNORE INTO admin_notification_preferences
(id, notification_type)
VALUES
('notify_incomplete_dossiers', 'incomplete_dossiers'),
('notify_broken_relationships', 'broken_relationships'),
('notify_unlinked_media', 'unlinked_media'),
('notify_timeline_conflicts', 'timeline_conflicts'),
('notify_unpublished_changes', 'unpublished_changes'),
('notify_failed_backups', 'failed_backups'),
('notify_possible_duplicates', 'possible_duplicates'),
('notify_community_reports', 'community_reports'),
('notify_security_events', 'security_events');

-- ------------------------------------------------------------
-- 4. BACKUP SNAPSHOTS
-- Records complete and partial archive snapshots.
-- Actual backup files live in independent object storage.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS backup_snapshots (
  id TEXT PRIMARY KEY,

  backup_type TEXT NOT NULL DEFAULT 'full'
    CHECK (backup_type IN (
      'full',
      'universe',
      'collection',
      'record',
      'manual',
      'automatic',
      'pre_change'
    )),

  backup_scope TEXT NOT NULL DEFAULT 'archive'
    CHECK (backup_scope IN (
      'archive',
      'universe',
      'collection',
      'record',
      'custom'
    )),

  scope_id TEXT,

  title TEXT,

  description TEXT,

  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending',
      'running',
      'completed',
      'failed',
      'cancelled'
    )),

  storage_provider TEXT NOT NULL DEFAULT 'external_object_storage',

  storage_bucket TEXT,

  storage_key TEXT,

  manifest_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(manifest_json)),

  file_size_bytes INTEGER
    CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),

  record_count INTEGER NOT NULL DEFAULT 0
    CHECK (record_count >= 0),

  media_count INTEGER NOT NULL DEFAULT 0
    CHECK (media_count >= 0),

  checksum TEXT,

  checksum_algorithm TEXT,

  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN (
      'pending',
      'verified',
      'failed',
      'not_checked'
    )),

  verification_notes TEXT,

  started_at TEXT,
  completed_at TEXT,

  created_by TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_backup_snapshots_status
ON backup_snapshots(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_backup_snapshots_scope
ON backup_snapshots(backup_scope, scope_id);

CREATE INDEX IF NOT EXISTS idx_backup_snapshots_verification
ON backup_snapshots(verification_status);

-- ------------------------------------------------------------
-- 5. BACKUP ARTIFACTS
-- Individual files belonging to a backup snapshot.
-- Supports database data, media and manifests.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS backup_artifacts (
  id TEXT PRIMARY KEY,

  backup_id TEXT NOT NULL
    REFERENCES backup_snapshots(id) ON DELETE CASCADE,

  artifact_type TEXT NOT NULL
    CHECK (artifact_type IN (
      'database',
      'media',
      'manifest',
      'metadata',
      'other'
    )),

  filename TEXT NOT NULL,

  storage_provider TEXT NOT NULL DEFAULT 'external_object_storage',

  storage_bucket TEXT,

  storage_key TEXT NOT NULL,

  file_size_bytes INTEGER
    CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),

  checksum TEXT,

  checksum_algorithm TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_backup_artifacts_backup
ON backup_artifacts(backup_id);

CREATE INDEX IF NOT EXISTS idx_backup_artifacts_type
ON backup_artifacts(artifact_type);

-- ------------------------------------------------------------
-- 6. BACKUP SCHEDULES
-- Configurable automatic backup schedules.
-- Scheduling is executed by the backend.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS backup_schedules (
  id TEXT PRIMARY KEY,

  title TEXT NOT NULL,

  backup_type TEXT NOT NULL DEFAULT 'full'
    CHECK (backup_type IN (
      'full',
      'universe',
      'collection'
    )),

  backup_scope TEXT NOT NULL DEFAULT 'archive'
    CHECK (backup_scope IN (
      'archive',
      'universe',
      'collection'
    )),

  scope_id TEXT,

  frequency TEXT NOT NULL DEFAULT 'daily'
    CHECK (frequency IN (
      'hourly',
      'daily',
      'weekly',
      'monthly',
      'custom'
    )),

  schedule_expression TEXT,

  retention_count INTEGER NOT NULL DEFAULT 30
    CHECK (retention_count >= 1),

  is_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (is_enabled IN (0, 1)),

  next_run_at TEXT,
  last_run_at TEXT,

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_backup_schedules_enabled
ON backup_schedules(is_enabled, next_run_at);

-- ------------------------------------------------------------
-- 7. RESTORE OPERATIONS
-- Tracks restoration of archives, universes, collections
-- and individual records.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS backup_restore_jobs (
  id TEXT PRIMARY KEY,

  backup_id TEXT NOT NULL
    REFERENCES backup_snapshots(id),

  restore_scope TEXT NOT NULL DEFAULT 'archive'
    CHECK (restore_scope IN (
      'archive',
      'universe',
      'collection',
      'record',
      'custom'
    )),

  scope_id TEXT,

  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending',
      'validating',
      'running',
      'completed',
      'failed',
      'cancelled'
    )),

  restore_mode TEXT NOT NULL DEFAULT 'replace'
    CHECK (restore_mode IN (
      'replace',
      'merge',
      'preview'
    )),

  validation_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(validation_json)),

  result_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(result_json)),

  error_message TEXT,

  requested_by TEXT,

  started_at TEXT,
  completed_at TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_backup_restore_status
ON backup_restore_jobs(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_backup_restore_backup
ON backup_restore_jobs(backup_id);

-- ------------------------------------------------------------
-- 8. ARCHIVE EXPORTS
-- Tracks portable exports in JSON, Markdown and original media.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS archive_exports (
  id TEXT PRIMARY KEY,

  export_type TEXT NOT NULL DEFAULT 'full'
    CHECK (export_type IN (
      'full',
      'universe',
      'collection',
      'record',
      'custom'
    )),

  export_format TEXT NOT NULL DEFAULT 'archive_bundle'
    CHECK (export_format IN (
      'archive_bundle',
      'json',
      'markdown',
      'media',
      'custom'
    )),

  scope_type TEXT NOT NULL DEFAULT 'archive'
    CHECK (scope_type IN (
      'archive',
      'universe',
      'collection',
      'record',
      'custom'
    )),

  scope_id TEXT,

  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending',
      'running',
      'completed',
      'failed',
      'expired',
      'cancelled'
    )),

  storage_provider TEXT,

  storage_bucket TEXT,

  storage_key TEXT,

  file_size_bytes INTEGER
    CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),

  checksum TEXT,

  manifest_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(manifest_json)),

  error_message TEXT,

  requested_by TEXT,

  started_at TEXT,
  completed_at TEXT,
  expires_at TEXT,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_archive_exports_status
ON archive_exports(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_archive_exports_scope
ON archive_exports(scope_type, scope_id);

-- ------------------------------------------------------------
-- 9. SECURITY EVENT LOG
-- Private security-related events.
-- Authentication itself is handled by Cloudflare Access.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS security_event_log (
  id TEXT PRIMARY KEY,

  event_type TEXT NOT NULL,

  severity TEXT NOT NULL DEFAULT 'info'
    CHECK (severity IN (
      'info',
      'warning',
      'critical'
    )),

  description TEXT,

  actor_identifier TEXT,

  target_type TEXT,
  target_id TEXT,

  event_data_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(event_data_json)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_security_events_created
ON security_event_log(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_security_events_severity
ON security_event_log(severity, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_security_events_type
ON security_event_log(event_type);

-- ------------------------------------------------------------
-- 10. ADMIN DASHBOARD PREFERENCES
-- Private preferences for the archive owner's workspace.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS admin_preferences (
  id TEXT PRIMARY KEY,

  preference_key TEXT NOT NULL UNIQUE,

  preference_value_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(preference_value_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- 11. ADMIN BACKUP SETTINGS
-- Global backup and retention configuration.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS backup_settings (
  id TEXT PRIMARY KEY,

  automatic_backups_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (automatic_backups_enabled IN (0, 1)),

  include_media INTEGER NOT NULL DEFAULT 1
    CHECK (include_media IN (0, 1)),

  verify_after_backup INTEGER NOT NULL DEFAULT 1
    CHECK (verify_after_backup IN (0, 1)),

  retain_manual_backups INTEGER NOT NULL DEFAULT 1
    CHECK (retain_manual_backups IN (0, 1)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO backup_settings (id)
VALUES ('global');

-- ------------------------------------------------------------
-- END OF MIGRATION 0010
-- ------------------------------------------------------------
