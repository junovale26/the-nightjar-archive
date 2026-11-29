import { listPublicRelationships } from "./routes/publicRelationships";
import { handleAdminMedia } from "./routes/adminMedia";

interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  BACKUPS: R2Bucket;
}

const ACCESS_ISSUER =
  "https://tiny-silence-7bfe.cloudflareaccess.com";

const ACCESS_AUDIENCE =
  "ef3527c2aa580b66962501a9b3aa0b841ff0249d0925442172a665a99e3b549a";

interface AccessJwk extends JsonWebKey {
  kid?: string;
}

interface AccessJwks {
  keys: AccessJwk[];
}

interface AccessClaims {
  iss?: string;
  aud?: string | string[];
  exp?: number;
  nbf?: number;
  email?: string;
}

interface UniverseRecord {
  id: string;
  record_type: string;
  title: string;
  slug: string | null;
  status: string;
  visibility: string;
  summary: string | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  archived_at: string | null;
  category: string | null;
  description: string | null;
  sort_order: number;
  theme_key: string | null;
  settings_json: string;
}

interface CharacterRecord {
  id: string;
  record_type: string;
  title: string;
  slug: string | null;
  status: string;
  visibility: string;
  summary: string | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  archived_at: string | null;
  canonical_name: string;
  aliases_json: string;
  identity_notes: string | null;
  version_count?: number;
}

interface CharacterVersionRecord {
  id: string;
  record_type: string;
  title: string;
  slug: string | null;
  status: string;
  visibility: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  archived_at: string | null;
  version_name: string | null;
  summary: string | null;
  biography: string | null;
  appearance_json: string;
  dossier_settings_json: string;
  continuity_notes: string | null;
  is_primary: number;
  character_id: string;
  universe_id: string;
  universe_title: string;
  universe_slug: string | null;
}

interface RelationshipStrandRecord {
  id: string;
  perspective_id: string;
  relationship_type: string;
  custom_label: string | null;
  color: string | null;
  intensity: number | null;
  status: string;
  visibility: string;
  description: string | null;
  sort_order: number;
}

interface RelationshipPerspectiveRecord {
  id: string;
  connection_id: string;
  perspective_character_version_id: string;
  other_character_version_id: string;
  perspective_mode: string;
  notes: string | null;
  perspective_character_name: string;
  other_character_name: string;
  strands: RelationshipStrandRecord[];
}

interface RelationshipRecord {
  id: string;
  universe_id: string;
  character_a_version_id: string;
  character_b_version_id: string;
  title: string | null;
  notes: string | null;
  character_a_name: string;
  character_b_name: string;
  perspectives: RelationshipPerspectiveRecord[];
}

interface DependencyCheck {
  label: string;
  sql: string;
}

let cachedAccessKeys: AccessJwk[] | null = null;
let accessKeysCachedAt = 0;

const STATUSES = [
  "draft",
  "ready",
  "published",
  "archived",
] as const;

const VISIBILITIES = [
  "private",
  "unlisted",
  "public",
] as const;

const UNIVERSE_DEPENDENCIES: DependencyCheck[] = [
  { label: "Character versions", sql: "SELECT COUNT(*) AS total FROM character_versions WHERE universe_id = ?" },
  { label: "Worldbuilding entries", sql: "SELECT COUNT(*) AS total FROM worldbuilding_entries WHERE universe_id = ?" },
  { label: "World events", sql: "SELECT COUNT(*) AS total FROM world_events WHERE universe_id = ?" },
  { label: "Timelines", sql: "SELECT COUNT(*) AS total FROM world_timelines WHERE universe_id = ?" },
  { label: "Relationships", sql: "SELECT COUNT(*) AS total FROM relationship_connections WHERE universe_id = ?" },
  { label: "Custom tags", sql: "SELECT COUNT(*) AS total FROM tags WHERE universe_id = ?" },
  { label: "Custom categories", sql: "SELECT COUNT(*) AS total FROM worldbuilding_categories WHERE universe_id = ?" },
  { label: "Custom field definitions", sql: "SELECT COUNT(*) AS total FROM custom_field_definitions WHERE scope_universe_id = ?" },
  { label: "Content warning definitions", sql: "SELECT COUNT(*) AS total FROM content_warning_definitions WHERE universe_id = ?" },
  { label: "Archive references", sql: "SELECT COUNT(*) AS total FROM archive_references WHERE source_record_id = ? OR target_record_id = ?" },
  { label: "Record links", sql: "SELECT COUNT(*) AS total FROM record_links WHERE source_record_id = ? OR target_record_id = ?" },
  { label: "Media galleries", sql: "SELECT COUNT(*) AS total FROM media_galleries WHERE owner_record_id = ?" },
  { label: "Media associations", sql: "SELECT COUNT(*) AS total FROM media_asset_links WHERE record_id = ?" },
  { label: "Design assignments", sql: "SELECT COUNT(*) AS total FROM design_assignments WHERE owner_record_id = ?" },
  { label: "Discovery placements", sql: "SELECT COUNT(*) AS total FROM discovery_section_items WHERE record_id = ?" },
  { label: "Page placements", sql: "SELECT COUNT(*) AS total FROM page_section_placements WHERE owner_record_id = ?" },
  { label: "Search documents", sql: "SELECT COUNT(*) AS total FROM search_documents WHERE record_id = ?" },
  { label: "Search suggestions", sql: "SELECT COUNT(*) AS total FROM search_suggestions WHERE target_record_id = ?" },
  { label: "Community comments", sql: "SELECT COUNT(*) AS total FROM community_comments WHERE record_id = ?" },
  { label: "Community kudos", sql: "SELECT COUNT(*) AS total FROM community_kudos WHERE record_id = ?" },
  { label: "Content blocks", sql: "SELECT COUNT(*) AS total FROM record_blocks WHERE record_id = ?" },
  { label: "Activity log references", sql: "SELECT COUNT(*) AS total FROM admin_activity_log WHERE target_record_id = ?" },
  { label: "Notification references", sql: "SELECT COUNT(*) AS total FROM admin_notifications WHERE target_record_id = ?" },
  { label: "Record revisions", sql: "SELECT COUNT(*) AS total FROM record_revisions WHERE record_id = ?" },
  { label: "Custom field values", sql: "SELECT COUNT(*) AS total FROM custom_field_values WHERE record_id = ?" },
  { label: "Record tags", sql: "SELECT COUNT(*) AS total FROM record_tags WHERE record_id = ?" },
  { label: "Search term links", sql: "SELECT COUNT(*) AS total FROM search_term_links WHERE record_id = ?" },
  { label: "Integrity issue references", sql: "SELECT COUNT(*) AS total FROM integrity_issues WHERE record_id = ? OR related_record_id = ?" },
  { label: "Character records", sql: "SELECT COUNT(*) AS total FROM characters WHERE record_id = ?" },
  { label: "Community blacklist terms", sql: "SELECT COUNT(*) AS total FROM community_blacklist_terms WHERE record_id = ?" },
  { label: "Community kudos settings", sql: "SELECT COUNT(*) AS total FROM community_kudos_settings WHERE record_id = ?" },
  { label: "Content warning assignments", sql: "SELECT COUNT(*) AS total FROM content_warning_assignments WHERE record_id = ?" },
  { label: "Literature chapters", sql: "SELECT COUNT(*) AS total FROM literature_chapters WHERE chapter_record_id = ?" },
  { label: "Literature collections", sql: "SELECT COUNT(*) AS total FROM literature_collections WHERE record_id = ?" },
  { label: "Literature series", sql: "SELECT COUNT(*) AS total FROM literature_series WHERE record_id = ?" },
  { label: "Literature works", sql: "SELECT COUNT(*) AS total FROM literature_works WHERE record_id = ?" },
  { label: "Publication approvals", sql: "SELECT COUNT(*) AS total FROM publication_approvals WHERE record_id = ?" },
  { label: "Publication history", sql: "SELECT COUNT(*) AS total FROM publication_history WHERE record_id = ?" },
  { label: "Record community settings", sql: "SELECT COUNT(*) AS total FROM record_community_settings WHERE record_id = ?" },
  { label: "Record publication settings", sql: "SELECT COUNT(*) AS total FROM record_publication_settings WHERE record_id = ?" },
  { label: "Record publications", sql: "SELECT COUNT(*) AS total FROM record_publications WHERE record_id = ?" },
  { label: "Relationship history", sql: "SELECT COUNT(*) AS total FROM relationship_history rh INNER JOIN relationship_strands rs ON rs.id = rh.strand_id INNER JOIN relationship_perspectives rp ON rp.id = rs.perspective_id INNER JOIN relationship_connections rc ON rc.id = rp.connection_id WHERE rc.universe_id = ?" },
  { label: "Site navigation references", sql: "SELECT COUNT(*) AS total FROM site_navigation_items WHERE target_record_id = ?" },
  { label: "Spoiler reveal regions", sql: "SELECT COUNT(*) AS total FROM spoiler_reveal_regions WHERE record_id = ?" },
  { label: "World event links", sql: "SELECT COUNT(*) AS total FROM world_event_links WHERE related_record_id = ?" },
  { label: "Timeline subject references", sql: "SELECT COUNT(*) AS total FROM world_timelines WHERE subject_record_id = ?" },
  { label: "Worldbuilding aliases", sql: "SELECT COUNT(*) AS total FROM worldbuilding_entry_aliases WHERE entry_record_id = ?" },
  { label: "Character version records", sql: "SELECT COUNT(*) AS total FROM character_versions WHERE record_id = ?" },
  { label: "World event records", sql: "SELECT COUNT(*) AS total FROM world_events WHERE record_id = ?" },
  { label: "Timeline records", sql: "SELECT COUNT(*) AS total FROM world_timelines WHERE record_id = ?" },
  { label: "Worldbuilding entry records", sql: "SELECT COUNT(*) AS total FROM worldbuilding_entries WHERE record_id = ?" },
];

function jsonError(
  message: string,
  status: number,
  extra: Record<string, unknown> = {},
): Response {
  return Response.json(
    { status: "error", message, ...extra },
    { status },
  );
}

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(
    Math.ceil(base64.length / 4) * 4,
    "=",
  );
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

async function getAccessKeys(
  forceRefresh = false,
): Promise<AccessJwk[]> {
  const cacheIsFresh =
    cachedAccessKeys !== null &&
    Date.now() - accessKeysCachedAt < 60 * 60 * 1000;

  if (!forceRefresh && cacheIsFresh) {
    return cachedAccessKeys!;
  }

  const response = await fetch(
    `${ACCESS_ISSUER}/cdn-cgi/access/certs`,
  );

  if (!response.ok) {
    throw new Error("Could not retrieve Access signing keys.");
  }

  const data = await response.json() as AccessJwks;

  if (!Array.isArray(data.keys)) {
    throw new Error("Invalid Access signing keys.");
  }

  cachedAccessKeys = data.keys;
  accessKeysCachedAt = Date.now();

  return data.keys;
}

