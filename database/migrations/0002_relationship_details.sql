
CREATE TABLE relationship_details (
  record_link_id TEXT PRIMARY KEY
    REFERENCES record_links(id) ON DELETE CASCADE,

  universe_id TEXT NOT NULL
    REFERENCES universes(record_id) ON DELETE CASCADE,

  relationship_category TEXT NOT NULL DEFAULT 'other'
    CHECK (
      relationship_category IN (
        'family',
        'romantic',
        'friendship',
        'conflict',
        'professional',
        'other',
        'custom'
      )
    ),

  custom_category TEXT,

  emotional_status TEXT,

  intensity INTEGER
    CHECK (
      intensity IS NULL OR
      (intensity >= 1 AND intensity <= 5)
    ),

  description TEXT,

  history_json TEXT NOT NULL DEFAULT '[]'
    CHECK (json_valid(history_json)),

  custom_fields_json TEXT NOT NULL DEFAULT '{}'
    CHECK (json_valid(custom_fields_json)),

  created_at TEXT NOT NULL DEFAULT (
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  ),

  updated_at TEXT NOT NULL DEFAULT (
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  )
);

CREATE INDEX idx_relationship_details_universe
  ON relationship_details(universe_id);

CREATE INDEX idx_relationship_details_category
  ON relationship_details(relationship_category);
