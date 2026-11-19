
-- ============================================================
-- THE NIGHTJAR ARCHIVE
-- Migration 0011: Search, Tags & Discovery
-- ============================================================

-- ------------------------------------------------------------
-- 1. Search documents
-- A searchable index of archive records.
-- Public search will only return published, public records.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS search_documents (
    id TEXT PRIMARY KEY,
    record_id TEXT NOT NULL UNIQUE,
    record_type TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT,
    searchable_text TEXT NOT NULL DEFAULT '',
    visibility TEXT NOT NULL DEFAULT 'private'
        CHECK (visibility IN ('private', 'unlisted', 'public')),
    publication_status TEXT NOT NULL DEFAULT 'draft'
        CHECK (publication_status IN ('draft', 'ready', 'published', 'archived')),
    indexed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (record_id)
        REFERENCES archive_records(id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_search_documents_type
ON search_documents(record_type);

CREATE INDEX IF NOT EXISTS idx_search_documents_visibility
ON search_documents(visibility, publication_status);

CREATE INDEX IF NOT EXISTS idx_search_documents_title
ON search_documents(title);

CREATE INDEX IF NOT EXISTS idx_search_documents_updated
ON search_documents(updated_at);


-- ------------------------------------------------------------
-- 2. Search terms and aliases
-- Allows alternative spellings, names and phrases to lead
-- visitors towards the correct archive records.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS search_terms (
    id TEXT PRIMARY KEY,
    term TEXT NOT NULL COLLATE NOCASE UNIQUE,
    term_type TEXT NOT NULL DEFAULT 'alias'
        CHECK (term_type IN (
            'alias',
            'alternative_name',
            'misspelling',
            'keyword',
            'phrase'
        )),
    description TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS search_term_links (
    id TEXT PRIMARY KEY,
    search_term_id TEXT NOT NULL,
    record_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (search_term_id, record_id),

    FOREIGN KEY (search_term_id)
        REFERENCES search_terms(id)
        ON DELETE CASCADE,

    FOREIGN KEY (record_id)
        REFERENCES archive_records(id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_search_term_links_record
ON search_term_links(record_id);

CREATE INDEX IF NOT EXISTS idx_search_term_links_term
ON search_term_links(search_term_id);


-- ------------------------------------------------------------
-- 3. Search suggestions
-- Curated suggestions can appear as visitors type.
-- These can point towards records, categories or collections.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS search_suggestions (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    suggestion_type TEXT NOT NULL DEFAULT 'query'
        CHECK (suggestion_type IN (
            'query',
            'record',
            'category',
            'collection',
            'universe'
        )),
    target_record_id TEXT,
    target_value TEXT,
    description TEXT,
    priority INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (target_record_id)
        REFERENCES archive_records(id)
        ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_search_suggestions_active
ON search_suggestions(is_active, priority);


-- ------------------------------------------------------------
-- 4. Saved filter presets
-- Reusable filters for public browsing and admin workflows.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS search_filter_presets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    scope TEXT NOT NULL DEFAULT 'public'
        CHECK (scope IN ('public', 'admin')),
    filters_json TEXT NOT NULL DEFAULT '{}',
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_search_filter_presets_scope
ON search_filter_presets(scope, is_active, sort_order);


-- ------------------------------------------------------------
-- 5. Search configuration
-- Global settings for the archive search experience.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS search_settings (
    id TEXT PRIMARY KEY DEFAULT 'global',
    settings_json TEXT NOT NULL DEFAULT '{}',
    suggestions_enabled INTEGER NOT NULL DEFAULT 1
        CHECK (suggestions_enabled IN (0, 1)),
    fuzzy_matching_enabled INTEGER NOT NULL DEFAULT 1
        CHECK (fuzzy_matching_enabled IN (0, 1)),
    minimum_query_length INTEGER NOT NULL DEFAULT 2,
    results_per_page INTEGER NOT NULL DEFAULT 20,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO search_settings (id)
VALUES ('global');


-- ------------------------------------------------------------
-- 6. Discovery sections
-- Curated groups of records for Explore and other discovery
-- areas. Records remain linked to their original entries.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS discovery_sections (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    section_type TEXT NOT NULL DEFAULT 'curated'
        CHECK (section_type IN (
            'curated',
            'featured',
            'category',
            'universe',
            'custom'
        )),
    layout TEXT NOT NULL DEFAULT 'grid',
    appearance_json TEXT NOT NULL DEFAULT '{}',
    visibility TEXT NOT NULL DEFAULT 'public'
        CHECK (visibility IN ('private', 'public')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS discovery_section_items (
    id TEXT PRIMARY KEY,
    section_id TEXT NOT NULL,
    record_id TEXT NOT NULL,
    display_title TEXT,
    display_description TEXT,
    display_settings_json TEXT NOT NULL DEFAULT '{}',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (section_id, record_id),

    FOREIGN KEY (section_id)
        REFERENCES discovery_sections(id)
        ON DELETE CASCADE,

    FOREIGN KEY (record_id)
        REFERENCES archive_records(id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_discovery_sections_visibility
ON discovery_sections(visibility, is_active, sort_order);

CREATE INDEX IF NOT EXISTS idx_discovery_section_items_order
ON discovery_section_items(section_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_discovery_section_items_record
ON discovery_section_items(record_id);


-- ------------------------------------------------------------
-- 7. Discovery category assignments
-- Allows curated discovery sections to be associated with
-- existing tags without duplicating tag records.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS discovery_section_tags (
    id TEXT PRIMARY KEY,
    section_id TEXT NOT NULL,
    tag_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (section_id, tag_id),

    FOREIGN KEY (section_id)
        REFERENCES discovery_sections(id)
        ON DELETE CASCADE,

    FOREIGN KEY (tag_id)
        REFERENCES tags(id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_discovery_section_tags_tag
ON discovery_section_tags(tag_id);

-- ============================================================
-- END OF MIGRATION 0011
-- ============================================================