async function verifyAccessToken(
  request: Request,
): Promise<AccessClaims | null> {
  try {
    const token = request.headers.get(
      "Cf-Access-Jwt-Assertion",
    );

    if (!token) return null;

    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const header = JSON.parse(
      new TextDecoder().decode(decodeBase64Url(parts[0])),
    ) as Record<string, unknown>;

    const claims = JSON.parse(
      new TextDecoder().decode(decodeBase64Url(parts[1])),
    ) as AccessClaims;

    if (header.alg !== "RS256") return null;
    if (typeof header.kid !== "string") return null;
    if (claims.iss !== ACCESS_ISSUER) return null;

    const audience = claims.aud;
    const audienceIsValid =
      audience === ACCESS_AUDIENCE ||
      (
        Array.isArray(audience) &&
        audience.includes(ACCESS_AUDIENCE)
      );

    if (!audienceIsValid) return null;

    const now = Math.floor(Date.now() / 1000);

    if (
      typeof claims.exp !== "number" ||
      claims.exp <= now
    ) return null;

    if (
      typeof claims.nbf === "number" &&
      claims.nbf > now
    ) return null;

    let keys = await getAccessKeys();
    let signingKey = keys.find(
      (key) => key.kid === header.kid,
    );

    if (!signingKey) {
      keys = await getAccessKeys(true);
      signingKey = keys.find(
        (key) => key.kid === header.kid,
      );
    }

    if (!signingKey) return null;

    const publicKey = await crypto.subtle.importKey(
      "jwk",
      signingKey,
      {
        name: "RSASSA-PKCS1-v1_5",
        hash: "SHA-256",
      },
      false,
      ["verify"],
    );

    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      publicKey,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );

    return valid ? claims : null;
  } catch {
    return null;
  }
}

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100) || "record";
}

async function uniqueSlug(
  env: Env,
  requestedSlug: string,
  excludeId?: string,
): Promise<string> {
  const base = slugify(requestedSlug);

  for (let attempt = 1; attempt <= 100; attempt++) {
    const candidate =
      attempt === 1 ? base : `${base}-${attempt}`;

    const query = excludeId
      ? env.DB.prepare(
          "SELECT id FROM archive_records WHERE slug = ? AND id <> ?",
        ).bind(candidate, excludeId)
      : env.DB.prepare(
          "SELECT id FROM archive_records WHERE slug = ?",
        ).bind(candidate);

    const existing = await query.first<{ id: string }>();

    if (!existing) return candidate;
  }

  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

function isValidStatus(
  value: unknown,
): value is typeof STATUSES[number] {
  return typeof value === "string" &&
    STATUSES.includes(value as typeof STATUSES[number]);
}

function isValidVisibility(
  value: unknown,
): value is typeof VISIBILITIES[number] {
  return typeof value === "string" &&
    VISIBILITIES.includes(value as typeof VISIBILITIES[number]);
}

function validatePublication(
  status: string,
  visibility: string,
): string | null {
  if (status === "published" && visibility === "private") {
    return "Published records must be public or unlisted.";
  }

  if (visibility === "public" && status !== "published") {
    return "A public record must have published status.";
  }

  return null;
}

function parseJsonObject(
  value: unknown,
  fallback: Record<string, unknown> = {},
): Record<string, unknown> | null {
  if (value === undefined) return fallback;

  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) return null;

  return value as Record<string, unknown>;
}

function parseAliases(
  value: unknown,
  fallback: string[] = [],
): string[] | null {
  if (value === undefined) return fallback;
  if (!Array.isArray(value)) return null;

  const aliases: string[] = [];

  for (const item of value) {
    if (typeof item !== "string") return null;

    const alias = item.trim();

    if (alias && !aliases.includes(alias)) {
      aliases.push(alias.slice(0, 160));
    }
  }

  return aliases.slice(0, 100);
}

/* =====================================================
   UNIVERSES
===================================================== */

async function getUniverse(
  env: Env,
  id: string,
): Promise<UniverseRecord | null> {
  return env.DB.prepare(`
    SELECT
      ar.id, ar.record_type, ar.title, ar.slug,
      ar.status, ar.visibility, ar.summary,
      ar.created_at, ar.updated_at,
      ar.published_at, ar.archived_at,
      u.category, u.description, u.sort_order,
      u.theme_key, u.settings_json
    FROM archive_records ar
    INNER JOIN universes u ON u.record_id = ar.id
    WHERE ar.id = ? AND ar.record_type = 'universe'
  `).bind(id).first<UniverseRecord>();
}

async function listUniverses(
  request: Request,
  env: Env,
): Promise<Response> {
  const url = new URL(request.url);
  const status = url.searchParams.get("status");
  const search = url.searchParams.get("q")?.trim();

  if (status && !isValidStatus(status)) {
    return jsonError("Invalid status filter.", 400);
  }

  let sql = `
    SELECT
      ar.id, ar.record_type, ar.title, ar.slug,
      ar.status, ar.visibility, ar.summary,
      ar.created_at, ar.updated_at,
      ar.published_at, ar.archived_at,
      u.category, u.description, u.sort_order,
      u.theme_key, u.settings_json
    FROM archive_records ar
    INNER JOIN universes u ON u.record_id = ar.id
    WHERE ar.record_type = 'universe'
  `;

  const params: string[] = [];

  if (status) {
    sql += " AND ar.status = ?";
    params.push(status);
  }

  if (search) {
    sql += " AND (ar.title LIKE ? OR u.description LIKE ?)";
    params.push(`%${search}%`, `%${search}%`);
  }

  sql += " ORDER BY u.sort_order ASC, ar.title COLLATE NOCASE ASC";

  const result = await env.DB.prepare(sql)
    .bind(...params)
    .all<UniverseRecord>();

  return Response.json({
    status: "online",
    universes: result.results,
    total: result.results.length,
  });
}

async function listPublicUniverses(env: Env): Promise<Response> {
  const result = await env.DB.prepare(`
    SELECT
      ar.id,
      ar.title,
      ar.slug,
      ar.summary,
      u.category,
      u.description,
      u.sort_order
    FROM archive_records ar
    INNER JOIN universes u ON u.record_id = ar.id
    WHERE ar.record_type = 'universe'
      AND ar.status = 'published'
      AND ar.visibility = 'public'
    ORDER BY u.sort_order ASC, ar.title COLLATE NOCASE ASC
  `).all<{
    id: string;
    title: string;
    slug: string | null;
    summary: string | null;
    category: string | null;
    description: string | null;
    sort_order: number;
  }>();

  return Response.json({
    status: "online",
    universes: result.results,
    total: result.results.length,
  }, {
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=60",
    },
  });
}


type PublicCharacterRow = {
  id: string;
  slug: string;
  canonical_name: string;
  aliases_json: string;
  character_summary: string | null;
  version_name: string | null;
  version_summary: string | null;
  biography: string | null;
  appearance_json: string;
  universe_title: string;
};

function publicCharacterAppearance(value: string): {
  description: string | null;
  profile_picture_url: string | null;
} {
  try {
    const parsed = JSON.parse(value || "{}") as Record<string, unknown>;

    const rawUrl =
      typeof parsed.profile_picture_url === "string"
        ? parsed.profile_picture_url.trim()
        : "";

    let safeUrl: string | null = null;

    if (rawUrl) {
      try {
        const url = new URL(rawUrl);
        if (url.protocol === "https:" || url.protocol === "http:") {
          safeUrl = url.toString();
        }
      } catch {
        safeUrl = null;
      }
    }

    return {
      description:
        typeof parsed.description === "string"
          ? parsed.description
          : null,
      profile_picture_url: safeUrl,
    };
  } catch {
    return {
      description: null,
      profile_picture_url: null,
    };
  }
}

function publicCharacterAliases(value: string): string[] {
  try {
    const parsed = JSON.parse(value || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is string => typeof item === "string",
    );
  } catch {
    return [];
  }
}

function publicCharacterCard(row: PublicCharacterRow) {
  const appearance = publicCharacterAppearance(row.appearance_json);

  return {
    id: row.id,
    slug: row.slug,
    canonical_name: row.canonical_name,
    aliases: publicCharacterAliases(row.aliases_json),
    version_name: row.version_name,
    summary: row.version_summary || row.character_summary,
    profile_picture_url: appearance.profile_picture_url,
  };
}

async function listPublicCharacters(
  env: Env,
  universeSlug: string,
): Promise<Response> {
  const result = await env.DB.prepare(`
    SELECT
      version_ar.id,
      version_ar.slug,
      character.canonical_name,
      character.aliases_json,
      character_ar.summary AS character_summary,
      cv.version_name,
      cv.summary AS version_summary,
      cv.appearance_json,
      cv.biography,
      universe_ar.title AS universe_title
    FROM character_versions cv
    INNER JOIN archive_records version_ar
      ON version_ar.id = cv.record_id
    INNER JOIN archive_records character_ar
      ON character_ar.id = cv.character_id
    INNER JOIN characters character
      ON character.record_id = cv.character_id
    INNER JOIN archive_records universe_ar
      ON universe_ar.id = cv.universe_id
    WHERE universe_ar.slug = ?
      AND universe_ar.record_type = 'universe'
      AND universe_ar.status = 'published'
      AND universe_ar.visibility = 'public'
      AND character_ar.record_type = 'character'
      AND character_ar.status = 'published'
      AND character_ar.visibility = 'public'
      AND version_ar.record_type = 'character_version'
      AND version_ar.status = 'published'
      AND version_ar.visibility = 'public'
    ORDER BY character.canonical_name COLLATE NOCASE ASC
  `).bind(universeSlug).all<PublicCharacterRow>();

  return Response.json({
    status: "online",
    characters: result.results.map(publicCharacterCard),
    total: result.results.length,
  }, {
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=60",
    },
  });
}

async function getPublicCharacter(
  env: Env,
  universeSlug: string,
  characterSlug: string,
): Promise<Response> {
  const row = await env.DB.prepare(`
    SELECT
      version_ar.id,
      version_ar.slug,
      character.canonical_name,
      character.aliases_json,
      character_ar.summary AS character_summary,
      cv.version_name,
      cv.summary AS version_summary,
      cv.appearance_json,
      cv.biography,
      universe_ar.title AS universe_title
    FROM character_versions cv
    INNER JOIN archive_records version_ar
      ON version_ar.id = cv.record_id
    INNER JOIN archive_records character_ar
      ON character_ar.id = cv.character_id
    INNER JOIN characters character
      ON character.record_id = cv.character_id
    INNER JOIN archive_records universe_ar
      ON universe_ar.id = cv.universe_id
    WHERE universe_ar.slug = ?
      AND universe_ar.record_type = 'universe'
      AND universe_ar.status = 'published'
      AND universe_ar.visibility = 'public'
      AND character_ar.record_type = 'character'
      AND character_ar.status = 'published'
      AND character_ar.visibility = 'public'
      AND version_ar.slug = ?
      AND version_ar.record_type = 'character_version'
      AND version_ar.status = 'published'
      AND version_ar.visibility = 'public'
    LIMIT 1
  `).bind(universeSlug, characterSlug).first<PublicCharacterRow>();

  if (!row) {
    return jsonError("Character not found.", 404);
  }

  const appearance = publicCharacterAppearance(row.appearance_json);

  return Response.json({
    status: "online",
    character: {
      ...publicCharacterCard(row),
      universe_title: row.universe_title,
      character_summary: row.character_summary,
      biography: row.biography,
      appearance_description: appearance.description,
    },
  }, {
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=60",
    },
  });
}

