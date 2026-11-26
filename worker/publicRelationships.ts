
interface PublicRelationshipsEnv {
  DB: D1Database;
}

interface PublicRelationshipNode {
  id: string;
  character_id: string;
  name: string;
  slug: string | null;
  version_name: string | null;
  summary: string | null;
  profile_picture_url: string | null;
}

interface PublicRelationshipStrand {
  id: string;
  relationship_type: string;
  custom_label: string | null;
  color: string | null;
  intensity: number | null;
  status: string;
  description: string | null;
  sort_order: number;
}

interface PublicRelationshipPerspective {
  id: string;
  perspective_character_version_id: string;
  other_character_version_id: string;
  perspective_mode: string;
  strands: PublicRelationshipStrand[];
}

interface PublicRelationshipEdge {
  id: string;
  title: string | null;
  character_a_version_id: string;
  character_b_version_id: string;
  perspectives: PublicRelationshipPerspective[];
}

function parseAppearancePicture(value: string): string | null {
  try {
    const appearance = JSON.parse(value) as Record<string, unknown>;
    const picture =
      appearance.profile_picture_url ??
      appearance.profilePictureUrl;

    if (
      typeof picture === "string" &&
      /^https?:\/\//i.test(picture)
    ) {
      return picture;
    }
  } catch {
    // Invalid appearance data simply means no portrait.
  }

  return null;
}

