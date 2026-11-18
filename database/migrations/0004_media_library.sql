
-- The Nightjar Archive
-- Migration 0004: Media Library and Gallery

-- ==========================================
-- 1. CENTRAL MEDIA ASSETS
-- ==========================================

CREATE TABLE media_assets (
    id TEXT PRIMARY KEY,

    original_filename TEXT NOT NULL,
    display_name TEXT,

    mime_type TEXT NOT NULL,
    file_extension TEXT,

    storage_provider TEXT NOT NULL DEFAULT 'cloudflare_r2',
    storage_bucket TEXT NOT NULL,
    storage_key TEXT NOT NULL,

    file_size_bytes INTEGER NOT NULL
        CHECK (file_size_bytes >= 0),

    width INTEGER,
    height INTEGER,

    checksum TEXT,

    asset_type TEXT NOT NULL DEFAULT 'image'
        CHECK (
            asset_type IN (
                'image',
                'audio',
                'video',
                'document',
                'other'
            )
        ),

    processing_status TEXT NOT NULL DEFAULT 'ready'
        CHECK (
            processing_status IN (
                'pending',
                'processing',
                'ready',
                'failed'
            )
        ),

    alt_text TEXT,
    default_caption TEXT,
    credit TEXT,
    source TEXT,

    metadata_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(metadata_json)),

    visibility TEXT NOT NULL DEFAULT 'private'
        CHECK (
            visibility IN ('private', 'unlisted', 'public')
        ),

    is_spoiler INTEGER NOT NULL DEFAULT 0
        CHECK (is_spoiler IN (0, 1)),

    warnings_json TEXT NOT NULL DEFAULT '[]'
        CHECK (json_valid(warnings_json)),

    uploaded_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    UNIQUE(storage_bucket, storage_key)
);

CREATE INDEX idx_media_assets_type
    ON media_assets(asset_type);

CREATE INDEX idx_media_assets_visibility
    ON media_assets(visibility);

CREATE INDEX idx_media_assets_processing
    ON media_assets(processing_status);

CREATE INDEX idx_media_assets_filename
    ON media_assets(original_filename);


-- ==========================================
-- 2. MEDIA FILE VARIANTS
-- ==========================================

CREATE TABLE media_variants (
    id TEXT PRIMARY KEY,

    asset_id TEXT NOT NULL
        REFERENCES media_assets(id) ON DELETE CASCADE,

    variant_type TEXT NOT NULL,

    storage_bucket TEXT NOT NULL,
    storage_key TEXT NOT NULL,

    mime_type TEXT,
    file_size_bytes INTEGER
        CHECK (
            file_size_bytes IS NULL
            OR file_size_bytes >= 0
        ),

    width INTEGER,
    height INTEGER,

    metadata_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(metadata_json)),

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    UNIQUE(asset_id, variant_type),
    UNIQUE(storage_bucket, storage_key)
);

CREATE INDEX idx_media_variants_asset
    ON media_variants(asset_id);


-- ==========================================
-- 3. MEDIA FOLDERS
-- ==========================================

CREATE TABLE media_folders (
    id TEXT PRIMARY KEY,

    name TEXT NOT NULL,

    parent_folder_id TEXT
        REFERENCES media_folders(id) ON DELETE SET NULL,

    description TEXT,

    sort_order INTEGER NOT NULL DEFAULT 0,

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    CHECK (
        parent_folder_id IS NULL
        OR parent_folder_id <> id
    )
);

CREATE INDEX idx_media_folders_parent
    ON media_folders(parent_folder_id);


-- ==========================================
-- 4. ASSET FOLDER PLACEMENTS
-- ==========================================

CREATE TABLE media_folder_items (
    folder_id TEXT NOT NULL
        REFERENCES media_folders(id) ON DELETE CASCADE,

    asset_id TEXT NOT NULL
        REFERENCES media_assets(id) ON DELETE CASCADE,

    sort_order INTEGER NOT NULL DEFAULT 0,

    added_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    PRIMARY KEY(folder_id, asset_id)
);

CREATE INDEX idx_media_folder_items_asset
    ON media_folder_items(asset_id);


-- ==========================================
-- 5. MEDIA TAGS
-- ==========================================

CREATE TABLE media_tags (
    id TEXT PRIMARY KEY,

    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,

    color TEXT,
    description TEXT,

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    UNIQUE(normalized_name)
);

CREATE TABLE media_asset_tags (
    asset_id TEXT NOT NULL
        REFERENCES media_assets(id) ON DELETE CASCADE,

    tag_id TEXT NOT NULL
        REFERENCES media_tags(id) ON DELETE CASCADE,

    PRIMARY KEY(asset_id, tag_id)
);