async function createUniverse(
  request: Request,
  env: Env,
  email: string | null,
): Promise<Response> {
  let body: Record<string, unknown>;

  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  if (
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.trim().length > 160
  ) {
    return jsonError("A title between 1 and 160 characters is required.", 400);
  }

  const title = body.title.trim();
  const slug = await uniqueSlug(
    env,
    typeof body.slug === "string" && body.slug.trim()
      ? body.slug
      : title,
  );

  const status = body.status ?? "draft";
  const visibility = body.visibility ?? "private";

  if (!isValidStatus(status)) {
    return jsonError("Invalid publication status.", 400);
  }

  if (!isValidVisibility(visibility)) {
    return jsonError("Invalid visibility setting.", 400);
  }

  const publicationError = validatePublication(status, visibility);
  if (publicationError) return jsonError(publicationError, 400);

  const category =
    typeof body.category === "string"
      ? body.category.trim().slice(0, 100) || null
      : null;

  const description =
    typeof body.description === "string"
      ? body.description.trim().slice(0, 10000) || null
      : null;

  const summary =
    typeof body.summary === "string"
      ? body.summary.trim().slice(0, 1000) || null
      : null;

  const themeKey =
    typeof body.theme_key === "string"
      ? body.theme_key.trim().slice(0, 100) || null
      : null;

  const sortOrder =
    Number.isInteger(body.sort_order) &&
    (body.sort_order as number) >= 0
      ? Math.min(body.sort_order as number, 1000000)
      : 0;

  const settings = parseJsonObject(body.settings);
  if (!settings) return jsonError("Settings must be a JSON object.", 400);

  const settingsJson = JSON.stringify(settings);
  if (settingsJson.length > 20000) {
    return jsonError("Universe settings are too large.", 400);
  }

  const id = crypto.randomUUID();

  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO archive_records (
        id, record_type, title, slug, status, visibility,
        summary, published_at, archived_at, created_by, updated_by
      )
      VALUES (
        ?, 'universe', ?, ?, ?, ?, ?,
        CASE WHEN ? = 'published'
          THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          ELSE NULL END,
        CASE WHEN ? = 'archived'
          THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          ELSE NULL END,
        ?, ?
      )
    `).bind(
      id, title, slug, status,
      status === "archived" ? "private" : visibility,
      summary, status, status, email, email,
    ),
    env.DB.prepare(`
      INSERT INTO universes (
        record_id, category, description,
        sort_order, theme_key, settings_json
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(id, category, description, sortOrder, themeKey, settingsJson),
  ]);

  return Response.json(
    { status: "created", universe: await getUniverse(env, id) },
    { status: 201 },
  );
}

async function updateUniverse(
  request: Request,
  env: Env,
  id: string,
  email: string | null,
): Promise<Response> {
  const existing = await getUniverse(env, id);
  if (!existing) return jsonError("Universe not found.", 404);

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const title =
    body.title === undefined
      ? existing.title
      : typeof body.title === "string"
        ? body.title.trim()
        : "";

  if (!title || title.length > 160) {
    return jsonError("Invalid universe title.", 400);
  }

  const slugInput =
    body.slug === undefined
      ? existing.slug ?? slugify(title)
      : typeof body.slug === "string" && body.slug.trim()
        ? body.slug
        : title;

  const finalSlug = await uniqueSlug(env, slugInput, id);
  const status = body.status ?? existing.status;
  const visibility = body.visibility ?? existing.visibility;

  if (!isValidStatus(status)) return jsonError("Invalid publication status.", 400);
  if (!isValidVisibility(visibility)) return jsonError("Invalid visibility setting.", 400);

  const publicationError = validatePublication(status, visibility);
  if (publicationError) return jsonError(publicationError, 400);

  const finalVisibility = status === "archived" ? "private" : visibility;

  const summary =
    body.summary === undefined
      ? existing.summary
      : typeof body.summary === "string"
        ? body.summary.trim().slice(0, 1000) || null
        : null;

  const category =
    body.category === undefined
      ? existing.category
      : typeof body.category === "string"
        ? body.category.trim().slice(0, 100) || null
        : null;

  const description =
    body.description === undefined
      ? existing.description
      : typeof body.description === "string"
        ? body.description.trim().slice(0, 10000) || null
        : null;

  const themeKey =
    body.theme_key === undefined
      ? existing.theme_key
      : typeof body.theme_key === "string"
        ? body.theme_key.trim().slice(0, 100) || null
        : null;

  const sortOrder =
    body.sort_order === undefined
      ? existing.sort_order
      : Number.isInteger(body.sort_order) &&
        (body.sort_order as number) >= 0
        ? Math.min(body.sort_order as number, 1000000)
        : null;

  if (sortOrder === null) return jsonError("Invalid sort order.", 400);

  let settingsJson = existing.settings_json;

  if (body.settings !== undefined) {
    const settings = parseJsonObject(body.settings);
    if (!settings) return jsonError("Settings must be a JSON object.", 400);

    settingsJson = JSON.stringify(settings);
    if (settingsJson.length > 20000) {
      return jsonError("Universe settings are too large.", 400);
    }
  }

  await env.DB.batch([
    env.DB.prepare(`
      UPDATE archive_records
      SET
        title = ?, slug = ?, status = ?, visibility = ?,
        summary = ?,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
        published_at = CASE
          WHEN ? = 'published' AND status <> 'published'
            THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          ELSE published_at END,
        archived_at = CASE
          WHEN ? = 'archived'
            THEN COALESCE(archived_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
          ELSE NULL END,
        updated_by = ?
      WHERE id = ? AND record_type = 'universe'
    `).bind(
      title, finalSlug, status, finalVisibility,
      summary, status, status, email, id,
    ),
    env.DB.prepare(`
      UPDATE universes
      SET category = ?, description = ?, sort_order = ?,
          theme_key = ?, settings_json = ?
      WHERE record_id = ?
    `).bind(category, description, sortOrder, themeKey, settingsJson, id),
  ]);

  return Response.json({
    status: "updated",
    universe: await getUniverse(env, id),
  });
}

async function archiveUniverse(
  env: Env,
  id: string,
  email: string | null,
): Promise<Response> {
  const existing = await getUniverse(env, id);
  if (!existing) return jsonError("Universe not found.", 404);

  await env.DB.prepare(`
    UPDATE archive_records
    SET status = 'archived',
        visibility = 'private',
        archived_at = COALESCE(archived_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
        updated_by = ?
    WHERE id = ? AND record_type = 'universe'
  `).bind(email, id).run();

  return Response.json({
    status: "archived",
    universe: await getUniverse(env, id),
  });
}

async function getUniverseDependencies(
  env: Env,
  id: string,
): Promise<Array<{ label: string; total: number }>> {
  const results = await Promise.all(
    UNIVERSE_DEPENDENCIES.map(async (dependency) => {
      const statement = env.DB.prepare(dependency.sql);
      const requiresTwoBindings =
        dependency.sql.includes("source_record_id = ? OR target_record_id = ?") ||
        dependency.sql.includes("record_id = ? OR related_record_id = ?");

      const result = requiresTwoBindings
        ? await statement.bind(id, id).first<{ total: number }>()
        : await statement.bind(id).first<{ total: number }>();

      return { label: dependency.label, total: result?.total ?? 0 };
    }),
  );

  return results.filter((item) => item.total > 0);
}

async function checkUniverseDeletion(
  env: Env,
  id: string,
): Promise<Response> {
  const existing = await getUniverse(env, id);
  if (!existing) return jsonError("Universe not found.", 404);

  try {
    const dependencies = await getUniverseDependencies(env, id);
    const canDelete = dependencies.length === 0;

    return Response.json({
      status: "checked",
      universe: {
        id: existing.id,
        title: existing.title,
        status: existing.status,
      },
      can_delete: canDelete,
      known_dependencies_clear: canDelete,
      deletion_enabled: canDelete,
      checked_dependency_count: UNIVERSE_DEPENDENCIES.length,
      dependencies,
      message: canDelete
        ? "All checked relationships are clear. This empty universe can be deleted."
        : "Linked records were found. This universe cannot be deleted until those links are resolved.",
    });
  } catch (error) {
    return jsonError("The universe check failed.", 500, {
      debug: error instanceof Error ? error.message : String(error),
    });
  }
}

async function deleteUniverse(
  env: Env,
  id: string,
): Promise<Response> {
  const existing = await getUniverse(env, id);
  if (!existing) return jsonError("Universe not found.", 404);

  try {
    const dependencies = await getUniverseDependencies(env, id);

    if (dependencies.length > 0) {
      return jsonError(
        "This universe has linked records and cannot be deleted.",
        409,
        { can_delete: false, dependencies },
      );
    }

    const result = await env.DB.prepare(`
      DELETE FROM archive_records
      WHERE id = ? AND record_type = 'universe'
    `).bind(id).run();

    if (result.meta.changes !== 1) {
      return jsonError("The universe was not deleted. It may have already been removed.", 409);
    }

    const remaining = await getUniverse(env, id);
    if (remaining) {
      return jsonError("The deletion could not be verified. Please check the archive before retrying.", 500);
    }

    return Response.json({
      status: "deleted",
      deleted: { id: existing.id, title: existing.title },
      message: "The empty universe was permanently deleted. Media storage was not modified.",
    });
  } catch (error) {
    return jsonError("The database prevented deletion. No successful deletion was confirmed.", 409, {
      debug: error instanceof Error ? error.message : String(error),
    });
  }
}

/* =====================================================
   CHARACTERS
===================================================== */

async function getCharacter(
  env: Env,
  id: string,
): Promise<CharacterRecord | null> {
  return env.DB.prepare(`
    SELECT
      ar.id, ar.record_type, ar.title, ar.slug,
      ar.status, ar.visibility, ar.summary,
      ar.created_at, ar.updated_at,
      ar.published_at, ar.archived_at,
      c.canonical_name, c.aliases_json, c.identity_notes,
      (
        SELECT COUNT(*) FROM character_versions cv
        WHERE cv.character_id = c.record_id
      ) AS version_count
    FROM archive_records ar
    INNER JOIN characters c ON c.record_id = ar.id
    WHERE ar.id = ? AND ar.record_type = 'character'
  `).bind(id).first<CharacterRecord>();
}

