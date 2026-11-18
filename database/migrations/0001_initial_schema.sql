
-- The Nightjar Archive
-- Migration 0001: Initial database schema

-- ==========================================
-- 1. CENTRAL RECORDS
-- ==========================================

CREATE TABLE archive_records (
    id TEXT PRIMARY KEY,
    record_type TEXT NOT NULL,
    title TEXT NOT NULL,
    slug TEXT,
    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'ready', 'published', 'archived')),
    visibility TEXT NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'unlisted', 'public')),
    summary TEXT,
    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),
    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),
    published_at TEXT,
    archived_at TEXT,
    created_by TEXT,
    updated_by TEXT
);

CREATE INDEX idx_records_type ON archive_records(record_type);
CREATE INDEX idx_records_status ON archive_records(status);
CREATE INDEX idx_records_visibility ON archive_records(visibility);
CREATE INDEX idx_records_title ON archive_records(title);


-- ==========================================
-- 2. UNIVERSES
-- ==========================================

CREATE TABLE universes (
    record_id TEXT PRIMARY KEY
        REFERENCES archive_records(id) ON DELETE CASCADE,
    category TEXT,
    description TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    theme_key TEXT,
    settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(settings_json))
);


-- ==========================================
-- 3. CHARACTERS
-- ==========================================

CREATE TABLE characters (
    record_id TEXT PRIMARY KEY
        REFERENCES archive_records(id) ON DELETE CASCADE,
    canonical_name TEXT NOT NULL,
    aliases_json TEXT NOT NULL DEFAULT '[]'
        CHECK (json_valid(aliases_json)),
    identity_notes TEXT
);


-- ==========================================
-- 4. UNIVERSE-SPECIFIC CHARACTER VERSIONS
-- ==========================================

CREATE TABLE character_versions (
    record_id TEXT PRIMARY KEY
        REFERENCES archive_records(id) ON DELETE CASCADE,
    character_id TEXT NOT NULL
        REFERENCES characters(record_id) ON DELETE CASCADE,
    universe_id TEXT NOT NULL
        REFERENCES universes(record_id) ON DELETE CASCADE,
    version_name TEXT,
    summary TEXT,
    biography TEXT,
    appearance_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(appearance_json)),
    dossier_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(dossier_settings_json)),
    continuity_notes TEXT,
    is_primary INTEGER NOT NULL DEFAULT 0
        CHECK (is_primary IN (0, 1)),
    UNIQUE(character_id, universe_id)
);

CREATE INDEX idx_character_versions_universe
    ON character_versions(universe_id);


-- ==========================================
-- 5. CONNECTIONS BETWEEN RECORDS
-- ==========================================

CREATE TABLE record_links (
    id TEXT PRIMARY KEY,
    source_record_id TEXT NOT NULL
        REFERENCES archive_records(id) ON DELETE CASCADE,
    target_record_id TEXT NOT NULL
        REFERENCES archive_records(id) ON DELETE CASCADE,
    link_type TEXT NOT NULL,
    directionality TEXT NOT NULL DEFAULT 'directed'
        CHECK (directionality IN ('directed', 'undirected')),
    label TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(metadata_json)),
    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),
    CHECK (source_record_id <> target_record_id)
);

CREATE INDEX idx_record_links_source
    ON record_links(source_record_id);

CREATE INDEX idx_record_links_target
    ON record_links(target_record_id);

CREATE INDEX idx_record_links_type
    ON record_links(link_type);


-- ==========================================
-- 6. TAGS
-- ==========================================

CREATE TABLE tags (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    scope_type TEXT NOT NULL DEFAULT 'global'
        CHECK (scope_type IN ('global', 'universe')),
    universe_id TEXT
        REFERENCES universes(record_id) ON DELETE CASCADE,
    color TEXT,
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),
    CHECK (
        (scope_type = 'global' AND universe_id IS NULL)
        OR
        (scope_type = 'universe' AND universe_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX idx_tags_unique_scope
    ON tags(
        scope_type,
        COALESCE(universe_id, ''),
        normalized_name
    );

CREATE TABLE record_tags (
    record_id TEXT NOT NULL
        REFERENCES archive_records(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL
        REFERENCES tags(id) ON DELETE CASCADE,
    source TEXT NOT NULL DEFAULT 'manual'
        CHECK (source IN ('manual', 'automatic')),
    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),
    PRIMARY KEY (record_id, tag_id)
);

CREATE INDEX idx_record_tags_tag ON record_tags(tag_id);


-- ==========================================
-- 7. CUSTOM FIELD DEFINITIONS
-- ==========================================

CREATE TABLE custom_field_definitions (
    id TEXT PRIMARY KEY,
    field_key TEXT NOT NULL,
    label TEXT NOT NULL,
    applies_to_type TEXT NOT NULL,
    scope_universe_id TEXT
        REFERENCES universes(record_id) ON DELETE CASCADE,
    field_type TEXT NOT NULL,
    config_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(config_json)),
    is_required INTEGER NOT NULL DEFAULT 0
        CHECK (is_required IN (0, 1)),
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    )
);

CREATE UNIQUE INDEX idx_custom_fields_unique
    ON custom_field_definitions(
        applies_to_type,
        COALESCE(scope_universe_id, ''),
        field_key
    );

CREATE TABLE custom_field_values (
    record_id TEXT NOT NULL
        REFERENCES archive_records(id) ON DELETE CASCADE,
    field_definition_id TEXT NOT NULL
        REFERENCES custom_field_definitions(id) ON DELETE CASCADE,
    value_json TEXT NOT NULL
        CHECK (json_valid(value_json)),
    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),
    PRIMARY KEY (record_id, field_definition_id)
);


-- ==========================================
-- 8. MODULAR CONTENT BLOCKS
-- ==========================================

CREATE TABLE record_blocks (
    id TEXT PRIMARY KEY,
    record_id TEXT NOT NULL
        REFERENCES archive_records(id) ON DELETE CASCADE,
    block_type TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    content_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(content_json)),
    visibility TEXT NOT NULL DEFAULT 'public'
        CHECK (visibility IN ('private', 'public')),
    is_spoiler INTEGER NOT NULL DEFAULT 0
        CHECK (is_spoiler IN (0, 1)),
    warnings_json TEXT NOT NULL DEFAULT '[]'
        CHECK (json_valid(warnings_json)),
    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),
    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    )
);

CREATE INDEX idx_record_blocks_record
    ON record_blocks(record_id, sort_order);


-- ==========================================
-- 9. RECORD REVISION HISTORY
-- ==========================================

CREATE TABLE record_revisions (
    id TEXT PRIMARY KEY,
    record_id TEXT NOT NULL
        REFERENCES archive_records(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL,
    snapshot_json TEXT NOT NULL
        CHECK (json_valid(snapshot_json)),
    change_summary TEXT,
    changed_by TEXT,
    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),
    UNIQUE(record_id, revision_number)
);

CREATE INDEX idx_record_revisions_record
    ON record_revisions(record_id, revision_number DESC);