export async function handlePublicRelationships(
  request: Request,
  env: PublicRelationshipsEnv,
  universeSlug: string,
): Promise<Response> {
  if (request.method !== "GET") {
    return Response.json(
      { status: "error", message: "Method not allowed." },
      { status: 405 },
    );
  }

  const universe = await env.DB.prepare(`
    SELECT ar.id, ar.title, ar.slug
    FROM archive_records ar
    INNER JOIN universes u ON u.record_id = ar.id
    WHERE ar.slug = ?
      AND ar.record_type = 'universe'
      AND ar.status = 'published'
      AND ar.visibility = 'public'
    LIMIT 1
  `).bind(universeSlug).first<{
    id: string;
    title: string;
    slug: string;
  }>();

  if (!universe) {
    return Response.json(
      { status: "error", message: "Universe not found." },
      { status: 404 },
    );
  }

  // Only include character versions whose own records AND
  // canonical character records are both published and public.
  const characterResult = await env.DB.prepare(`
    SELECT
      cv.record_id AS id,
      cv.character_id,
      cv.version_name,
      cv.summary,
      cv.appearance_json,
      c.canonical_name AS name,
      car.slug
    FROM character_versions cv
    INNER JOIN archive_records var
      ON var.id = cv.record_id
    INNER JOIN characters c
      ON c.record_id = cv.character_id
    INNER JOIN archive_records car
      ON car.id = c.record_id
    WHERE cv.universe_id = ?
      AND var.record_type = 'character_version'
      AND var.status = 'published'
      AND var.visibility = 'public'
      AND car.record_type = 'character'
      AND car.status = 'published'
      AND car.visibility = 'public'
    ORDER BY c.canonical_name COLLATE NOCASE ASC
  `).bind(universe.id).all<{
    id: string;
    character_id: string;
    version_name: string | null;
    summary: string | null;
    appearance_json: string;
    name: string;
    slug: string | null;
  }>();

  const nodes: PublicRelationshipNode[] =
    characterResult.results.map((character) => ({
      id: character.id,
      character_id: character.character_id,
      name: character.name,
      slug: character.slug,
      version_name: character.version_name,
      summary: character.summary,
      profile_picture_url: parseAppearancePicture(
        character.appearance_json,
      ),
    }));

  // The endpoint requires both connected characters to be
  // public. Only public strands are returned. Connection-level
  // and perspective-level private notes are deliberately omitted.
  const relationshipResult = await env.DB.prepare(`
    SELECT
      rc.id AS connection_id,
      rc.title AS connection_title,
      rc.character_a_version_id,
      rc.character_b_version_id,

      rp.id AS perspective_id,
      rp.perspective_character_version_id,
      rp.other_character_version_id,
      rp.perspective_mode,

      rs.id AS strand_id,
      rs.relationship_type,
      rs.custom_label,
      rs.color,
      rs.intensity,
      rs.status AS strand_status,
      rs.description AS strand_description,
      rs.sort_order AS strand_sort_order

    FROM relationship_connections rc

    INNER JOIN character_versions cva
      ON cva.record_id = rc.character_a_version_id
    INNER JOIN archive_records cvar
      ON cvar.id = cva.record_id
    INNER JOIN characters ca
      ON ca.record_id = cva.character_id
    INNER JOIN archive_records car
      ON car.id = ca.record_id

    INNER JOIN character_versions cvb
      ON cvb.record_id = rc.character_b_version_id
    INNER JOIN archive_records cvbr
      ON cvbr.id = cvb.record_id
    INNER JOIN characters cb
      ON cb.record_id = cvb.character_id
    INNER JOIN archive_records cbr
      ON cbr.id = cb.record_id

    INNER JOIN relationship_perspectives rp
      ON rp.connection_id = rc.id
    INNER JOIN relationship_strands rs
      ON rs.perspective_id = rp.id

    WHERE rc.universe_id = ?

      AND cva.universe_id = ?
      AND cvb.universe_id = ?

      AND cvar.record_type = 'character_version'
      AND cvar.status = 'published'
      AND cvar.visibility = 'public'
      AND car.record_type = 'character'
      AND car.status = 'published'
      AND car.visibility = 'public'

      AND cvbr.record_type = 'character_version'
      AND cvbr.status = 'published'
      AND cvbr.visibility = 'public'
      AND cbr.record_type = 'character'
      AND cbr.status = 'published'
      AND cbr.visibility = 'public'

      AND rs.visibility = 'public'

    ORDER BY
      rc.created_at ASC,
      rp.id ASC,
      rs.sort_order ASC,
      rs.created_at ASC
  `).bind(universe.id, universe.id, universe.id).all<{
    connection_id: string;
    connection_title: string | null;
    character_a_version_id: string;
    character_b_version_id: string;
    perspective_id: string;
    perspective_character_version_id: string;
    other_character_version_id: string;
    perspective_mode: string;
    strand_id: string;
    relationship_type: string;
    custom_label: string | null;
    color: string | null;
    intensity: number | null;
    strand_status: string;
    strand_description: string | null;
    strand_sort_order: number;
  }>();

  const edgeMap = new Map<string, PublicRelationshipEdge>();
  const perspectiveMap = new Map<
    string,
    PublicRelationshipPerspective
  >();

  for (const row of relationshipResult.results) {
    let edge = edgeMap.get(row.connection_id);

    if (!edge) {
      edge = {
        id: row.connection_id,
        title: row.connection_title,
        character_a_version_id: row.character_a_version_id,
        character_b_version_id: row.character_b_version_id,
        perspectives: [],
      };

      edgeMap.set(row.connection_id, edge);
    }

    let perspective = perspectiveMap.get(row.perspective_id);

    if (!perspective) {
      perspective = {
        id: row.perspective_id,
        perspective_character_version_id:
          row.perspective_character_version_id,
        other_character_version_id:
          row.other_character_version_id,
        perspective_mode: row.perspective_mode,
        strands: [],
      };

      perspectiveMap.set(row.perspective_id, perspective);
      edge.perspectives.push(perspective);
    }

    perspective.strands.push({
      id: row.strand_id,
      relationship_type: row.relationship_type,
      custom_label: row.custom_label,
      color: row.color,
      intensity: row.intensity,
      status: row.strand_status,
      description: row.strand_description,
      sort_order: row.strand_sort_order,
    });
  }

  return Response.json(
    {
      status: "online",
      universe: {
        id: universe.id,
        title: universe.title,
        slug: universe.slug,
      },
      nodes,
      relationships: Array.from(edgeMap.values()),
      total_characters: nodes.length,
      total_relationships: edgeMap.size,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=60, s-maxage=60",
      },
    },
  );
}