async function getCharacterVersions(
  env: Env,
  characterId: string,
): Promise<CharacterVersionRecord[]> {
  const result = await env.DB.prepare(`
    SELECT
      ar.id, ar.record_type, ar.title, ar.slug,
      ar.status, ar.visibility, ar.created_at,
      ar.updated_at, ar.published_at, ar.archived_at,
      cv.version_name, cv.summary, cv.biography,
      cv.appearance_json, cv.dossier_settings_json,
      cv.continuity_notes, cv.is_primary,
      cv.character_id, cv.universe_id,
      uar.title AS universe_title,
      uar.slug AS universe_slug
    FROM character_versions cv
    INNER JOIN archive_records ar ON ar.id = cv.record_id
    INNER JOIN archive_records uar ON uar.id = cv.universe_id
    WHERE cv.character_id = ?
      AND ar.record_type = 'character_version'
    ORDER BY cv.is_primary DESC, uar.title COLLATE NOCASE ASC
  `).bind(characterId).all<CharacterVersionRecord>();

  return result.results;
}

async function getCharacterVersion(
  env: Env,
  characterId: string,
  versionId: string,
): Promise<CharacterVersionRecord | null> {
  return env.DB.prepare(`
    SELECT
      ar.id, ar.record_type, ar.title, ar.slug,
      ar.status, ar.visibility, ar.created_at,
      ar.updated_at, ar.published_at, ar.archived_at,
      cv.version_name, cv.summary, cv.biography,
      cv.appearance_json, cv.dossier_settings_json,
      cv.continuity_notes, cv.is_primary,
      cv.character_id, cv.universe_id,
      uar.title AS universe_title,
      uar.slug AS universe_slug
    FROM character_versions cv
    INNER JOIN archive_records ar ON ar.id = cv.record_id
    INNER JOIN archive_records uar ON uar.id = cv.universe_id
    WHERE cv.character_id = ?
      AND cv.record_id = ?
      AND ar.record_type = 'character_version'
  `).bind(characterId, versionId).first<CharacterVersionRecord>();
}

async function listCharacters(
  request: Request,
  env: Env,
): Promise<Response> {
  const url = new URL(request.url);
  const status = url.searchParams.get("status");
  const search = url.searchParams.get("q")?.trim();
  const universeId = url.searchParams.get("universe_id");

  if (status && !isValidStatus(status)) {
    return jsonError("Invalid status filter.", 400);
  }

  let sql = `
    SELECT
      ar.id, ar.record_type, ar.title, ar.slug,
      ar.status, ar.visibility, ar.summary,
      ar.created_at, ar.updated_at,
      ar.published_at, ar.archived_at,
      c.canonical_name, c.aliases_json, c.identity_notes,
      COUNT(DISTINCT cv.record_id) AS version_count
    FROM archive_records ar
    INNER JOIN characters c ON c.record_id = ar.id
    LEFT JOIN character_versions cv ON cv.character_id = c.record_id
    WHERE ar.record_type = 'character'
  `;

  const params: string[] = [];

  if (status) {
    sql += " AND ar.status = ?";
    params.push(status);
  }

  if (search) {
    sql += " AND (c.canonical_name LIKE ? OR ar.title LIKE ? OR c.aliases_json LIKE ?)";
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  if (universeId) {
    sql += `
      AND EXISTS (
        SELECT 1 FROM character_versions filter_cv
        WHERE filter_cv.character_id = c.record_id
          AND filter_cv.universe_id = ?
      )
    `;
    params.push(universeId);
  }

  sql += `
    GROUP BY
      ar.id, ar.record_type, ar.title, ar.slug,
      ar.status, ar.visibility, ar.summary,
      ar.created_at, ar.updated_at,
      ar.published_at, ar.archived_at,
      c.canonical_name, c.aliases_json, c.identity_notes
    ORDER BY c.canonical_name COLLATE NOCASE ASC
  `;

  const result = await env.DB.prepare(sql)
    .bind(...params)
    .all<CharacterRecord>();

  return Response.json({
    status: "online",
    characters: result.results,
    total: result.results.length,
  });
}

async function createCharacter(
  request: Request,
  env: Env,
  email: string | null,
): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const canonicalName =
    typeof body.canonical_name === "string"
      ? body.canonical_name.trim()
      : "";

  if (!canonicalName || canonicalName.length > 160) {
    return jsonError("A character name between 1 and 160 characters is required.", 400);
  }

  const aliases = parseAliases(body.aliases);
  if (!aliases) return jsonError("Aliases must be a list of text values.", 400);

  const identityNotes =
    typeof body.identity_notes === "string"
      ? body.identity_notes.trim().slice(0, 20000) || null
      : null;

  const summary =
    typeof body.summary === "string"
      ? body.summary.trim().slice(0, 1000) || null
      : null;

  const status = body.status ?? "draft";
  const visibility = body.visibility ?? "private";

  if (!isValidStatus(status)) return jsonError("Invalid publication status.", 400);
  if (!isValidVisibility(visibility)) return jsonError("Invalid visibility setting.", 400);

  const publicationError = validatePublication(status, visibility);
  if (publicationError) return jsonError(publicationError, 400);

  const id = crypto.randomUUID();
  const slug = await uniqueSlug(
    env,
    typeof body.slug === "string" && body.slug.trim()
      ? body.slug
      : canonicalName,
  );

  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO archive_records (
        id, record_type, title, slug, status, visibility,
        summary, published_at, archived_at, created_by, updated_by
      )
      VALUES (
        ?, 'character', ?, ?, ?, ?, ?,
        CASE WHEN ? = 'published'
          THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          ELSE NULL END,
        CASE WHEN ? = 'archived'
          THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          ELSE NULL END,
        ?, ?
      )
    `).bind(
      id, canonicalName, slug, status,
      status === "archived" ? "private" : visibility,
      summary, status, status, email, email,
    ),
    env.DB.prepare(`
      INSERT INTO characters (
        record_id, canonical_name, aliases_json, identity_notes
      )
      VALUES (?, ?, ?, ?)
    `).bind(id, canonicalName, JSON.stringify(aliases), identityNotes),
  ]);

  return Response.json({
    status: "created",
    character: await getCharacter(env, id),
    versions: [],
  }, { status: 201 });
}

async function updateCharacter(
  request: Request,
  env: Env,
  id: string,
  email: string | null,
): Promise<Response> {
  const existing = await getCharacter(env, id);
  if (!existing) return jsonError("Character not found.", 404);

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const canonicalName =
    body.canonical_name === undefined
      ? existing.canonical_name
      : typeof body.canonical_name === "string"
        ? body.canonical_name.trim()
        : "";

  if (!canonicalName || canonicalName.length > 160) {
    return jsonError("Invalid character name.", 400);
  }

  const aliases = parseAliases(
    body.aliases,
    JSON.parse(existing.aliases_json) as string[],
  );

  if (!aliases) return jsonError("Aliases must be a list of text values.", 400);

  const identityNotes =
    body.identity_notes === undefined
      ? existing.identity_notes
      : typeof body.identity_notes === "string"
        ? body.identity_notes.trim().slice(0, 20000) || null
        : null;

  const summary =
    body.summary === undefined
      ? existing.summary
      : typeof body.summary === "string"
        ? body.summary.trim().slice(0, 1000) || null
        : null;

  const slugInput =
    body.slug === undefined
      ? existing.slug ?? slugify(canonicalName)
      : typeof body.slug === "string" && body.slug.trim()
        ? body.slug
        : canonicalName;

  const slug = await uniqueSlug(env, slugInput, id);
  const status = body.status ?? existing.status;
  const visibility = body.visibility ?? existing.visibility;

  if (!isValidStatus(status)) return jsonError("Invalid publication status.", 400);
  if (!isValidVisibility(visibility)) return jsonError("Invalid visibility setting.", 400);

  const publicationError = validatePublication(status, visibility);
  if (publicationError) return jsonError(publicationError, 400);

  const finalVisibility = status === "archived" ? "private" : visibility;

  await env.DB.batch([
    env.DB.prepare(`
      UPDATE archive_records
      SET title = ?, slug = ?, status = ?, visibility = ?,
          summary = ?,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
          published_at = CASE
            WHEN ? = 'published' AND status <> 'published'
              THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
            ELSE published_at END,
          archived_at = CASE
            WHEN ? = 'archived'
              THEN COALESCE(archived_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
            ELSE NULL END,
          updated_by = ?
      WHERE id = ? AND record_type = 'character'
    `).bind(
      canonicalName, slug, status, finalVisibility,
      summary, status, status, email, id,
    ),
    env.DB.prepare(`
      UPDATE characters
      SET canonical_name = ?, aliases_json = ?, identity_notes = ?
      WHERE record_id = ?
    `).bind(canonicalName, JSON.stringify(aliases), identityNotes, id),
  ]);

  return Response.json({
    status: "updated",
    character: await getCharacter(env, id),
  });
}

async function createCharacterVersion(
  request: Request,
  env: Env,
  characterId: string,
  email: string | null,
): Promise<Response> {
  const character = await getCharacter(env, characterId);
  if (!character) return jsonError("Character not found.", 404);

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const universeId =
    typeof body.universe_id === "string"
      ? body.universe_id.trim()
      : "";

  if (!universeId) {
    return jsonError("A universe must be selected for this character version.", 400);
  }

  const universe = await getUniverse(env, universeId);
  if (!universe) return jsonError("Universe not found.", 404);

  const existingVersion = await env.DB.prepare(`
    SELECT record_id FROM character_versions
    WHERE character_id = ? AND universe_id = ?
  `).bind(characterId, universeId).first<{ record_id: string }>();

  if (existingVersion) {
    return jsonError(
      "This character already has a version in that universe.",
      409,
      { existing_version_id: existingVersion.record_id },
    );
  }

  const versionName =
    typeof body.version_name === "string"
      ? body.version_name.trim().slice(0, 160) || null
      : null;

  const summary =
    typeof body.summary === "string"
      ? body.summary.trim().slice(0, 1000) || null
      : null;

  const biography =
    typeof body.biography === "string"
      ? body.biography.slice(0, 100000) || null
      : null;

  const continuityNotes =
    typeof body.continuity_notes === "string"
      ? body.continuity_notes.slice(0, 30000) || null
      : null;

  const appearance = parseJsonObject(body.appearance);
  if (!appearance) return jsonError("Appearance must be a JSON object.", 400);

  const dossierSettings = parseJsonObject(body.dossier_settings);
  if (!dossierSettings) return jsonError("Dossier settings must be a JSON object.", 400);

  const appearanceJson = JSON.stringify(appearance);
  const dossierSettingsJson = JSON.stringify(dossierSettings);

  if (appearanceJson.length > 50000) return jsonError("Appearance data is too large.", 400);
  if (dossierSettingsJson.length > 30000) return jsonError("Dossier settings are too large.", 400);

  const status = body.status ?? "draft";
  const visibility = body.visibility ?? "private";

  if (!isValidStatus(status)) return jsonError("Invalid publication status.", 400);
  if (!isValidVisibility(visibility)) return jsonError("Invalid visibility setting.", 400);

  const publicationError = validatePublication(status, visibility);
  if (publicationError) return jsonError(publicationError, 400);

  const isPrimary = body.is_primary === true ? 1 : 0;
  const id = crypto.randomUUID();

  const title = versionName
    ? `${character.canonical_name} Ã¢ÂÂ ${versionName}`
    : `${character.canonical_name} Ã¢ÂÂ ${universe.title}`;

  const slug = await uniqueSlug(
    env,
    `${character.canonical_name}-${versionName ?? universe.title}`,
  );

  const statements = [
    env.DB.prepare(`
      INSERT INTO archive_records (
        id, record_type, title, slug, status, visibility,
        summary, published_at, archived_at, created_by, updated_by
      )
      VALUES (
        ?, 'character_version', ?, ?, ?, ?, ?,
        CASE WHEN ? = 'published'
          THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          ELSE NULL END,
        CASE WHEN ? = 'archived'
          THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          ELSE NULL END,
        ?, ?
      )
    `).bind(
      id, title, slug, status,
      status === "archived" ? "private" : visibility,
      summary, status, status, email, email,
    ),
    env.DB.prepare(`
      INSERT INTO character_versions (
        record_id, character_id, universe_id, version_name,
        summary, biography, appearance_json,
        dossier_settings_json, continuity_notes, is_primary
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id, characterId, universeId, versionName,
      summary, biography, appearanceJson,
      dossierSettingsJson, continuityNotes, isPrimary,
    ),
  ];

  if (isPrimary) {
    statements.unshift(env.DB.prepare(`
      UPDATE character_versions SET is_primary = 0
      WHERE character_id = ?
    `).bind(characterId));
  }

  try {
    await env.DB.batch(statements);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.toLowerCase().includes("unique") ||
        message.toLowerCase().includes("constraint")) {
      return jsonError("This character already has a version in that universe.", 409);
    }
    throw error;
  }

  return Response.json({
    status: "created",
    version: await getCharacterVersion(env, characterId, id),
  }, { status: 201 });
}

