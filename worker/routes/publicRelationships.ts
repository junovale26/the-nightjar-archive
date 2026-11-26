
interface Env {
  DB: D1Database;
}

interface PublicRelationshipRow {
  connection_id: string;
  character_a_version_id: string;
  character_a_slug: string;
  character_a_name: string;
  character_a_appearance_json: string;
  character_b_version_id: string;
  character_b_slug: string;
  character_b_name: string;
  character_b_appearance_json: string;
  perspective_id: string;
  perspective_character_version_id: string;
  other_character_version_id: string;
  strand_id: string;
  relationship_type: string;
  custom_label: string | null;
  color: string | null;
  intensity: number | null;
  status: string;
  description: string | null;
  sort_order: number;
}

function errorResponse(message: string, status: number): Response {
  return Response.json(
    { status: "error", message },
    { status },
  );
}

function getPortrait(appearanceJson: string): string | null {
  try {
    const appearance = JSON.parse(appearanceJson);
    const url = appearance?.profile_picture_url;

    if (
      typeof url === "string" &&
      /^https?:\/\//i.test(url)
    ) {
      return url;
    }
  } catch {
    // Invalid appearance data should not prevent the graph loading.
  }

  return null;
}

export async function listPublicRelationships(
  env: Env,
  universeSlug: string,
): Promise<Response> {
  const universe = await env.DB.prepare(`
    SELECT id, title, slug
    FROM archive_records
    WHERE slug = ?
      AND record_type = 'universe'
      AND status = 'published'
      AND visibility = 'public'
    LIMIT 1
  `).bind(universeSlug).first<{
    id: string;
    title: string;
    slug: string;
  }>();

  if (!universe) {
    return errorResponse("Collection not found.", 404);
  }

  const result = await env.DB.prepare(`
    SELECT
      rc.id AS connection_id,
      rc.character_a_version_id,
      a_version_ar.slug AS character_a_slug,
      a_character.canonical_name AS character_a_name,
      a_version.appearance_json AS character_a_appearance_json,

      rc.character_b_version_id,
      b_version_ar.slug AS character_b_slug,
      b_character.canonical_name AS character_b_name,
      b_version.appearance_json AS character_b_appearance_json,

      rp.id AS perspective_id,
      rp.perspective_character_version_id,
      rp.other_character_version_id,

      rs.id AS strand_id,
      rs.relationship_type,
      rs.custom_label,
      rs.color,
      rs.intensity,
      rs.status,
      rs.description,
      rs.sort_order

    FROM relationship_connections rc

    INNER JOIN character_versions a_version
      ON a_version.record_id = rc.character_a_version_id
      AND a_version.universe_id = rc.universe_id

    INNER JOIN archive_records a_version_ar
      ON a_version_ar.id = a_version.record_id
      AND a_version_ar.record_type = 'character_version'
      AND a_version_ar.status = 'published'
      AND a_version_ar.visibility = 'public'

    INNER JOIN archive_records a_character_ar
      ON a_character_ar.id = a_version.character_id
      AND a_character_ar.record_type = 'character'
      AND a_character_ar.status = 'published'
      AND a_character_ar.visibility = 'public'

    INNER JOIN characters a_character
      ON a_character.record_id = a_version.character_id

    INNER JOIN character_versions b_version
      ON b_version.record_id = rc.character_b_version_id
      AND b_version.universe_id = rc.universe_id

    INNER JOIN archive_records b_version_ar
      ON b_version_ar.id = b_version.record_id
      AND b_version_ar.record_type = 'character_version'
      AND b_version_ar.status = 'published'
      AND b_version_ar.visibility = 'public'

    INNER JOIN archive_records b_character_ar
      ON b_character_ar.id = b_version.character_id
      AND b_character_ar.record_type = 'character'
      AND b_character_ar.status = 'published'
      AND b_character_ar.visibility = 'public'

    INNER JOIN characters b_character
      ON b_character.record_id = b_version.character_id

    INNER JOIN relationship_perspectives rp
      ON rp.connection_id = rc.id

    INNER JOIN relationship_strands rs
      ON rs.perspective_id = rp.id
      AND rs.visibility = 'public'

    INNER JOIN archive_records universe_ar
      ON universe_ar.id = rc.universe_id
      AND universe_ar.record_type = 'universe'
      AND universe_ar.status = 'published'
      AND universe_ar.visibility = 'public'

    WHERE rc.universe_id = ?
      AND (
        (
          rp.perspective_character_version_id = rc.character_a_version_id
          AND rp.other_character_version_id = rc.character_b_version_id
        )
        OR
        (
          rp.perspective_character_version_id = rc.character_b_version_id
          AND rp.other_character_version_id = rc.character_a_version_id
        )
      )

    ORDER BY
      rc.created_at ASC,
      rp.id ASC,
      rs.sort_order ASC,
      rs.created_at ASC
  `).bind(universe.id).all<PublicRelationshipRow>();

  const characters = new Map<string, {
    id: string;
    slug: string;
    name: string;
    profile_picture_url: string | null;
  }>();

  const relationships = new Map<string, {
    id: string;
    character_a_version_id: string;
    character_b_version_id: string;
    perspectives: Map<string, {
      id: string;
      perspective_character_version_id: string;
      other_character_version_id: string;
      strands: Array<{
        id: string;
        relationship_type: string;
        custom_label: string | null;
        color: string | null;
        intensity: number | null;
        status: string;
        description: string | null;
        sort_order: number;
      }>;
    }>;
  }>();

  for (const row of result.results) {
    if (!characters.has(row.character_a_version_id)) {
      characters.set(row.character_a_version_id, {
        id: row.character_a_version_id,
        slug: row.character_a_slug,
        name: row.character_a_name,
        profile_picture_url: getPortrait(
          row.character_a_appearance_json,
        ),
      });
    }

    if (!characters.has(row.character_b_version_id)) {
      characters.set(row.character_b_version_id, {
        id: row.character_b_version_id,
        slug: row.character_b_slug,
        name: row.character_b_name,
        profile_picture_url: getPortrait(
          row.character_b_appearance_json,
        ),
      });
    }

    if (!relationships.has(row.connection_id)) {
      relationships.set(row.connection_id, {
        id: row.connection_id,
        character_a_version_id: row.character_a_version_id,
        character_b_version_id: row.character_b_version_id,
        perspectives: new Map(),
      });
    }

    const relationship = relationships.get(row.connection_id)!;

    if (!relationship.perspectives.has(row.perspective_id)) {
      relationship.perspectives.set(row.perspective_id, {
        id: row.perspective_id,
        perspective_character_version_id:
          row.perspective_character_version_id,
        other_character_version_id:
          row.other_character_version_id,
        strands: [],
      });
    }

    relationship.perspectives.get(row.perspective_id)!.strands.push({
      id: row.strand_id,
      relationship_type: row.relationship_type,
      custom_label: row.custom_label,
      color: row.color,
      intensity: row.intensity,
      status: row.status,
      description: row.description,
      sort_order: row.sort_order,
    });
  }

  const publicRelationships = Array.from(relationships.values()).map(
    (relationship) => ({
      ...relationship,
      perspectives: Array.from(relationship.perspectives.values()),
    }),
  );

  return Response.json({
    status: "online",
    universe: {
      id: universe.id,
      title: universe.title,
      slug: universe.slug,
    },
    characters: Array.from(characters.values()),
    relationships: publicRelationships,
    total: publicRelationships.length,
  }, {
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=60",
    },
  });
}
