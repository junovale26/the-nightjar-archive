
-- ============================================================
-- THE NIGHTJAR ARCHIVE
-- Migration 0009: Site Settings, Navigation & Public Pages
-- ============================================================

-- ------------------------------------------------------------
-- 1. GLOBAL SITE SETTINGS
-- General configuration stored as structured JSON values.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_settings (
  id TEXT PRIMARY KEY,

  setting_key TEXT NOT NULL UNIQUE,

  setting_value_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(setting_value_json)),

  description TEXT,

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Initial global defaults.

INSERT OR IGNORE INTO site_settings
(id, setting_key, setting_value_json, description)
VALUES
(
  'site_name',
  'site_name',
  '"The Nightjar Archive"',
  'The public name of the archive.'
),
(
  'site_description',
  'site_description',
  '"A collection of fictional characters, stories and universes."',
  'The public description of the archive.'
),
(
  'site_language',
  'site_language',
  '"en"',
  'The default public language.'
),
(
  'site_timezone',
  'site_timezone',
  '"Europe/London"',
  'The archive display timezone.'
),
(
  'site_theme',
  'site_theme',
  '"botanical_sage"',
  'The default site theme.'
);

-- ------------------------------------------------------------
-- 2. PUBLIC SITE PAGES
-- Public pages can have independently configurable content,
-- presentation, visibility and publishing status.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_pages (
  id TEXT PRIMARY KEY,

  page_key TEXT NOT NULL UNIQUE,

  slug TEXT NOT NULL UNIQUE,

  title TEXT NOT NULL,

  page_type TEXT NOT NULL DEFAULT 'custom'
    CHECK (page_type IN (
      'home',
      'universes',
      'literature',
      'gallery',
      'contact',
      'custom',
      'system'
    )),

  description TEXT,

  publication_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN (
      'draft',
      'ready',
      'published',
      'archived'
    )),

  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN (
      'private',
      'unlisted',
      'public'
    )),

  content_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(content_json)),

  presentation_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(presentation_json)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_site_pages_type
ON site_pages(page_type);

CREATE INDEX IF NOT EXISTS idx_site_pages_publication
ON site_pages(publication_status, visibility);

