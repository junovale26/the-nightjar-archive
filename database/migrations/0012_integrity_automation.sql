
-- ============================================================
-- THE NIGHTJAR ARCHIVE
-- Migration 0012: Integrity, Automation & Final Safeguards
-- ============================================================

-- ------------------------------------------------------------
-- 1. Integrity checks
-- Records the results of automated archive health checks.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS integrity_checks (
    id TEXT PRIMARY KEY,
    check_type TEXT NOT NULL,
    scope_type TEXT NOT NULL DEFAULT 'global',
    scope_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'running',
            'passed',
            'warning',
            'failed'
        )),
    issues_found INTEGER NOT NULL DEFAULT 0,
    results_json TEXT NOT NULL DEFAULT '{}',
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_integrity_checks_status
ON integrity_checks(status, created_at);

CREATE INDEX IF NOT EXISTS idx_integrity_checks_scope
ON integrity_checks(scope_type, scope_id);


-- ------------------------------------------------------------
-- 2. Integrity issues
-- Individual problems discovered during checks.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS integrity_issues (
    id TEXT PRIMARY KEY,
    check_id TEXT NOT NULL,
    issue_type TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'warning'
        CHECK (severity IN ('info', 'warning', 'error', 'critical')),
    record_id TEXT,
    related_record_id TEXT,
    description TEXT NOT NULL,
    details_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN (
            'open',
            'acknowledged',
            'resolved',
            'ignored'
        )),
    resolved_at TEXT,
    resolved_by TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (check_id)
        REFERENCES integrity_checks(id)
        ON DELETE CASCADE,

    FOREIGN KEY (record_id)
        REFERENCES archive_records(id)
        ON DELETE SET NULL,

    FOREIGN KEY (related_record_id)
        REFERENCES archive_records(id)
        ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_integrity_issues_status
ON integrity_issues(status, severity);

CREATE INDEX IF NOT EXISTS idx_integrity_issues_record
ON integrity_issues(record_id);


-- ------------------------------------------------------------
-- 3. Maintenance jobs
-- Tracks scheduled and manually initiated maintenance.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS maintenance_jobs (
    id TEXT PRIMARY KEY,
    job_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'running',
            'completed',
            'failed',
            'cancelled'
        )),
    parameters_json TEXT NOT NULL DEFAULT '{}',
    result_json TEXT NOT NULL DEFAULT '{}',
    error_message TEXT,
    scheduled_at TEXT,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_maintenance_jobs_status
ON maintenance_jobs(status, scheduled_at);


-- ------------------------------------------------------------
-- 4. Automation rules
-- Stores configurable rules for future background processes.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS automation_rules (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    trigger_type TEXT NOT NULL,
    conditions_json TEXT NOT NULL DEFAULT '{}',
    actions_json TEXT NOT NULL DEFAULT '[]',
    is_enabled INTEGER NOT NULL DEFAULT 0
        CHECK (is_enabled IN (0, 1)),
    requires_approval INTEGER NOT NULL DEFAULT 1
        CHECK (requires_approval IN (0, 1)),
    last_run_at TEXT,
    next_run_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_automation_rules_enabled
ON automation_rules(is_enabled, next_run_at);


-- ------------------------------------------------------------
-- 5. Automation execution history
-- Keeps an auditable history of automated actions.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS automation_runs (
    id TEXT PRIMARY KEY,
    rule_id TEXT,
    trigger_source TEXT NOT NULL DEFAULT 'system',
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'running',
            'completed',
            'failed',
            'cancelled'
        )),
    input_json TEXT NOT NULL DEFAULT '{}',
    output_json TEXT NOT NULL DEFAULT '{}',
    error_message TEXT,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (rule_id)
        REFERENCES automation_rules(id)
        ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_automation_runs_rule
ON automation_runs(rule_id, created_at);

CREATE INDEX IF NOT EXISTS idx_automation_runs_status
ON automation_runs(status, created_at);


-- ------------------------------------------------------------
-- 6. Cross-feature references
-- A unified reference registry for related archive entities.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS archive_references (
    id TEXT PRIMARY KEY,
    source_record_id TEXT NOT NULL,
    target_record_id TEXT NOT NULL,
    reference_type TEXT NOT NULL DEFAULT 'related',
    source_feature TEXT,
    target_feature TEXT,
    label TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (
        source_record_id,
        target_record_id,
        reference_type
    ),

    CHECK (source_record_id != target_record_id),

    FOREIGN KEY (source_record_id)
        REFERENCES archive_records(id)
        ON DELETE CASCADE,

    FOREIGN KEY (target_record_id)
        REFERENCES archive_records(id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_archive_references_source
ON archive_references(source_record_id);

CREATE INDEX IF NOT EXISTS idx_archive_references_target
ON archive_references(target_record_id);


-- ------------------------------------------------------------
-- 7. System health snapshots
-- Stores periodic summaries of database and service health.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS system_health_snapshots (
    id TEXT PRIMARY KEY,
    overall_status TEXT NOT NULL DEFAULT 'unknown'
        CHECK (overall_status IN (
            'healthy',
            'degraded',
            'unhealthy',
            'unknown'
        )),
    database_status TEXT NOT NULL DEFAULT 'unknown',
    media_storage_status TEXT NOT NULL DEFAULT 'unknown',
    backup_status TEXT NOT NULL DEFAULT 'unknown',
    search_status TEXT NOT NULL DEFAULT 'unknown',
    metrics_json TEXT NOT NULL DEFAULT '{}',
    checked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_system_health_checked
ON system_health_snapshots(checked_at);


-- ------------------------------------------------------------
-- 8. System configuration
-- Central storage for versioned internal feature settings.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS system_configuration (
    config_key TEXT PRIMARY KEY,
    config_value TEXT NOT NULL DEFAULT '{}',
    description TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by TEXT
);


-- ------------------------------------------------------------
-- 9. Database schema version
-- Provides an explicit record of the archive schema version.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS schema_version (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    version INTEGER NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO schema_version (id, version)
VALUES (1, 12);

UPDATE schema_version
SET version = 12,
    updated_at = CURRENT_TIMESTAMP
WHERE id = 1;


-- ============================================================
-- END OF MIGRATION 0012
-- ============================================================