async function updateCharacterVersion(
  request: Request,
  env: Env,
  characterId: string,
  versionId: string,
  email: string | null,
): Promise<Response> {
  const existing = await getCharacterVersion(env, characterId, versionId);
  if (!existing) return jsonError("Character version not found.", 404);

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const character = await getCharacter(env, characterId);
  if (!character) return jsonError("Character not found.", 404);

  const versionName =
    body.version_name === undefined
      ? existing.version_name
      : typeof body.version_name === "string"
        ? body.version_name.trim().slice(0, 160) || null
        : null;

  const summary =
    body.summary === undefined
      ? existing.summary
      : typeof body.summary === "string"
        ? body.summary.trim().slice(0, 1000) || null
        : null;

  const biography =
    body.biography === undefined
      ? existing.biography
      : typeof body.biography === "string"
        ? body.biography.slice(0, 100000) || null
        : null;

  const continuityNotes =
    body.continuity_notes === undefined
      ? existing.continuity_notes
      : typeof body.continuity_notes === "string"
        ? body.continuity_notes.slice(0, 30000) || null
        : null;

  let appearanceJson = existing.appearance_json;
  if (body.appearance !== undefined) {
    const appearance = parseJsonObject(body.appearance);
    if (!appearance) return jsonError("Appearance must be a JSON object.", 400);
    appearanceJson = JSON.stringify(appearance);
    if (appearanceJson.length > 50000) return jsonError("Appearance data is too large.", 400);
  }

  let dossierSettingsJson = existing.dossier_settings_json;
  if (body.dossier_settings !== undefined) {
    const settings = parseJsonObject(body.dossier_settings);
    if (!settings) return jsonError("Dossier settings must be a JSON object.", 400);
    dossierSettingsJson = JSON.stringify(settings);
    if (dossierSettingsJson.length > 30000) return jsonError("Dossier settings are too large.", 400);
  }

  const status = body.status ?? existing.status;
  const visibility = body.visibility ?? existing.visibility;

  if (!isValidStatus(status)) return jsonError("Invalid publication status.", 400);
  if (!isValidVisibility(visibility)) return jsonError("Invalid visibility setting.", 400);

  const publicationError = validatePublication(status, visibility);
  if (publicationError) return jsonError(publicationError, 400);

  const finalVisibility = status === "archived" ? "private" : visibility;

  const isPrimary =
    body.is_primary === undefined
      ? existing.is_primary
      : body.is_primary === true
        ? 1
        : body.is_primary === false
          ? 0
          : null;

  if (isPrimary === null) return jsonError("Invalid primary version setting.", 400);

  const title = versionName
    ? `${character.canonical_name} Ã¢ÂÂ ${versionName}`
    : `${character.canonical_name} Ã¢ÂÂ ${existing.universe_title}`;

  const slug = await uniqueSlug(
    env,
    `${character.canonical_name}-${versionName ?? existing.universe_title}`,
    versionId,
  );

  const statements = [
    env.DB.prepare(`
      UPDATE archive_records
      SET title = ?, slug = ?, status = ?, visibility = ?,
          summary = ?,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
          published_at = CASE
            WHEN ? = 'published' AND status <> 'published'
              THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
            ELSE published_at END,
          archived_at = CASE
            WHEN ? = 'archived'
              THEN COALESCE(archived_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
            ELSE NULL END,
          updated_by = ?
      WHERE id = ? AND record_type = 'character_version'
    `).bind(
      title, slug, status, finalVisibility, summary,
      status, status, email, versionId,
    ),
    env.DB.prepare(`
      UPDATE character_versions
      SET version_name = ?, summary = ?, biography = ?,
          appearance_json = ?, dossier_settings_json = ?,
          continuity_notes = ?, is_primary = ?
      WHERE record_id = ? AND character_id = ?
    `).bind(
      versionName, summary, biography,
      appearanceJson, dossierSettingsJson,
      continuityNotes, isPrimary, versionId, characterId,
    ),
  ];

  if (isPrimary) {
    statements.unshift(env.DB.prepare(`
      UPDATE character_versions SET is_primary = 0
      WHERE character_id = ? AND record_id <> ?
    `).bind(characterId, versionId));
  }

  await env.DB.batch(statements);

  return Response.json({
    status: "updated",
    version: await getCharacterVersion(env, characterId, versionId),
  });
}

/* =====================================================
   RELATIONSHIPS
===================================================== */

interface RelationshipVersionEndpoint {
  record_id: string;
  character_id: string;
  canonical_name: string;
}

interface RelationshipHistoryRecord {
  id: string;
  strand_id: string;
  change_type: string;
  snapshot_json: string;
  change_summary: string | null;
  effective_date: string | null;
  date_precision: string;
  related_record_id: string | null;
  changed_by: string | null;
  created_at: string;
}

const HISTORY_CHANGE_TYPES = [
  "created", "updated", "ended", "reinstated", "other",
] as const;

type HistoryChangeType = typeof HISTORY_CHANGE_TYPES[number];

async function getRelationship(
  env: Env,
  id: string,
): Promise<RelationshipRecord | null> {
  const connection = await env.DB.prepare(`
    SELECT
      rc.id, rc.universe_id,
      rc.character_a_version_id, rc.character_b_version_id,
      rc.title, rc.notes,
      ca.canonical_name AS character_a_name,
      cb.canonical_name AS character_b_name
    FROM relationship_connections rc
    INNER JOIN character_versions cva ON cva.record_id = rc.character_a_version_id
    INNER JOIN characters ca ON ca.record_id = cva.character_id
    INNER JOIN character_versions cvb ON cvb.record_id = rc.character_b_version_id
    INNER JOIN characters cb ON cb.record_id = cvb.character_id
    WHERE rc.id = ?
  `).bind(id).first<Omit<RelationshipRecord, "perspectives">>();

  if (!connection) return null;

  const perspectiveResult = await env.DB.prepare(`
    SELECT
      rp.id, rp.connection_id,
      rp.perspective_character_version_id,
      rp.other_character_version_id,
      rp.perspective_mode, rp.notes,
      pc.canonical_name AS perspective_character_name,
      oc.canonical_name AS other_character_name
    FROM relationship_perspectives rp
    INNER JOIN character_versions pcv ON pcv.record_id = rp.perspective_character_version_id
    INNER JOIN characters pc ON pc.record_id = pcv.character_id
    INNER JOIN character_versions ocv ON ocv.record_id = rp.other_character_version_id
    INNER JOIN characters oc ON oc.record_id = ocv.character_id
    WHERE rp.connection_id = ?
    ORDER BY pc.canonical_name COLLATE NOCASE ASC
  `).bind(id).all<Omit<RelationshipPerspectiveRecord, "strands">>();

  const perspectives: RelationshipPerspectiveRecord[] = [];
  for (const perspective of perspectiveResult.results) {
    const strands = await env.DB.prepare(`
      SELECT id, perspective_id, relationship_type, custom_label,
        color, intensity, status, visibility, description, sort_order
      FROM relationship_strands
      WHERE perspective_id = ?
      ORDER BY sort_order ASC, created_at ASC
    `).bind(perspective.id).all<RelationshipStrandRecord>();

    perspectives.push({ ...perspective, strands: strands.results });
  }

  return { ...connection, perspectives };
}

async function listRelationships(
  request: Request,
  env: Env,
): Promise<Response> {
  const universeId = new URL(request.url).searchParams.get("universe_id");
  if (!universeId) return jsonError("A universe ID is required.", 400);
  if (!await getUniverse(env, universeId)) return jsonError("Universe not found.", 404);

  const result = await env.DB.prepare(`
    SELECT id FROM relationship_connections
    WHERE universe_id = ?
    ORDER BY created_at DESC
  `).bind(universeId).all<{ id: string }>();

  const relationships: RelationshipRecord[] = [];
  for (const row of result.results) {
    const relationship = await getRelationship(env, row.id);
    if (relationship) relationships.push(relationship);
  }

  return Response.json({
    status: "online", universe_id: universeId,
    relationships, total: relationships.length,
  });
}

async function getRelationshipVersion(
  env: Env,
  versionId: string,
): Promise<RelationshipVersionEndpoint | null> {
  return env.DB.prepare(`
    SELECT cv.record_id, cv.character_id, c.canonical_name
    FROM character_versions cv
    INNER JOIN characters c ON c.record_id = cv.character_id
    WHERE cv.record_id = ?
  `).bind(versionId).first<RelationshipVersionEndpoint>();
}

