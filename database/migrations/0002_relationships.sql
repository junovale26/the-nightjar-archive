
-- The Nightjar Archive
-- Migration 0002: Relationships and Relationship History

-- ==========================================
-- 1. RELATIONSHIP CONNECTIONS
-- ==========================================

CREATE TABLE relationship_connections (
    id TEXT PRIMARY KEY,

    universe_id TEXT NOT NULL
        REFERENCES universes(record_id) ON DELETE CASCADE,

    character_a_version_id TEXT NOT NULL
        REFERENCES character_versions(record_id) ON DELETE CASCADE,

    character_b_version_id TEXT NOT NULL
        REFERENCES character_versions(record_id) ON DELETE CASCADE,

    title TEXT,
    notes TEXT,

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    CHECK (character_a_version_id <> character_b_version_id),

    UNIQUE (
        universe_id,
        character_a_version_id,
        character_b_version_id
    )
);

CREATE INDEX idx_relationship_connections_universe
    ON relationship_connections(universe_id);

CREATE INDEX idx_relationship_connections_character_a
    ON relationship_connections(character_a_version_id);

CREATE INDEX idx_relationship_connections_character_b
    ON relationship_connections(character_b_version_id);


-- ==========================================
-- 2. RELATIONSHIP PERSPECTIVES
-- ==========================================

CREATE TABLE relationship_perspectives (
    id TEXT PRIMARY KEY,

    connection_id TEXT NOT NULL
        REFERENCES relationship_connections(id) ON DELETE CASCADE,

    perspective_character_version_id TEXT NOT NULL
        REFERENCES character_versions(record_id) ON DELETE CASCADE,

    other_character_version_id TEXT NOT NULL
        REFERENCES character_versions(record_id) ON DELETE CASCADE,

    perspective_mode TEXT NOT NULL DEFAULT 'independent'
        CHECK (
            perspective_mode IN ('independent', 'paired')
        ),

    notes TEXT,

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    CHECK (
        perspective_character_version_id <>
        other_character_version_id
    ),

    UNIQUE (
        connection_id,
        perspective_character_version_id
    )
);

CREATE INDEX idx_relationship_perspectives_connection
    ON relationship_perspectives(connection_id);

CREATE INDEX idx_relationship_perspectives_character
    ON relationship_perspectives(
        perspective_character_version_id
    );


-- ==========================================
-- 3. RELATIONSHIP STRANDS
-- ==========================================

CREATE TABLE relationship_strands (
    id TEXT PRIMARY KEY,

    perspective_id TEXT NOT NULL
        REFERENCES relationship_perspectives(id) ON DELETE CASCADE,

    relationship_type TEXT NOT NULL DEFAULT 'other',

    custom_label TEXT,

    color TEXT,

    intensity REAL
        CHECK (
            intensity IS NULL
            OR (intensity >= 0 AND intensity <= 100)
        ),

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'ended')),

    visibility TEXT NOT NULL DEFAULT 'public'
        CHECK (visibility IN ('private', 'public')),

    description TEXT,

    sort_order INTEGER NOT NULL DEFAULT 0,

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    )
);

CREATE INDEX idx_relationship_strands_perspective
    ON relationship_strands(perspective_id, sort_order);

CREATE INDEX idx_relationship_strands_type
    ON relationship_strands(relationship_type);

CREATE INDEX idx_relationship_strands_status
    ON relationship_strands(status);


-- ==========================================
-- 4. RELATIONSHIP HISTORY
-- ==========================================

CREATE TABLE relationship_history (
    id TEXT PRIMARY KEY,

    strand_id TEXT NOT NULL
        REFERENCES relationship_strands(id) ON DELETE CASCADE,

    change_type TEXT NOT NULL
        CHECK (
            change_type IN (
                'created',
                'updated',
                'ended',
                'reinstated',
                'other'
            )
        ),

    snapshot_json TEXT NOT NULL
        CHECK (json_valid(snapshot_json)),

    change_summary TEXT,

    effective_date TEXT,

    date_precision TEXT NOT NULL DEFAULT 'exact'
        CHECK (
            date_precision IN (
                'exact',
                'approximate',
                'year',
                'unknown'
            )
        ),

    related_record_id TEXT
        REFERENCES archive_records(id) ON DELETE SET NULL,

    changed_by TEXT,

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    )
);

CREATE INDEX idx_relationship_history_strand
    ON relationship_history(strand_id, created_at);

CREATE INDEX idx_relationship_history_date
    ON relationship_history(effective_date);

CREATE INDEX idx_relationship_history_related_record
    ON relationship_history(related_record_id);


-- ==========================================
-- 5. DATA INTEGRITY
-- ==========================================

-- Ensure both character versions belong to
-- the universe assigned to their connection.

CREATE TRIGGER validate_relationship_connection_insert
BEFORE INSERT ON relationship_connections
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM character_versions
            WHERE record_id = NEW.character_a_version_id
              AND universe_id = NEW.universe_id
        )
        THEN RAISE(
            ABORT,
            'First character does not belong to this universe'
        )
    END;

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM character_versions
            WHERE record_id = NEW.character_b_version_id
              AND universe_id = NEW.universe_id
        )
        THEN RAISE(
            ABORT,
            'Second character does not belong to this universe'
        )
    END;
END;


-- Ensure a perspective follows the two characters
-- belonging to its relationship connection.

CREATE TRIGGER validate_relationship_perspective_insert
BEFORE INSERT ON relationship_perspectives
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM relationship_connections
            WHERE id = NEW.connection_id
              AND (
                  (
                      character_a_version_id =
                          NEW.perspective_character_version_id
                      AND character_b_version_id =
                          NEW.other_character_version_id
                  )
                  OR
                  (
                      character_b_version_id =
                          NEW.perspective_character_version_id
                      AND character_a_version_id =
                          NEW.other_character_version_id
                  )
              )
        )
        THEN RAISE(
            ABORT,
            'Perspective characters do not match the connection'
        )
    END;
END;