-- ------------------------------------------------------------
-- 3. SITE PAGE SECTION PLACEMENTS
-- Reuses page sections from the design system.
-- A section can appear on multiple public pages.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_page_sections (
  id TEXT PRIMARY KEY,

  page_id TEXT NOT NULL
    REFERENCES site_pages(id) ON DELETE CASCADE,

  section_id TEXT NOT NULL
    REFERENCES page_sections(id) ON DELETE CASCADE,

  sort_order INTEGER NOT NULL DEFAULT 0,

  is_visible INTEGER NOT NULL DEFAULT 1
    CHECK (is_visible IN (0, 1)),

  presentation_overrides_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(presentation_overrides_json)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_site_page_sections_page
ON site_page_sections(page_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_site_page_sections_section
ON site_page_sections(section_id);

-- ------------------------------------------------------------
-- 4. NAVIGATION MENUS
-- Allows multiple independently configurable menus.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_navigation_menus (
  id TEXT PRIMARY KEY,

  menu_key TEXT NOT NULL UNIQUE,

  title TEXT NOT NULL,

  location TEXT NOT NULL DEFAULT 'header'
    CHECK (location IN (
      'header',
      'footer',
      'sidebar',
      'mobile',
      'custom'
    )),

  is_visible INTEGER NOT NULL DEFAULT 1
    CHECK (is_visible IN (0, 1)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- 5. NAVIGATION ITEMS
-- Items can point to pages, archive records, external links
-- or specific page anchors.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_navigation_items (
  id TEXT PRIMARY KEY,

  menu_id TEXT NOT NULL
    REFERENCES site_navigation_menus(id) ON DELETE CASCADE,

  parent_item_id TEXT
    REFERENCES site_navigation_items(id) ON DELETE CASCADE,

  label TEXT NOT NULL,

  target_type TEXT NOT NULL DEFAULT 'page'
    CHECK (target_type IN (
      'page',
      'record',
      'external',
      'anchor'
    )),

  page_id TEXT
    REFERENCES site_pages(id) ON DELETE SET NULL,

  target_record_id TEXT
    REFERENCES archive_records(id) ON DELETE SET NULL,

  external_url TEXT,

  anchor TEXT,

  sort_order INTEGER NOT NULL DEFAULT 0,

  is_visible INTEGER NOT NULL DEFAULT 1
    CHECK (is_visible IN (0, 1)),

  open_in_new_tab INTEGER NOT NULL DEFAULT 0
    CHECK (open_in_new_tab IN (0, 1)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CHECK (
    (target_type = 'page'
      AND page_id IS NOT NULL
      AND target_record_id IS NULL
      AND external_url IS NULL
      AND anchor IS NULL)
    OR
    (target_type = 'record'
      AND page_id IS NULL
      AND target_record_id IS NOT NULL
      AND external_url IS NULL
      AND anchor IS NULL)
    OR
    (target_type = 'external'
      AND page_id IS NULL
      AND target_record_id IS NULL
      AND external_url IS NOT NULL
      AND anchor IS NULL)
    OR
    (target_type = 'anchor'
      AND page_id IS NULL
      AND target_record_id IS NULL
      AND external_url IS NULL
      AND anchor IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_navigation_items_menu
ON site_navigation_items(menu_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_navigation_items_parent
ON site_navigation_items(parent_item_id);

CREATE INDEX IF NOT EXISTS idx_navigation_items_page
ON site_navigation_items(page_id);

CREATE INDEX IF NOT EXISTS idx_navigation_items_record
ON site_navigation_items(target_record_id);

-- ------------------------------------------------------------
-- 6. FOOTER SETTINGS
-- Shared footer configuration for public pages.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_footer_settings (
  id TEXT PRIMARY KEY,

  is_visible INTEGER NOT NULL DEFAULT 1
    CHECK (is_visible IN (0, 1)),

  content_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(content_json)),

  presentation_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(presentation_json)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO site_footer_settings (id)
VALUES ('global');

-- ------------------------------------------------------------
-- 7. SOCIAL LINKS
-- Configurable external social and community links.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_social_links (
  id TEXT PRIMARY KEY,

  platform TEXT NOT NULL DEFAULT 'custom',

  label TEXT NOT NULL,

  url TEXT NOT NULL,

  icon TEXT,

  sort_order INTEGER NOT NULL DEFAULT 0,

  is_visible INTEGER NOT NULL DEFAULT 1
    CHECK (is_visible IN (0, 1)),

  open_in_new_tab INTEGER NOT NULL DEFAULT 1
    CHECK (open_in_new_tab IN (0, 1)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_site_social_links_order
ON site_social_links(sort_order);

-- ------------------------------------------------------------
-- 8. CONTACT PAGE SETTINGS
-- Stores the invitation and visitor submission preferences.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_contact_settings (
  id TEXT PRIMARY KEY,

  introduction TEXT,

  artwork_invitation TEXT,

  submission_instructions TEXT,

  permission_required INTEGER NOT NULL DEFAULT 1
    CHECK (permission_required IN (0, 1)),

  credit_required INTEGER NOT NULL DEFAULT 1
    CHECK (credit_required IN (0, 1)),

  contact_content_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(contact_content_json)),

  presentation_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(presentation_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO site_contact_settings (id)
VALUES ('global');

-- ------------------------------------------------------------
-- 9. GLOBAL LAYOUT SETTINGS
-- Controls the central site width and surrounding desktop area.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_layout_settings (
  id TEXT PRIMARY KEY,

  layout_mode TEXT NOT NULL DEFAULT 'centred'
    CHECK (layout_mode IN (
      'centred',
      'full_width',
      'custom'
    )),

  central_width TEXT NOT NULL DEFAULT 'mobile_proportioned',

  desktop_background_type TEXT NOT NULL DEFAULT 'colour'
    CHECK (desktop_background_type IN (
      'colour',
      'image',
      'texture',
      'pattern',
      'custom'
    )),

  desktop_background_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(desktop_background_json)),

  side_decorations_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(side_decorations_json)),

  mobile_layout_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(mobile_layout_json)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO site_layout_settings (id)
VALUES ('global');

-- ------------------------------------------------------------
-- 10. SITE EXPERIENCE SETTINGS
-- Loading screens, transitions and scrolling behaviour.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_experience_settings (
  id TEXT PRIMARY KEY,

  loading_screen_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (loading_screen_enabled IN (0, 1)),

  loading_screen_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(loading_screen_json)),

  page_transition_mode TEXT NOT NULL DEFAULT 'immediate'
    CHECK (page_transition_mode IN (
      'immediate',
      'custom',
      'none'
    )),

  page_transition_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(page_transition_json)),

  reading_progress_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (reading_progress_enabled IN (0, 1)),

  back_to_top_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (back_to_top_enabled IN (0, 1)),

  sticky_navigation_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (sticky_navigation_enabled IN (0, 1)),

  settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(settings_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO site_experience_settings (id)
VALUES ('global');

-- ------------------------------------------------------------
-- 11. ACCESSIBILITY SETTINGS
-- Global defaults, with individual visitor preferences
-- handled separately by the frontend.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_accessibility_settings (
  id TEXT PRIMARY KEY,

  reduced_motion_respected INTEGER NOT NULL DEFAULT 1
    CHECK (reduced_motion_respected IN (0, 1)),

  plain_text_mode_available INTEGER NOT NULL DEFAULT 1
    CHECK (plain_text_mode_available IN (0, 1)),

  keyboard_navigation_enabled INTEGER NOT NULL DEFAULT 1
    CHECK (keyboard_navigation_enabled IN (0, 1)),

  accessibility_settings_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(accessibility_settings_json)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO site_accessibility_settings (id)
VALUES ('global');

-- ------------------------------------------------------------
-- 12. PAGE APPEARANCE OVERRIDES
-- Allows a page to override global presentation settings
-- without changing the original global configuration.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS site_page_appearance (
  page_id TEXT PRIMARY KEY
    REFERENCES site_pages(id) ON DELETE CASCADE,

  theme_id TEXT
    REFERENCES design_themes(id) ON DELETE SET NULL,

  palette_id TEXT
    REFERENCES design_palettes(id) ON DELETE SET NULL,

  typography_id TEXT
    REFERENCES design_typography(id) ON DELETE SET NULL,

  layout_id TEXT
    REFERENCES design_layouts(id) ON DELETE SET NULL,

  appearance_overrides_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(appearance_overrides_json)),

  inherit_global_settings INTEGER NOT NULL DEFAULT 1
    CHECK (inherit_global_settings IN (0, 1)),

  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- END OF MIGRATION 0009
-- ------------------------------------------------------------