async function validateRelationshipEndpoints(
  env: Env,
  universeId: string,
  characterAId: string,
  characterBId: string,
): Promise<string | null> {
  if (!characterAId || !characterBId || characterAId === characterBId) {
    return "Choose two different character versions.";
  }
  const [a, b] = await Promise.all([
    env.DB.prepare("SELECT record_id FROM character_versions WHERE record_id = ? AND universe_id = ?")
      .bind(characterAId, universeId).first(),
    env.DB.prepare("SELECT record_id FROM character_versions WHERE record_id = ? AND universe_id = ?")
      .bind(characterBId, universeId).first(),
  ]);
  if (!a || !b) return "Both characters must have versions in the selected universe.";
  return null;
}

function normaliseStrand(value: unknown): Omit<RelationshipStrandRecord, "id" | "perspective_id"> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const relationshipType = typeof body.relationship_type === "string"
    ? body.relationship_type.trim().slice(0, 60) : "other";
  const customLabel = typeof body.custom_label === "string"
    ? body.custom_label.trim().slice(0, 160) || null : null;
  const color = typeof body.color === "string"
    ? body.color.trim().slice(0, 40) || null : null;
  const intensity = body.intensity === undefined || body.intensity === null
    ? null
    : typeof body.intensity === "number" && Number.isFinite(body.intensity) && body.intensity >= 0 && body.intensity <= 100
      ? body.intensity : -1;
  const status = body.status ?? "active";
  const visibility = body.visibility ?? "public";
  const description = typeof body.description === "string"
    ? body.description.slice(0, 30000) || null : null;
  const sortOrder = body.sort_order === undefined ? 0 : body.sort_order;
  if (!relationshipType || intensity === -1) return null;
  if (status !== "active" && status !== "ended") return null;
  if (visibility !== "private" && visibility !== "public") return null;
  if (!Number.isInteger(sortOrder) || (sortOrder as number) < 0) return null;
  return {
    relationship_type: relationshipType, custom_label: customLabel,
    color, intensity, status, visibility, description,
    sort_order: Math.min(sortOrder as number, 1000000),
  };
}

function strandSnapshot(strand: Omit<RelationshipStrandRecord, "id" | "perspective_id">): Record<string, unknown> {
  return { ...strand };
}

function makeHistoryStatement(
  env: Env,
  strandId: string,
  changeType: HistoryChangeType,
  snapshot: Record<string, unknown>,
  changedBy: string | null,
  summary: string | null = null,
  effectiveDate: string | null = null,
  datePrecision: "exact" | "approximate" | "year" | "unknown" = "exact",
) {
  return env.DB.prepare(`
    INSERT INTO relationship_history (
      id, strand_id, change_type, snapshot_json, change_summary,
      effective_date, date_precision, changed_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    crypto.randomUUID(), strandId, changeType, JSON.stringify(snapshot),
    summary, effectiveDate, datePrecision, changedBy,
  );
}

async function createRelationship(
  request: Request,
  env: Env,
  email: string | null,
): Promise<Response> {
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return jsonError("Invalid JSON request body.", 400); }

  const universeId = typeof body.universe_id === "string" ? body.universe_id.trim() : "";
  const characterAId = typeof body.character_a_version_id === "string" ? body.character_a_version_id.trim() : "";
  const characterBId = typeof body.character_b_version_id === "string" ? body.character_b_version_id.trim() : "";
  if (!universeId) return jsonError("A universe is required.", 400);
  if (!await getUniverse(env, universeId)) return jsonError("Universe not found.", 404);
  const endpointError = await validateRelationshipEndpoints(env, universeId, characterAId, characterBId);
  if (endpointError) return jsonError(endpointError, 400);

  const duplicate = await env.DB.prepare(`
    SELECT id FROM relationship_connections
    WHERE universe_id = ? AND (
      (character_a_version_id = ? AND character_b_version_id = ?) OR
      (character_a_version_id = ? AND character_b_version_id = ?)
    )
  `).bind(universeId, characterAId, characterBId, characterBId, characterAId).first<{ id: string }>();
  if (duplicate) return jsonError("A connection already exists between these characters.", 409);

  const perspectives = Array.isArray(body.perspectives) ? body.perspectives : [];
  if (perspectives.length < 1 || perspectives.length > 2) {
    return jsonError("A relationship needs one or two perspectives.", 400);
  }
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) || null : null;
  const notes = typeof body.notes === "string" ? body.notes.slice(0, 30000) || null : null;
  const connectionId = crypto.randomUUID();
  const statements = [env.DB.prepare(`
    INSERT INTO relationship_connections (
      id, universe_id, character_a_version_id, character_b_version_id, title, notes
    ) VALUES (?, ?, ?, ?, ?, ?)
  `).bind(connectionId, universeId, characterAId, characterBId, title, notes)];

  const seen = new Set<string>();
  for (const item of perspectives) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return jsonError("Invalid relationship perspective.", 400);
    const perspective = item as Record<string, unknown>;
    const perspectiveCharacterId = typeof perspective.perspective_character_version_id === "string" ? perspective.perspective_character_version_id : "";
    const otherCharacterId = typeof perspective.other_character_version_id === "string" ? perspective.other_character_version_id : "";
    if (![characterAId, characterBId].includes(perspectiveCharacterId) || otherCharacterId !== (perspectiveCharacterId === characterAId ? characterBId : characterAId)) {
      return jsonError("A perspective must run from one connected character to the other.", 400);
    }
    if (seen.has(perspectiveCharacterId)) return jsonError("A character can only have one perspective per connection.", 400);
    seen.add(perspectiveCharacterId);
    const mode = perspective.perspective_mode ?? "independent";
    if (mode !== "independent" && mode !== "paired") return jsonError("Invalid perspective mode.", 400);
    const perspectiveId = crypto.randomUUID();
    const perspectiveNotes = typeof perspective.notes === "string" ? perspective.notes.slice(0, 20000) || null : null;
    statements.push(env.DB.prepare(`
      INSERT INTO relationship_perspectives (
        id, connection_id, perspective_character_version_id,
        other_character_version_id, perspective_mode, notes
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).bind(perspectiveId, connectionId, perspectiveCharacterId, otherCharacterId, mode, perspectiveNotes));

    const strands = Array.isArray(perspective.strands) ? perspective.strands : [];
    for (const rawStrand of strands) {
      const strand = normaliseStrand(rawStrand);
      if (!strand) return jsonError("One of the relationship strands contains invalid values.", 400);
      const strandId = crypto.randomUUID();
      statements.push(env.DB.prepare(`
        INSERT INTO relationship_strands (
          id, perspective_id, relationship_type, custom_label, color,
          intensity, status, visibility, description, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(strandId, perspectiveId, strand.relationship_type, strand.custom_label,
        strand.color, strand.intensity, strand.status, strand.visibility,
        strand.description, strand.sort_order));
      statements.push(makeHistoryStatement(env, strandId, "created", strandSnapshot(strand), email, "Relationship strand created"));
    }
  }

  await env.DB.batch(statements);
  return Response.json({ status: "created", relationship: await getRelationship(env, connectionId) }, { status: 201 });
}

async function updateRelationship(
  request: Request,
  env: Env,
  id: string,
  email: string | null,
): Promise<Response> {
  const existing = await getRelationship(env, id);
  if (!existing) return jsonError("Relationship not found.", 404);
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return jsonError("Invalid JSON request body.", 400); }

  const characterAId = body.character_a_version_id === undefined ? existing.character_a_version_id : body.character_a_version_id;
  const characterBId = body.character_b_version_id === undefined ? existing.character_b_version_id : body.character_b_version_id;
  if (characterAId !== existing.character_a_version_id || characterBId !== existing.character_b_version_id) {
    return jsonError("The connected characters cannot be changed. Delete this connection and create a new one instead.", 400);
  }
  const title = body.title === undefined ? existing.title : typeof body.title === "string" ? body.title.trim().slice(0, 160) || null : null;
  const notes = body.notes === undefined ? existing.notes : typeof body.notes === "string" ? body.notes.slice(0, 30000) || null : null;
  const statements = [env.DB.prepare(`
    UPDATE relationship_connections
    SET title = ?, notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?
  `).bind(title, notes, id)];

  if (body.perspectives !== undefined) {
    if (!Array.isArray(body.perspectives) || body.perspectives.length < 1 || body.perspectives.length > 2) {
      return jsonError("A relationship needs one or two perspectives.", 400);
    }
    const seen = new Set<string>();
    for (const item of body.perspectives) {
      if (!item || typeof item !== "object" || Array.isArray(item)) return jsonError("Invalid relationship perspective.", 400);
      const perspective = item as Record<string, unknown>;
      const perspectiveCharacterId = typeof perspective.perspective_character_version_id === "string" ? perspective.perspective_character_version_id : "";
      const otherCharacterId = typeof perspective.other_character_version_id === "string" ? perspective.other_character_version_id : "";
      if (![characterAId, characterBId].includes(perspectiveCharacterId) || otherCharacterId !== (perspectiveCharacterId === characterAId ? characterBId : characterAId)) return jsonError("A perspective must run from one connected character to the other.", 400);
      if (seen.has(perspectiveCharacterId)) return jsonError("A character can only have one perspective per connection.", 400);
      seen.add(perspectiveCharacterId);
      const mode = perspective.perspective_mode ?? "independent";
      if (mode !== "independent" && mode !== "paired") return jsonError("Invalid perspective mode.", 400);
      const perspectiveNotes = typeof perspective.notes === "string" ? perspective.notes.slice(0, 20000) || null : null;
      let perspectiveId = typeof perspective.id === "string" ? perspective.id : "";
      if (perspectiveId) {
        const owned = await env.DB.prepare("SELECT id FROM relationship_perspectives WHERE id = ? AND connection_id = ?").bind(perspectiveId, id).first();
        if (!owned) return jsonError("A perspective does not belong to this relationship.", 400);
        statements.push(env.DB.prepare(`UPDATE relationship_perspectives SET perspective_mode = ?, notes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`).bind(mode, perspectiveNotes, perspectiveId));
      } else {
        perspectiveId = crypto.randomUUID();
        statements.push(env.DB.prepare(`INSERT INTO relationship_perspectives (id, connection_id, perspective_character_version_id, other_character_version_id, perspective_mode, notes) VALUES (?, ?, ?, ?, ?, ?)`)
          .bind(perspectiveId, id, perspectiveCharacterId, otherCharacterId, mode, perspectiveNotes));
      }

      const strands = Array.isArray(perspective.strands) ? perspective.strands : [];
      for (const rawStrand of strands) {
        const strand = normaliseStrand(rawStrand);
        if (!strand) return jsonError("One of the relationship strands contains invalid values.", 400);
        const raw = rawStrand as Record<string, unknown>;
        const strandId = typeof raw.id === "string" ? raw.id : "";
        if (strandId) {
          const prior = await env.DB.prepare("SELECT id, status, relationship_type, custom_label, color, intensity, visibility, description, sort_order FROM relationship_strands WHERE id = ? AND perspective_id = ?")
            .bind(strandId, perspectiveId).first<RelationshipStrandRecord>();
          if (!prior) return jsonError("A strand does not belong to this perspective.", 400);
          let changeType: HistoryChangeType = "updated";
          if (prior.status !== "ended" && strand.status === "ended") changeType = "ended";
          else if (prior.status === "ended" && strand.status === "active") changeType = "reinstated";
          statements.push(env.DB.prepare(`UPDATE relationship_strands SET relationship_type = ?, custom_label = ?, color = ?, intensity = ?, status = ?, visibility = ?, description = ?, sort_order = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`)
            .bind(strand.relationship_type, strand.custom_label, strand.color, strand.intensity, strand.status, strand.visibility, strand.description, strand.sort_order, strandId));
          statements.push(makeHistoryStatement(env, strandId, changeType, strandSnapshot(strand), email, "Relationship strand updated"));
        } else {
          const newStrandId = crypto.randomUUID();
          statements.push(env.DB.prepare(`INSERT INTO relationship_strands (id, perspective_id, relationship_type, custom_label, color, intensity, status, visibility, description, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .bind(newStrandId, perspectiveId, strand.relationship_type, strand.custom_label, strand.color, strand.intensity, strand.status, strand.visibility, strand.description, strand.sort_order));
          statements.push(makeHistoryStatement(env, newStrandId, "created", strandSnapshot(strand), email, "Relationship strand created"));
        }
      }
    }
  }

  await env.DB.batch(statements);
  return Response.json({ status: "updated", relationship: await getRelationship(env, id) });
}