CREATE INDEX idx_media_asset_tags_tag
    ON media_asset_tags(tag_id);


-- ==========================================
-- 6. REUSABLE RECORD ASSOCIATIONS
-- ==========================================

CREATE TABLE media_asset_links (
    id TEXT PRIMARY KEY,

    asset_id TEXT NOT NULL
        REFERENCES media_assets(id) ON DELETE CASCADE,

    record_id TEXT NOT NULL
        REFERENCES archive_records(id) ON DELETE CASCADE,

    association_type TEXT NOT NULL DEFAULT 'general',

    display_name TEXT,
    caption TEXT,
    alt_text TEXT,

    focal_x REAL
        CHECK (
            focal_x IS NULL
            OR (focal_x >= 0 AND focal_x <= 1)
        ),

    focal_y REAL
        CHECK (
            focal_y IS NULL
            OR (focal_y >= 0 AND focal_y <= 1)
        ),

    crop_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(crop_settings_json)),

    sort_order INTEGER NOT NULL DEFAULT 0,

    visibility TEXT NOT NULL DEFAULT 'public'
        CHECK (
            visibility IN ('private', 'public')
        ),

    is_spoiler INTEGER NOT NULL DEFAULT 0
        CHECK (is_spoiler IN (0, 1)),

    warnings_json TEXT NOT NULL DEFAULT '[]'
        CHECK (json_valid(warnings_json)),

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    UNIQUE(asset_id, record_id, association_type)
);

CREATE INDEX idx_media_asset_links_asset
    ON media_asset_links(asset_id);

CREATE INDEX idx_media_asset_links_record
    ON media_asset_links(record_id, sort_order);


-- ==========================================
-- 7. INDIVIDUAL GALLERIES
-- ==========================================

CREATE TABLE media_galleries (
    id TEXT PRIMARY KEY,

    owner_record_id TEXT NOT NULL
        REFERENCES archive_records(id) ON DELETE CASCADE,

    title TEXT NOT NULL,

    description TEXT,

    gallery_type TEXT NOT NULL DEFAULT 'general',

    sort_order INTEGER NOT NULL DEFAULT 0,

    layout_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(layout_settings_json)),

    appearance_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(appearance_settings_json)),

    visibility TEXT NOT NULL DEFAULT 'public'
        CHECK (
            visibility IN ('private', 'unlisted', 'public')
        ),

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    )
);

CREATE INDEX idx_media_galleries_owner
    ON media_galleries(owner_record_id, sort_order);

CREATE INDEX idx_media_galleries_type
    ON media_galleries(gallery_type);


-- ==========================================
-- 8. GALLERY ITEMS
-- ==========================================

CREATE TABLE media_gallery_items (
    id TEXT PRIMARY KEY,

    gallery_id TEXT NOT NULL
        REFERENCES media_galleries(id) ON DELETE CASCADE,

    asset_id TEXT NOT NULL
        REFERENCES media_assets(id) ON DELETE CASCADE,

    sort_order INTEGER NOT NULL DEFAULT 0,

    display_name TEXT,
    caption TEXT,
    alt_text TEXT,

    focal_x REAL
        CHECK (
            focal_x IS NULL
            OR (focal_x >= 0 AND focal_x <= 1)
        ),

    focal_y REAL
        CHECK (
            focal_y IS NULL
            OR (focal_y >= 0 AND focal_y <= 1)
        ),

    crop_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(crop_settings_json)),

    visibility TEXT NOT NULL DEFAULT 'public'
        CHECK (
            visibility IN ('private', 'public')
        ),

    is_spoiler INTEGER NOT NULL DEFAULT 0
        CHECK (is_spoiler IN (0, 1)),

    warnings_json TEXT NOT NULL DEFAULT '[]'
        CHECK (json_valid(warnings_json)),

    created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    UNIQUE(gallery_id, asset_id),
    UNIQUE(gallery_id, sort_order)
);

CREATE INDEX idx_media_gallery_items_gallery
    ON media_gallery_items(gallery_id, sort_order);

CREATE INDEX idx_media_gallery_items_asset
    ON media_gallery_items(asset_id);


-- ==========================================
-- 9. CENTRAL GALLERY SETTINGS
-- ==========================================

CREATE TABLE media_library_settings (
    id TEXT PRIMARY KEY DEFAULT 'default',

    landing_page_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(landing_page_settings_json)),

    default_layout_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(default_layout_settings_json)),

    selection_settings_json TEXT NOT NULL DEFAULT '{}'
        CHECK (json_valid(selection_settings_json)),

    updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ),

    CHECK (id = 'default')
);
