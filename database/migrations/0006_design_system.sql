
-- ============================================================
-- THE NIGHTJAR ARCHIVE
-- Migration 0006: Design System, Themes & Templates
-- ============================================================

-- ------------------------------------------------------------
-- 1. DESIGN COLLECTIONS
-- Reusable collections of design resources.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS design_collections (
  id TEXT PRIMARY KEY,

  title TEXT NOT NULL,
  description TEXT,

  collection_type TEXT NOT NULL DEFAULT 'mixed'
    CHECK (collection_type IN (
      'theme',
      'palette',
      'typography',
      'layout',
      'decorations',
      'mixed'
    )),

  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN (
      'private',
      'unlisted',
      'public'
    )),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  sort_order INTEGER NOT NULL DEFAULT 0,

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_design_collections_type
ON design_collections(collection_type, sort_order);

-- ------------------------------------------------------------
-- 2. DESIGN THEMES
-- Themes define reusable visual appearances.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS design_themes (
  id TEXT PRIMARY KEY,

  title TEXT NOT NULL,
  description TEXT,

  theme_type TEXT NOT NULL DEFAULT 'custom'
    CHECK (theme_type IN (
      'global',
      'universe',
      'character',
      'literature',
      'gallery',
      'custom'
    )),

  collection_id TEXT
    REFERENCES design_collections(id)
    ON DELETE SET NULL,

  parent_theme_id TEXT
    REFERENCES design_themes(id)
    ON DELETE SET NULL,

  is_default INTEGER NOT NULL DEFAULT 0
    CHECK (is_default IN (0, 1)),

  is_system INTEGER NOT NULL DEFAULT 0
    CHECK (is_system IN (0, 1)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_design_themes_collection
ON design_themes(collection_id);

CREATE INDEX IF NOT EXISTS idx_design_themes_type
ON design_themes(theme_type);

-- ------------------------------------------------------------
-- 3. DESIGN PALETTES
-- Reusable colour schemes.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS design_palettes (
  id TEXT PRIMARY KEY,

  title TEXT NOT NULL,
  description TEXT,

  collection_id TEXT
    REFERENCES design_collections(id)
    ON DELETE SET NULL,

  colours_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(colours_json)),

  is_system INTEGER NOT NULL DEFAULT 0
    CHECK (is_system IN (0, 1)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_design_palettes_collection
ON design_palettes(collection_id);

-- ------------------------------------------------------------
-- 4. TYPOGRAPHY COLLECTIONS
-- Reusable font combinations and typography settings.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS design_typography (
  id TEXT PRIMARY KEY,

  title TEXT NOT NULL,
  description TEXT,

  collection_id TEXT
    REFERENCES design_collections(id)
    ON DELETE SET NULL,

  heading_font TEXT,
  body_font TEXT,
  decorative_font TEXT,

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  is_system INTEGER NOT NULL DEFAULT 0
    CHECK (is_system IN (0, 1)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_design_typography_collection
ON design_typography(collection_id);

-- ------------------------------------------------------------
-- 5. LAYOUT PRESETS
-- Reusable arrangements for different content types.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS design_layouts (
  id TEXT PRIMARY KEY,

  title TEXT NOT NULL,
  description TEXT,

  layout_type TEXT NOT NULL DEFAULT 'custom'
    CHECK (layout_type IN (
      'homepage',
      'universe',
      'character',
      'literature',
      'gallery',
      'worldbuilding',
      'timeline',
      'relationship',
      'custom'
    )),

  collection_id TEXT
    REFERENCES design_collections(id)
    ON DELETE SET NULL,

  layout_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(layout_json)),

  is_system INTEGER NOT NULL DEFAULT 0
    CHECK (is_system IN (0, 1)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_design_layouts_type
ON design_layouts(layout_type);

CREATE INDEX IF NOT EXISTS idx_design_layouts_collection
ON design_layouts(collection_id);

-- ------------------------------------------------------------
-- 6. DECORATIVE ASSET DEFINITIONS
-- References reusable media-library assets.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS design_decorations (
  id TEXT PRIMARY KEY,

  title TEXT NOT NULL,
  description TEXT,

  asset_id TEXT
    REFERENCES media_assets(id)
    ON DELETE SET NULL,

  decoration_type TEXT NOT NULL DEFAULT 'other'
    CHECK (decoration_type IN (
      'flower',
      'leaf',
      'moth',
      'insect',
      'bird',
      'stamp',
      'seal',
      'divider',
      'frame',
      'texture',
      'paper',
      'handwriting',
      'arrow',
      'ornament',
      'other'
    )),

  collection_id TEXT
    REFERENCES design_collections(id)
    ON DELETE SET NULL,

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN (
      'private',
      'unlisted',
      'public'
    )),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_design_decorations_type
ON design_decorations(decoration_type);

CREATE INDEX IF NOT EXISTS idx_design_decorations_collection
ON design_decorations(collection_id);

CREATE INDEX IF NOT EXISTS idx_design_decorations_asset
ON design_decorations(asset_id);

-- ------------------------------------------------------------
-- 7. PAGE SECTIONS
-- Reusable configurable sections for public pages.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS page_sections (
  id TEXT PRIMARY KEY,

  title TEXT NOT NULL,
  description TEXT,

  section_type TEXT NOT NULL DEFAULT 'custom',

  content_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(content_json)),

  presentation_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(presentation_json)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN (
      'private',
      'unlisted',
      'public'
    )),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_page_sections_type
ON page_sections(section_type);

-- ------------------------------------------------------------
-- 8. PAGE SECTION PLACEMENTS
-- Allows one reusable section to appear in multiple places.
-- Each placement can have its own presentation overrides.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS page_section_placements (
  id TEXT PRIMARY KEY,

  section_id TEXT NOT NULL
    REFERENCES page_sections(id)
    ON DELETE CASCADE,

  owner_record_id TEXT NOT NULL
    REFERENCES archive_records(id)
    ON DELETE CASCADE,

  placement_key TEXT,

  sort_order INTEGER NOT NULL DEFAULT 0,

  presentation_overrides_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(presentation_overrides_json)),

  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN (
      'private',
      'unlisted',
      'public'
    )),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_page_section_placements_owner
ON page_section_placements(owner_record_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_page_section_placements_section
ON page_section_placements(section_id);

-- ------------------------------------------------------------
-- 9. REUSABLE TEMPLATES
-- Templates can be used for characters, universes, stories,
-- locations, factions and other record types.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS archive_templates (
  id TEXT PRIMARY KEY,

  title TEXT NOT NULL,
  description TEXT,

  template_type TEXT NOT NULL DEFAULT 'custom'
    CHECK (template_type IN (
      'universe',
      'character',
      'literature',
      'location',
      'faction',
      'organisation',
      'event',
      'timeline',
      'relationship',
      'gallery',
      'custom'
    )),

  category TEXT,

  template_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(template_json)),

  appearance_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(appearance_json)),

  is_system INTEGER NOT NULL DEFAULT 0
    CHECK (is_system IN (0, 1)),

  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN (
      'private',
      'unlisted',
      'public'
    )),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_archive_templates_type
ON archive_templates(template_type);

CREATE INDEX IF NOT EXISTS idx_archive_templates_category
ON archive_templates(category);

-- ------------------------------------------------------------
-- 10. DESIGN ASSIGNMENTS
-- Associates themes, palettes, typography and layouts
-- with individual archive records.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS design_assignments (
  id TEXT PRIMARY KEY,

  owner_record_id TEXT NOT NULL
    REFERENCES archive_records(id)
    ON DELETE CASCADE,

  theme_id TEXT
    REFERENCES design_themes(id)
    ON DELETE SET NULL,

  palette_id TEXT
    REFERENCES design_palettes(id)
    ON DELETE SET NULL,

  typography_id TEXT
    REFERENCES design_typography(id)
    ON DELETE SET NULL,

  layout_id TEXT
    REFERENCES design_layouts(id)
    ON DELETE SET NULL,

  overrides_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(overrides_json)),

  inheritance_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (inheritance_enabled IN (0, 1)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  UNIQUE(owner_record_id)
);

CREATE INDEX IF NOT EXISTS idx_design_assignments_theme
ON design_assignments(theme_id);

-- ------------------------------------------------------------
-- 11. DESIGN SETTINGS
-- Global appearance and reusable site-wide configuration.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS design_settings (
  id TEXT PRIMARY KEY,

  setting_key TEXT NOT NULL UNIQUE,

  setting_value_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(setting_value_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- END OF MIGRATION 0006
-- ------------------------------------------------------------