async function getRelationshipHistory(env: Env, id: string): Promise<Response> {
  if (!await getRelationship(env, id)) return jsonError("Relationship not found.", 404);
  const result = await env.DB.prepare(`
    SELECT
      rh.*,
      rs.relationship_type,
      rs.custom_label,
      rs.color,
      rp.perspective_character_version_id,
      rp.other_character_version_id,
      perspective_character.canonical_name AS perspective_character_name,
      other_character.canonical_name AS other_character_name,
      linked_record.title AS related_record_title
    FROM relationship_history rh
    INNER JOIN relationship_strands rs ON rs.id = rh.strand_id
    INNER JOIN relationship_perspectives rp ON rp.id = rs.perspective_id
    INNER JOIN character_versions perspective_version
      ON perspective_version.record_id = rp.perspective_character_version_id
    INNER JOIN characters perspective_character
      ON perspective_character.record_id = perspective_version.character_id
    INNER JOIN character_versions other_version
      ON other_version.record_id = rp.other_character_version_id
    INNER JOIN characters other_character
      ON other_character.record_id = other_version.character_id
    LEFT JOIN archive_records linked_record
      ON linked_record.id = rh.related_record_id
    WHERE rp.connection_id = ?
    ORDER BY
      CASE WHEN rh.effective_date IS NULL THEN 1 ELSE 0 END,
      rh.effective_date DESC,
      rh.created_at DESC
  `).bind(id).all<RelationshipHistoryRecord & Record<string, unknown>>();
  return Response.json({
    status: "online",
    history: result.results.map((item) => ({
      ...item,
      snapshot: JSON.parse(item.snapshot_json) as Record<string, unknown>,
    })),
    total: result.results.length,
  });
}

async function createRelationshipHistory(
  request: Request,
  env: Env,
  relationshipId: string,
  email: string | null,
): Promise<Response> {
  if (!await getRelationship(env, relationshipId)) {
    return jsonError("Relationship not found.", 404);
  }
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return jsonError("Invalid JSON request body.", 400); }

  const strandId = typeof body.strand_id === "string" ? body.strand_id.trim() : "";
  if (!strandId) return jsonError("Choose the relationship strand this event belongs to.", 400);
  const strand = await env.DB.prepare(`
    SELECT rs.id, rs.relationship_type, rs.custom_label, rs.color,
      rs.intensity, rs.status, rs.visibility, rs.description, rs.sort_order
    FROM relationship_strands rs
    INNER JOIN relationship_perspectives rp ON rp.id = rs.perspective_id
    WHERE rs.id = ? AND rp.connection_id = ?
  `).bind(strandId, relationshipId).first<RelationshipStrandRecord>();
  if (!strand) return jsonError("That strand does not belong to this relationship.", 400);

  const summary = typeof body.change_summary === "string"
    ? body.change_summary.trim().slice(0, 2000) || null : null;
  if (!summary) return jsonError("Add a short summary for this historical event.", 400);

  const rawPrecision = body.date_precision ?? "unknown";
  if (rawPrecision !== "exact" && rawPrecision !== "approximate" && rawPrecision !== "year" && rawPrecision !== "unknown") {
    return jsonError("Choose exact, approximate, year, or unknown date precision.", 400);
  }
  const datePrecision = rawPrecision;
  const effectiveDate = datePrecision === "unknown"
    ? null
    : typeof body.effective_date === "string"
      ? body.effective_date.trim().slice(0, 80) || null
      : null;
  if (datePrecision !== "unknown" && !effectiveDate) {
    return jsonError("Provide a date, or mark the date as unknown.", 400);
  }

  const relatedRecordId = typeof body.related_record_id === "string"
    ? body.related_record_id.trim() || null : null;
  if (relatedRecordId) {
    const linkedRecord = await env.DB.prepare("SELECT id FROM archive_records WHERE id = ?")
      .bind(relatedRecordId).first();
    if (!linkedRecord) return jsonError("The linked archive record could not be found.", 400);
  }

  const historyId = crypto.randomUUID();
  const snapshot = {
    manual_entry: true,
    relationship_type: strand.relationship_type,
    custom_label: strand.custom_label,
    color: strand.color,
    intensity: strand.intensity,
    status: strand.status,
    visibility: strand.visibility,
    description: strand.description,
    sort_order: strand.sort_order,
  };
  await env.DB.prepare(`
    INSERT INTO relationship_history (
      id, strand_id, change_type, snapshot_json, change_summary,
      effective_date, date_precision, related_record_id, changed_by
    ) VALUES (?, ?, 'other', ?, ?, ?, ?, ?, ?)
  `).bind(historyId, strandId, JSON.stringify(snapshot), summary,
    effectiveDate, datePrecision, relatedRecordId, email).run();

  const created = await env.DB.prepare(`
    SELECT rh.*, linked_record.title AS related_record_title
    FROM relationship_history rh
    LEFT JOIN archive_records linked_record ON linked_record.id = rh.related_record_id
    WHERE rh.id = ?
  `).bind(historyId).first<RelationshipHistoryRecord & { related_record_title?: string | null }>();
  return Response.json({
    status: "created",
    history: created ? { ...created, snapshot } : null,
  }, { status: 201 });
}

async function updateRelationshipHistory(
  request: Request,
  env: Env,
  relationshipId: string,
  historyId: string,
): Promise<Response> {
  if (!await getRelationship(env, relationshipId)) {
    return jsonError("Relationship not found.", 404);
  }
  const belongs = await env.DB.prepare(`
    SELECT rh.id FROM relationship_history rh
    INNER JOIN relationship_strands rs ON rs.id = rh.strand_id
    INNER JOIN relationship_perspectives rp ON rp.id = rs.perspective_id
    WHERE rh.id = ? AND rp.connection_id = ?
  `).bind(historyId, relationshipId).first();
  if (!belongs) return jsonError("History entry not found.", 404);

  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return jsonError("Invalid JSON request body.", 400); }
  const current = await env.DB.prepare(
    "SELECT change_summary, effective_date, date_precision, related_record_id FROM relationship_history WHERE id = ?",
  ).bind(historyId).first<Pick<RelationshipHistoryRecord, "change_summary" | "effective_date" | "date_precision" | "related_record_id">>();
  if (!current) return jsonError("History entry not found.", 404);

  const summary = body.change_summary === undefined ? current.change_summary
    : typeof body.change_summary === "string" ? body.change_summary.trim().slice(0, 2000) || null : null;
  if (!summary) return jsonError("A history entry needs a summary.", 400);
  const precision = body.date_precision === undefined ? current.date_precision : body.date_precision;
  if (precision !== "exact" && precision !== "approximate" && precision !== "year" && precision !== "unknown") {
    return jsonError("Choose exact, approximate, year, or unknown date precision.", 400);
  }
  const effectiveDate = precision === "unknown" ? null
    : body.effective_date === undefined ? current.effective_date
    : typeof body.effective_date === "string" ? body.effective_date.trim().slice(0, 80) || null : null;
  if (precision !== "unknown" && !effectiveDate) {
    return jsonError("Provide a date, or mark the date as unknown.", 400);
  }
  const relatedRecordId = body.related_record_id === undefined ? current.related_record_id
    : typeof body.related_record_id === "string" ? body.related_record_id.trim() || null : null;
  if (relatedRecordId) {
    const linkedRecord = await env.DB.prepare("SELECT id FROM archive_records WHERE id = ?")
      .bind(relatedRecordId).first();
    if (!linkedRecord) return jsonError("The linked archive record could not be found.", 400);
  }

  await env.DB.prepare(`
    UPDATE relationship_history
    SET change_summary = ?, effective_date = ?, date_precision = ?, related_record_id = ?
    WHERE id = ?
  `).bind(summary, effectiveDate, precision, relatedRecordId, historyId).run();
  return Response.json({ status: "updated", history_id: historyId,
    change_summary: summary, effective_date: effectiveDate,
    date_precision: precision, related_record_id: relatedRecordId });
}

async function deleteRelationship(env: Env, id: string): Promise<Response> {
  const existing = await getRelationship(env, id);
  if (!existing) return jsonError("Relationship not found.", 404);
  const result = await env.DB.prepare("DELETE FROM relationship_connections WHERE id = ?").bind(id).run();
  if (result.meta.changes !== 1) return jsonError("The relationship could not be deleted.", 409);
  return Response.json({
    status: "deleted",
    deleted: { id: existing.id, character_a_name: existing.character_a_name, character_b_name: existing.character_b_name },
    message: "The relationship, its perspectives, strands and associated history were deleted. Neither character was affected.",
  });
}

/* =====================================================
   REQUEST HANDLER
===================================================== */

export default {
  async fetch(
    request: Request,
    env: Env,
  ): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/public/universes") {
      if (request.method !== "GET") {
        return jsonError("Method not allowed.", 405);
      }
      try {
        return await listPublicUniverses(env);
      } catch {
        return jsonError("Could not retrieve public collections.", 500);
      }
    }

const publicCharactersMatch = path.match(
  /^\/api\/public\/universes\/([^/]+)\/characters(?:\/([^/]+))?\/?$/,
);

