
-- The Nightjar Archive
-- Migration 0003: Literature System

-- ==========================================
-- 1. LITERATURE WORKS
-- ==========================================

CREATE TABLE literature_works (
    record_id TEXT PRIMARY KEY
        REFERENCES archive_records(id) ON DELETE CASCADE,

    writing_type TEXT NOT NULL DEFAULT 'story'
        CHECK (
            writing_type IN (
                'story',
                'chapter',
                'excerpt',
                'dialogue',
                'journal',
                'letter',
                'report',
                'fictional_document',
                'au_scenario',
                'poetry',
                'miscellaneous'
            )
        ),

    genre TEXT,

    series_notes TEXT,

    content_status TEXT NOT NULL DEFAULT 'in_progress'
        CHECK (
            content_status IN (
                'in_progress',
                'complete',
                'on_hold',
                'abandoned'
            )
        ),

    reader_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(reader_settings_json)),

    warning_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(warning_settings_json)),

    publishing_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(publishing_settings_json))
);

CREATE INDEX idx_literature_works_type
    ON literature_works(writing_type);

CREATE INDEX idx_literature_works_status
    ON literature_works(content_status);


-- ==========================================
-- 2. CHAPTERS
-- ==========================================

CREATE TABLE literature_chapters (
    id TEXT PRIMARY KEY,

    work_id TEXT NOT NULL
        REFERENCES literature_works(record_id) ON DELETE CASCADE,

    chapter_record_id TEXT NOT NULL UNIQUE
        REFERENCES archive_records(id) ON DELETE CASCADE,

    chapter_number TEXT,

    chapter_label TEXT,

    sort_order INTEGER NOT NULL DEFAULT 0,

    is_optional INTEGER NOT NULL DEFAULT 0
        CHECK (is_optional IN (0, 1)),

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    UNIQUE(work_id, sort_order)
);

CREATE INDEX idx_literature_chapters_work
    ON literature_chapters(work_id, sort_order);


-- ==========================================
-- 3. LITERATURE COLLECTIONS
-- ==========================================

CREATE TABLE literature_collections (
    record_id TEXT PRIMARY KEY
        REFERENCES archive_records(id) ON DELETE CASCADE,

    description TEXT,

    introduction_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(introduction_json)),

    layout_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(layout_settings_json)),

    appearance_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(appearance_settings_json)),

    sort_mode TEXT NOT NULL DEFAULT 'manual'
        CHECK (
            sort_mode IN ('manual', 'alphabetical_asc', 'alphabetical_desc')
        )
);

CREATE INDEX idx_literature_collections_sort
    ON literature_collections(sort_mode);


-- ==========================================
-- 4. COLLECTION ITEMS
-- ==========================================

CREATE TABLE literature_collection_items (
    id TEXT PRIMARY KEY,

    collection_id TEXT NOT NULL
        REFERENCES literature_collections(record_id) ON DELETE CASCADE,

    work_id TEXT NOT NULL
        REFERENCES literature_works(record_id) ON DELETE CASCADE,

    sort_order INTEGER NOT NULL DEFAULT 0,

    display_title TEXT,

    display_description TEXT,

    introduction_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(introduction_json)),

    display_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(display_settings_json)),

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    UNIQUE(collection_id, work_id),
    UNIQUE(collection_id, sort_order)
);

CREATE INDEX idx_literature_collection_items_collection
    ON literature_collection_items(collection_id, sort_order);

CREATE INDEX idx_literature_collection_items_work
    ON literature_collection_items(work_id);


-- ==========================================
-- 5. LITERATURE SERIES
-- ==========================================

CREATE TABLE literature_series (
    record_id TEXT PRIMARY KEY
        REFERENCES archive_records(id) ON DELETE CASCADE,

    description TEXT,

    introduction_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(introduction_json)),

    appearance_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(appearance_settings_json)),

    series_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(series_settings_json))
);


-- ==========================================
-- 6. SERIES ITEMS
-- ==========================================

CREATE TABLE literature_series_items (
    id TEXT PRIMARY KEY,

    series_id TEXT NOT NULL
        REFERENCES literature_series(record_id) ON DELETE CASCADE,

    work_id TEXT NOT NULL
        REFERENCES literature_works(record_id) ON DELETE CASCADE,

    sort_order INTEGER NOT NULL DEFAULT 0,

    display_title TEXT,

    display_description TEXT,

    introduction_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(introduction_json)),

    display_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(display_settings_json)),

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    UNIQUE(series_id, work_id),
    UNIQUE(series_id, sort_order)
);

CREATE INDEX idx_literature_series_items_series
    ON literature_series_items(series_id, sort_order);

CREATE INDEX idx_literature_series_items_work
    ON literature_series_items(work_id);


-- ==========================================
-- 7. SUPPLEMENTARY LITERATURE MATERIAL
-- ==========================================

CREATE TABLE literature_supplements (
    id TEXT PRIMARY KEY,

    work_id TEXT NOT NULL
        REFERENCES literature_works(record_id) ON DELETE CASCADE,

    chapter_id TEXT
        REFERENCES literature_chapters(id) ON DELETE SET NULL,

    supplement_type TEXT NOT NULL DEFAULT 'author_note'
        CHECK (
            supplement_type IN (
                'author_note',
                'commentary',
                'footnote',
                'annotation',
                'illustration',
                'historical_note',
                'context',
                'playlist',
                'audio',
                'other'
            )
        ),

    placement TEXT NOT NULL DEFAULT 'after'
        CHECK (
            placement IN (
                'before',
                'between',
                'after',
                'standalone'
            )
        ),

    title TEXT,

    content_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(content_json)),

    visibility TEXT NOT NULL DEFAULT 'public'
        CHECK (visibility IN ('private', 'public')),

    is_spoiler INTEGER NOT NULL DEFAULT 0
        CHECK (is_spoiler IN (0, 1)),

    warnings_json TEXT NOT NULL DEFAULT '[]'
        CHECK (json_valid(warnings_json)),

    sort_order INTEGER NOT NULL DEFAULT 0,

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    )
);

CREATE INDEX idx_literature_supplements_work
    ON literature_supplements(work_id, sort_order);

CREATE INDEX idx_literature_supplements_chapter
    ON literature_supplements(chapter_id);


-- ==========================================
-- 8. READER PRESENTATION SETTINGS
-- ==========================================

CREATE TABLE literature_reader_settings (
    work_id TEXT PRIMARY KEY
        REFERENCES literature_works(record_id) ON DELETE CASCADE,

    default_mode TEXT NOT NULL DEFAULT 'decorated'
        CHECK (
            default_mode IN ('decorated', 'plain')
        ),

    decorated_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(decorated_settings_json)),

    plain_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(plain_settings_json)),

    navigation_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(navigation_settings_json)),

    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    )
);

