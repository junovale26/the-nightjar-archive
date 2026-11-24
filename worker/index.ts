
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

interface RelationshipRecord {
  id: string;
  source_record_id: string;
  target_record_id: string;
  directionality: string;
  label: string | null;
  metadata_json: string;
  universe_id: string;
  relationship_category: string;
  custom_category: string | null;
  emotional_status: string | null;
  intensity: number | null;
  description: string | null;
  history_json: string;
  custom_fields_json: string;
  link_created_at: string;
  created_at: string;
  updated_at: string;
  source_character_id: string;
  source_name: string;
  target_character_id: string;
  target_name: string;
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

const RELATIONSHIP_CATEGORIES = [
  "family",
  "romantic",
  "friendship",
  "conflict",
  "professional",
  "other",
  "custom",
] as const;

const UNIVERSE_DEPENDENCIES: DependencyCheck[] = [
  { label: "Character versions", sql: "SELECT COUNT(*) AS total FROM character_versions WHERE universe_id = ?" },
  { label: "Worldbuilding entries", sql: "SELECT COUNT(*) AS total FROM worldbuilding_entries WHERE universe_id = ?" },
  { label: "World events", sql: "SELECT COUNT(*) AS total FROM world_events WHERE universe_id = ?" },
  { label: "Timelines", sql: "SELECT COUNT(*) AS total FROM world_timelines WHERE universe_id = ?" },
  { label: "Relationships", sql: "SELECT COUNT(*) AS total FROM relationship_details WHERE universe_id = ?" },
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
  { label: "Relationship history", sql: "SELECT COUNT(*) AS total FROM relationship_history WHERE related_record_id = ?" },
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

function parseRelationshipHistory(
  value: unknown,
  fallback: unknown[] = [],
): unknown[] | null {
  if (value === undefined) return fallback;
  if (!Array.isArray(value)) return null;

  if (JSON.stringify(value).length > 50000) return null;

  return value;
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
    ? `${character.canonical_name} — ${versionName}`
    : `${character.canonical_name} — ${universe.title}`;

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
    ? `${character.canonical_name} — ${versionName}`
    : `${character.canonical_name} — ${existing.universe_title}`;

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

async function getRelationship(
  env: Env,
  id: string,
): Promise<RelationshipRecord | null> {
  return env.DB.prepare(`
    SELECT
      rl.id,
      rl.source_record_id,
      rl.target_record_id,
      rl.directionality,
      rl.label,
      rl.metadata_json,
      rl.created_at AS link_created_at,
      rd.universe_id,
      rd.relationship_category,
      rd.custom_category,
      rd.emotional_status,
      rd.intensity,
      rd.description,
      rd.history_json,
      rd.custom_fields_json,
      rd.created_at,
      rd.updated_at,
      scv.character_id AS source_character_id,
      sc.canonical_name AS source_name,
      tcv.character_id AS target_character_id,
      tc.canonical_name AS target_name
    FROM record_links rl
    INNER JOIN relationship_details rd
      ON rd.record_link_id = rl.id
    INNER JOIN character_versions scv
      ON scv.record_id = rl.source_record_id
    INNER JOIN characters sc
      ON sc.record_id = scv.character_id
    INNER JOIN character_versions tcv
      ON tcv.record_id = rl.target_record_id
    INNER JOIN characters tc
      ON tc.record_id = tcv.character_id
    WHERE rl.id = ?
      AND rl.link_type = 'relationship'
  `).bind(id).first<RelationshipRecord>();
}

async function listRelationships(
  request: Request,
  env: Env,
): Promise<Response> {
  const url = new URL(request.url);
  const universeId = url.searchParams.get("universe_id");

  if (!universeId) {
    return jsonError("A universe ID is required.", 400);
  }

  const universe = await getUniverse(env, universeId);
  if (!universe) return jsonError("Universe not found.", 404);

  const result = await env.DB.prepare(`
    SELECT
      rl.id,
      rl.source_record_id,
      rl.target_record_id,
      rl.directionality,
      rl.label,
      rl.metadata_json,
      rl.created_at AS link_created_at,
      rd.universe_id,
      rd.relationship_category,
      rd.custom_category,
      rd.emotional_status,
      rd.intensity,
      rd.description,
      rd.history_json,
      rd.custom_fields_json,
      rd.created_at,
      rd.updated_at,
      scv.character_id AS source_character_id,
      sc.canonical_name AS source_name,
      tcv.character_id AS target_character_id,
      tc.canonical_name AS target_name
    FROM record_links rl
    INNER JOIN relationship_details rd
      ON rd.record_link_id = rl.id
    INNER JOIN character_versions scv
      ON scv.record_id = rl.source_record_id
    INNER JOIN characters sc
      ON sc.record_id = scv.character_id
    INNER JOIN character_versions tcv
      ON tcv.record_id = rl.target_record_id
    INNER JOIN characters tc
      ON tc.record_id = tcv.character_id
    WHERE rl.link_type = 'relationship'
      AND rd.universe_id = ?
    ORDER BY
      sc.canonical_name COLLATE NOCASE ASC,
      tc.canonical_name COLLATE NOCASE ASC
  `).bind(universeId).all<RelationshipRecord>();

  return Response.json({
    status: "online",
    universe_id: universeId,
    relationships: result.results,
    total: result.results.length,
  });
}

async function validateRelationshipEndpoints(
  env: Env,
  universeId: string,
  sourceId: string,
  targetId: string,
): Promise<string | null> {
  if (sourceId === targetId) {
    return "A character cannot have a relationship with themselves.";
  }

  const [source, target] = await Promise.all([
    env.DB.prepare(`
      SELECT record_id FROM character_versions
      WHERE record_id = ? AND universe_id = ?
    `).bind(sourceId, universeId).first<{ record_id: string }>(),

    env.DB.prepare(`
      SELECT record_id FROM character_versions
      WHERE record_id = ? AND universe_id = ?
    `).bind(targetId, universeId).first<{ record_id: string }>(),
  ]);

  if (!source) return "The source character does not have a version in this universe.";
  if (!target) return "The target character does not have a version in this universe.";

  return null;
}

async function createRelationship(
  request: Request,
  env: Env,
): Promise<Response> {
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

  const sourceId =
    typeof body.source_record_id === "string"
      ? body.source_record_id.trim()
      : "";

  const targetId =
    typeof body.target_record_id === "string"
      ? body.target_record_id.trim()
      : "";

  if (!universeId || !sourceId || !targetId) {
    return jsonError("A universe, source character and target character are required.", 400);
  }

  const universe = await getUniverse(env, universeId);
  if (!universe) return jsonError("Universe not found.", 404);

  const endpointError = await validateRelationshipEndpoints(
    env, universeId, sourceId, targetId,
  );
  if (endpointError) return jsonError(endpointError, 400);

  const directionality = body.directionality ?? "directed";
  if (directionality !== "directed" && directionality !== "undirected") {
    return jsonError("Invalid relationship directionality.", 400);
  }

  const category = body.relationship_category ?? "other";
  if (
    typeof category !== "string" ||
    !RELATIONSHIP_CATEGORIES.includes(
      category as typeof RELATIONSHIP_CATEGORIES[number],
    )
  ) {
    return jsonError("Invalid relationship category.", 400);
  }

  const customCategory =
    typeof body.custom_category === "string"
      ? body.custom_category.trim().slice(0, 100) || null
      : null;

  if (category === "custom" && !customCategory) {
    return jsonError("A name is required for a custom relationship category.", 400);
  }

  const emotionalStatus =
    typeof body.emotional_status === "string"
      ? body.emotional_status.trim().slice(0, 160) || null
      : null;

  const intensity =
    body.intensity === undefined || body.intensity === null
      ? null
      : Number.isInteger(body.intensity) &&
        (body.intensity as number) >= 1 &&
        (body.intensity as number) <= 5
        ? body.intensity as number
        : -1;

  if (intensity === -1) {
    return jsonError("Intensity must be a number from 1 to 5.", 400);
  }

  const description =
    typeof body.description === "string"
      ? body.description.slice(0, 30000) || null
      : null;

  const history = parseRelationshipHistory(body.history);
  if (!history) return jsonError("Relationship history must be a valid list.", 400);

  const customFields = parseJsonObject(body.custom_fields);
  if (!customFields) return jsonError("Custom fields must be a JSON object.", 400);

  const metadata = parseJsonObject(body.metadata);
  if (!metadata) return jsonError("Metadata must be a JSON object.", 400);

  const label =
    typeof body.label === "string"
      ? body.label.trim().slice(0, 200) || null
      : null;

  const historyJson = JSON.stringify(history);
  const customFieldsJson = JSON.stringify(customFields);
  const metadataJson = JSON.stringify(metadata);

  if (customFieldsJson.length > 30000 || metadataJson.length > 10000) {
    return jsonError("Relationship data is too large.", 400);
  }

  const id = crypto.randomUUID();

  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO record_links (
        id, source_record_id, target_record_id,
        link_type, directionality, label, metadata_json
      )
      VALUES (?, ?, ?, 'relationship', ?, ?, ?)
    `).bind(
      id, sourceId, targetId, directionality, label, metadataJson,
    ),

    env.DB.prepare(`
      INSERT INTO relationship_details (
        record_link_id, universe_id, relationship_category,
        custom_category, emotional_status, intensity,
        description, history_json, custom_fields_json
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id, universeId, category, customCategory,
      emotionalStatus, intensity, description,
      historyJson, customFieldsJson,
    ),
  ]);

  return Response.json({
    status: "created",
    relationship: await getRelationship(env, id),
  }, { status: 201 });
}

async function updateRelationship(
  request: Request,
  env: Env,
  id: string,
): Promise<Response> {
  const existing = await getRelationship(env, id);
  if (!existing) return jsonError("Relationship not found.", 404);

  let body: Record<string, unknown>;

  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const sourceId =
    body.source_record_id === undefined
      ? existing.source_record_id
      : typeof body.source_record_id === "string"
        ? body.source_record_id.trim()
        : "";

  const targetId =
    body.target_record_id === undefined
      ? existing.target_record_id
      : typeof body.target_record_id === "string"
        ? body.target_record_id.trim()
        : "";

  const endpointError = await validateRelationshipEndpoints(
    env, existing.universe_id, sourceId, targetId,
  );
  if (endpointError) return jsonError(endpointError, 400);

  const directionality = body.directionality ?? existing.directionality;
  if (directionality !== "directed" && directionality !== "undirected") {
    return jsonError("Invalid relationship directionality.", 400);
  }

  const category = body.relationship_category ?? existing.relationship_category;
  if (
    typeof category !== "string" ||
    !RELATIONSHIP_CATEGORIES.includes(
      category as typeof RELATIONSHIP_CATEGORIES[number],
    )
  ) {
    return jsonError("Invalid relationship category.", 400);
  }

  const customCategory =
    body.custom_category === undefined
      ? existing.custom_category
      : typeof body.custom_category === "string"
        ? body.custom_category.trim().slice(0, 100) || null
        : null;

  if (category === "custom" && !customCategory) {
    return jsonError("A name is required for a custom relationship category.", 400);
  }

  const emotionalStatus =
    body.emotional_status === undefined
      ? existing.emotional_status
      : typeof body.emotional_status === "string"
        ? body.emotional_status.trim().slice(0, 160) || null
        : null;

  const intensity =
    body.intensity === undefined
      ? existing.intensity
      : body.intensity === null
        ? null
        : Number.isInteger(body.intensity) &&
          (body.intensity as number) >= 1 &&
          (body.intensity as number) <= 5
          ? body.intensity as number
          : -1;

  if (intensity === -1) {
    return jsonError("Intensity must be a number from 1 to 5.", 400);
  }

  const description =
    body.description === undefined
      ? existing.description
      : typeof body.description === "string"
        ? body.description.slice(0, 30000) || null
        : null;

  let historyJson = existing.history_json;
  if (body.history !== undefined) {
    const history = parseRelationshipHistory(body.history);
    if (!history) return jsonError("Relationship history must be a valid list.", 400);
    historyJson = JSON.stringify(history);
  }

  let customFieldsJson = existing.custom_fields_json;
  if (body.custom_fields !== undefined) {
    const fields = parseJsonObject(body.custom_fields);
    if (!fields) return jsonError("Custom fields must be a JSON object.", 400);
    customFieldsJson = JSON.stringify(fields);
    if (customFieldsJson.length > 30000) {
      return jsonError("Custom fields are too large.", 400);
    }
  }

  let metadataJson = existing.metadata_json;
  if (body.metadata !== undefined) {
    const metadata = parseJsonObject(body.metadata);
    if (!metadata) return jsonError("Metadata must be a JSON object.", 400);
    metadataJson = JSON.stringify(metadata);
    if (metadataJson.length > 10000) {
      return jsonError("Metadata is too large.", 400);
    }
  }

  const label =
    body.label === undefined
      ? existing.label
      : typeof body.label === "string"
        ? body.label.trim().slice(0, 200) || null
        : null;

  await env.DB.batch([
    env.DB.prepare(`
      UPDATE record_links
      SET source_record_id = ?,
          target_record_id = ?,
          directionality = ?,
          label = ?,
          metadata_json = ?
      WHERE id = ? AND link_type = 'relationship'
    `).bind(
      sourceId, targetId, directionality,
      label, metadataJson, id,
    ),

    env.DB.prepare(`
      UPDATE relationship_details
      SET relationship_category = ?,
          custom_category = ?,
          emotional_status = ?,
          intensity = ?,
          description = ?,
          history_json = ?,
          custom_fields_json = ?,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE record_link_id = ?
    `).bind(
      category, customCategory, emotionalStatus,
      intensity, description, historyJson,
      customFieldsJson, id,
    ),
  ]);

  return Response.json({
    status: "updated",
    relationship: await getRelationship(env, id),
  });
}

async function deleteRelationship(
  env: Env,
  id: string,
): Promise<Response> {
  const existing = await getRelationship(env, id);
  if (!existing) return jsonError("Relationship not found.", 404);

  const result = await env.DB.prepare(`
    DELETE FROM record_links
    WHERE id = ? AND link_type = 'relationship'
  `).bind(id).run();

  if (result.meta.changes !== 1) {
    return jsonError("The relationship could not be deleted.", 409);
  }

  return Response.json({
    status: "deleted",
    deleted: {
      id: existing.id,
      source_name: existing.source_name,
      target_name: existing.target_name,
    },
    message: "The relationship was deleted. Neither character was affected.",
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
          return await createRelationship(request, env);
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
      /^\/admin\/api\/relationships\/([^/]+)$/,
    );

    if (relationshipMatch) {
      let id: string;

      try {
        id = decodeURIComponent(relationshipMatch[1]);
      } catch {
        return jsonError("Invalid relationship ID.", 400);
      }

      try {
        if (request.method === "GET") {
          const relationship = await getRelationship(env, id);
          if (!relationship) return jsonError("Relationship not found.", 404);

          return Response.json({
            status: "online",
            relationship,
          });
        }

        if (request.method === "PATCH") {
          return await updateRelationship(request, env, id);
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