if (publicCharactersMatch) {
  if (request.method !== "GET") {
    return jsonError("Method not allowed.", 405);
  }

  let universeSlug: string;
  let characterSlug: string | null = null;

  try {
    universeSlug = decodeURIComponent(publicCharactersMatch[1]);

    if (publicCharactersMatch[2]) {
      characterSlug = decodeURIComponent(publicCharactersMatch[2]);
    }
  } catch {
    return jsonError("Invalid character address.", 400);
  }

  try {
    if (characterSlug) {
      return await getPublicCharacter(
        env,
        universeSlug,
        characterSlug,
      );
    }

    return await listPublicCharacters(env, universeSlug);
  } catch {
    return jsonError("Could not retrieve the public characters.", 500);
  }
}

const publicRelationshipsMatch = path.match(
  /^\/api\/public\/universes\/([^/]+)\/relationships\/?$/,
);

if (publicRelationshipsMatch) {
  if (request.method !== "GET") {
    return jsonError("Method not allowed.", 405);
  }

  let universeSlug: string;

  try {
    universeSlug = decodeURIComponent(publicRelationshipsMatch[1]);
  } catch {
    return jsonError("Invalid collection address.", 400);
  }

  try {
    return await listPublicRelationships(env, universeSlug);
  } catch {
    return jsonError("Could not retrieve the public relationships.", 500);
  }
}

    let adminEmail: string | null = null;

    if (path.startsWith("/admin/api/")) {
      const claims = await verifyAccessToken(request);

      if (!claims) {
        return jsonError("Authentication required.", 401);
      }

      adminEmail =
        typeof claims.email === "string"
          ? claims.email
          : null;
    }

    /* MEDIA LIBRARY */

    if (
      path === "/admin/api/media" ||
      path.startsWith("/admin/api/media/")
    ) {
      try {
        const response = await handleAdminMedia(
          request,
          env,
          path,
        );

        if (response) return response;
      } catch (error) {
        return jsonError(
          "Could not process the media request.",
          500,
          {
            debug:
              error instanceof Error
                ? error.message
                : String(error),
          },
        );
      }
    }

    /* OVERVIEW */

    if (path === "/admin/api/overview") {
      if (request.method !== "GET") {
        return jsonError("Method not allowed.", 405);
      }

      try {
        const [universes, characters, works, media] = await Promise.all([
          env.DB.prepare("SELECT COUNT(*) AS total FROM universes")
            .first<{ total: number }>(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM characters")
            .first<{ total: number }>(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM literature_works")
            .first<{ total: number }>(),
          env.DB.prepare("SELECT COUNT(*) AS total FROM media_assets")
            .first<{ total: number }>(),
        ]);

        return Response.json({
          status: "online",
          statistics: {
            universes: universes?.total ?? 0,
            characters: characters?.total ?? 0,
            works: works?.total ?? 0,
            media: media?.total ?? 0,
          },
        });
      } catch {
        return jsonError("Could not retrieve archive statistics.", 500);
      }
    }

    /* UNIVERSE COLLECTION */

    if (path === "/admin/api/universes") {
      try {
        if (request.method === "GET") {
          return await listUniverses(request, env);
        }

        if (request.method === "POST") {
          return await createUniverse(request, env, adminEmail);
        }

        return jsonError("Method not allowed.", 405);
      } catch (error) {
        return jsonError("Could not process the universe request.", 500, {
          debug: error instanceof Error ? error.message : String(error),
        });
      }
    }

    /* UNIVERSE RECORD */

    const universeMatch = path.match(
      /^\/admin\/api\/universes\/([^/]+)(?:\/(archive|deletion-check))?$/,
    );

    if (universeMatch) {
      let id: string;

      try {
        id = decodeURIComponent(universeMatch[1]);
      } catch {
        return jsonError("Invalid universe ID.", 400);
      }

      const action = universeMatch[2];

      try {
        if (action === "archive") {
          if (request.method !== "POST") return jsonError("Method not allowed.", 405);
          return await archiveUniverse(env, id, adminEmail);
        }

        if (action === "deletion-check") {
          if (request.method !== "GET") return jsonError("Method not allowed.", 405);
          return await checkUniverseDeletion(env, id);
        }

        if (request.method === "GET") {
          const universe = await getUniverse(env, id);
          if (!universe) return jsonError("Universe not found.", 404);
          return Response.json({ status: "online", universe });
        }

        if (request.method === "PATCH") {
          return await updateUniverse(request, env, id, adminEmail);
        }

        if (request.method === "DELETE") {
          return await deleteUniverse(env, id);
        }

        return jsonError("Method not allowed.", 405);
      } catch (error) {
        return jsonError("Could not process the universe request.", 500, {
          debug: error instanceof Error ? error.message : String(error),
        });
      }
    }

    /* CHARACTER COLLECTION */

    if (path === "/admin/api/characters") {
      try {
        if (request.method === "GET") {
          return await listCharacters(request, env);
        }

        if (request.method === "POST") {
          return await createCharacter(request, env, adminEmail);
        }

        return jsonError("Method not allowed.", 405);
      } catch (error) {
        return jsonError("Could not process the character request.", 500, {
          debug: error instanceof Error ? error.message : String(error),
        });
      }
    }

    /* CHARACTER VERSION ROUTES */

    const characterVersionMatch = path.match(
      /^\/admin\/api\/characters\/([^/]+)\/versions(?:\/([^/]+))?$/,
    );

    if (characterVersionMatch) {
      let characterId: string;

      try {
        characterId = decodeURIComponent(characterVersionMatch[1]);
      } catch {
        return jsonError("Invalid character ID.", 400);
      }

      const versionIdPart = characterVersionMatch[2];

      try {
        if (!versionIdPart) {
          if (request.method !== "POST") {
            return jsonError("Method not allowed.", 405);
          }

          return await createCharacterVersion(
            request, env, characterId, adminEmail,
          );
        }

        let versionId: string;
        try {
          versionId = decodeURIComponent(versionIdPart);
        } catch {
          return jsonError("Invalid version ID.", 400);
        }

        if (request.method === "GET") {
          const version = await getCharacterVersion(env, characterId, versionId);
          if (!version) return jsonError("Character version not found.", 404);
          return Response.json({ status: "online", version });
        }

        if (request.method === "PATCH") {
          return await updateCharacterVersion(
            request, env, characterId, versionId, adminEmail,
          );
        }

        return jsonError("Method not allowed.", 405);
      } catch (error) {
        return jsonError("Could not process the character version request.", 500, {
          debug: error instanceof Error ? error.message : String(error),
        });
      }
    }

    /* CHARACTER RECORD */

    const characterMatch = path.match(
      /^\/admin\/api\/characters\/([^/]+)$/,
    );

    if (characterMatch) {
      let id: string;

      try {
        id = decodeURIComponent(characterMatch[1]);
      } catch {
        return jsonError("Invalid character ID.", 400);
      }

      try {
        if (request.method === "GET") {
          const character = await getCharacter(env, id);
          if (!character) return jsonError("Character not found.", 404);

          const versions = await getCharacterVersions(env, id);

          return Response.json({
            status: "online",
            character,
            versions,
          });
        }

        if (request.method === "PATCH") {
          return await updateCharacter(request, env, id, adminEmail);
        }

        return jsonError("Method not allowed.", 405);
      } catch (error) {
        return jsonError("Could not process the character request.", 500, {
          debug: error instanceof Error ? error.message : String(error),
        });
      }
    }

    /* RELATIONSHIP COLLECTION */

    if (path === "/admin/api/relationships") {
      try {
        if (request.method === "GET") {
          return await listRelationships(request, env);
        }

        if (request.method === "POST") {
          return await createRelationship(request, env, adminEmail);
        }

        return jsonError("Method not allowed.", 405);
      } catch (error) {
        return jsonError("Could not process the relationship request.", 500, {
          debug: error instanceof Error ? error.message : String(error),
        });
      }
    }

    /* INDIVIDUAL RELATIONSHIP */

    const relationshipMatch = path.match(
      /^\/admin\/api\/relationships\/([^/]+)(?:\/(history)(?:\/([^/]+))?)?$/,
    );

    if (relationshipMatch) {
      let id: string;

      try {
        id = decodeURIComponent(relationshipMatch[1]);
      } catch {
        return jsonError("Invalid relationship ID.", 400);
      }

      const relationshipAction = relationshipMatch[2];
      const historyIdPart = relationshipMatch[3];

      try {
        if (relationshipAction === "history" && historyIdPart) {
          let historyId: string;
          try { historyId = decodeURIComponent(historyIdPart); }
          catch { return jsonError("Invalid history entry ID.", 400); }
          if (request.method === "PATCH") {
            return await updateRelationshipHistory(request, env, id, historyId);
          }
          return jsonError("Method not allowed.", 405);
        }

        if (relationshipAction === "history") {
          if (request.method === "GET") return await getRelationshipHistory(env, id);
          if (request.method === "POST") return await createRelationshipHistory(request, env, id, adminEmail);
          return jsonError("Method not allowed.", 405);
        }

        if (request.method === "GET") {
          const relationship = await getRelationship(env, id);
          if (!relationship) return jsonError("Relationship not found.", 404);

          return Response.json({
            status: "online",
            relationship,
          });
        }

        if (request.method === "PATCH") {
          return await updateRelationship(request, env, id, adminEmail);
        }

        if (request.method === "DELETE") {
          return await deleteRelationship(env, id);
        }

        return jsonError("Method not allowed.", 405);
      } catch (error) {
        return jsonError("Could not process the relationship request.", 500, {
          debug: error instanceof Error ? error.message : String(error),
        });
      }
    }

    /* PUBLIC HEALTH CHECKS */

    if (path === "/api/health") {
      try {
        const result = await env.DB
          .prepare("SELECT 1 AS connected")
          .first<{ connected: number }>();

        return Response.json({
          status: "online",
          archive: "The Nightjar Archive",
          database: result?.connected === 1 ? "connected" : "error",
          message: "The archive backend is running.",
        });
      } catch {
        return Response.json({
          status: "error",
          database: "disconnected",
          message: "The database connection failed.",
        }, { status: 500 });
      }
    }

    if (path === "/api/storage/health") {
      if (request.method !== "GET") return jsonError("Method not allowed.", 405);

      try {
        await env.MEDIA.list({ limit: 1 });

        return Response.json({
          status: "online",
          storage: "connected",
          bucket: "nightjar-media",
          message: "R2 storage is accessible.",
        });
      } catch {
        return Response.json({
          status: "error",
          storage: "disconnected",
          bucket: "nightjar-media",
          message: "R2 storage could not be accessed.",
        }, { status: 500 });
      }
    }

    if (path === "/api/backups/health") {
      if (request.method !== "GET") return jsonError("Method not allowed.", 405);

      try {
        await env.BACKUPS.list({ limit: 1 });

        return Response.json({
          status: "online",
          storage: "connected",
          bucket: "nightjar-backups",
          message: "Backup storage is accessible.",
        });
      } catch {
        return Response.json({
          status: "error",
          storage: "disconnected",
          bucket: "nightjar-backups",
          message: "Backup storage could not be accessed.",
        }, { status: 500 });
      }
    }

    return new Response("Not found", { status: 404 });
  },
};

