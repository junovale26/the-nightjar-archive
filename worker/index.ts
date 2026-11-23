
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

interface DependencyCheck {
  label: string;
  sql: string;
}

interface ForeignKeyReference {
  parent_table: string;
  child_column: string;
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
  {
    label: "Character versions",
    sql: "SELECT COUNT(*) AS total FROM character_versions WHERE universe_id = ?",
  },
  {
    label: "Worldbuilding entries",
    sql: "SELECT COUNT(*) AS total FROM worldbuilding_entries WHERE universe_id = ?",
  },
  {
    label: "World events",
    sql: "SELECT COUNT(*) AS total FROM world_events WHERE universe_id = ?",
  },
  {
    label: "Timelines",
    sql: "SELECT COUNT(*) AS total FROM world_timelines WHERE universe_id = ?",
  },
  {
    label: "Relationships",
    sql: "SELECT COUNT(*) AS total FROM relationship_connections WHERE universe_id = ?",
  },
  {
    label: "Custom tags",
    sql: "SELECT COUNT(*) AS total FROM tags WHERE universe_id = ?",
  },
  {
    label: "Custom categories",
    sql: "SELECT COUNT(*) AS total FROM worldbuilding_categories WHERE universe_id = ?",
  },
  {
    label: "Custom field definitions",
    sql: "SELECT COUNT(*) AS total FROM custom_field_definitions WHERE scope_universe_id = ?",
  },
  {
    label: "Content warning definitions",
    sql: "SELECT COUNT(*) AS total FROM content_warning_definitions WHERE universe_id = ?",
  },
  {
    label: "Archive references",
    sql: "SELECT COUNT(*) AS total FROM archive_references WHERE source_record_id = ? OR target_record_id = ?",
  },
  {
    label: "Record links",
    sql: "SELECT COUNT(*) AS total FROM record_links WHERE source_record_id = ? OR target_record_id = ?",
  },
  {
    label: "Media galleries",
    sql: "SELECT COUNT(*) AS total FROM media_galleries WHERE owner_record_id = ?",
  },
  {
    label: "Media associations",
    sql: "SELECT COUNT(*) AS total FROM media_asset_links WHERE record_id = ?",
  },
  {
    label: "Design assignments",
    sql: "SELECT COUNT(*) AS total FROM design_assignments WHERE owner_record_id = ?",
  },
  {
    label: "Discovery placements",
    sql: "SELECT COUNT(*) AS total FROM discovery_section_items WHERE record_id = ?",
  },
  {
    label: "Page placements",
    sql: "SELECT COUNT(*) AS total FROM page_section_placements WHERE owner_record_id = ?",
  },
  {
    label: "Search documents",
    sql: "SELECT COUNT(*) AS total FROM search_documents WHERE record_id = ?",
  },
  {
    label: "Search suggestions",
    sql: "SELECT COUNT(*) AS total FROM search_suggestions WHERE target_record_id = ?",
  },
  {
    label: "Community comments",
    sql: "SELECT COUNT(*) AS total FROM community_comments WHERE record_id = ?",
  },
  {
    label: "Community kudos",
    sql: "SELECT COUNT(*) AS total FROM community_kudos WHERE record_id = ?",
  },
  {
    label: "Content blocks",
    sql: "SELECT COUNT(*) AS total FROM record_blocks WHERE record_id = ?",
  },
  {
    label: "Activity log references",
    sql: "SELECT COUNT(*) AS total FROM admin_activity_log WHERE target_record_id = ?",
  },
  {
    label: "Notification references",
    sql: "SELECT COUNT(*) AS total FROM admin_notifications WHERE target_record_id = ?",
  },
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
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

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
    ) {
      return null;
    }

    if (
      typeof claims.nbf === "number" &&
      claims.nbf > now
    ) {
      return null;
    }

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
      new TextEncoder().encode(
        `${parts[0]}.${parts[1]}`,
      ),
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
    .slice(0, 100) || "universe";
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

async function getUniverse(
  env: Env,
  id: string,
): Promise<UniverseRecord | null> {
  return env.DB.prepare(`
    SELECT
      ar.id,
      ar.record_type,
      ar.title,
      ar.slug,
      ar.status,
      ar.visibility,
      ar.summary,
      ar.created_at,
      ar.updated_at,
      ar.published_at,
      ar.archived_at,
      u.category,
      u.description,
      u.sort_order,
      u.theme_key,
      u.settings_json
    FROM archive_records ar
    INNER JOIN universes u
      ON u.record_id = ar.id
    WHERE ar.id = ?
      AND ar.record_type = 'universe'
  `)
    .bind(id)
    .first<UniverseRecord>();
}

async function listUniverses(
  request: Request,
  env: Env,
): Promise<Response> {
  const url = new URL(request.url);
  const status = url.searchParams.get("status");
  const search = url.searchParams.get("q")?.trim();

  if (
    status &&
    !STATUSES.includes(status as typeof STATUSES[number])
  ) {
    return jsonError("Invalid status filter.", 400);
  }

  let sql = `
    SELECT
      ar.id,
      ar.record_type,
      ar.title,
      ar.slug,
      ar.status,
      ar.visibility,
      ar.summary,
      ar.created_at,
      ar.updated_at,
      ar.published_at,
      ar.archived_at,
      u.category,
      u.description,
      u.sort_order,
      u.theme_key,
      u.settings_json
    FROM archive_records ar
    INNER JOIN universes u
      ON u.record_id = ar.id
    WHERE ar.record_type = 'universe'
  `;

  const params: string[] = [];

  if (status) {
    sql += " AND ar.status = ?";
    params.push(status);
  }

  if (search) {
    sql += " AND (ar.title LIKE ? OR ar.description LIKE ?)";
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
    return jsonError(
      "A title between 1 and 160 characters is required.",
      400,
    );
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

  if (!STATUSES.includes(status as typeof STATUSES[number])) {
    return jsonError("Invalid publication status.", 400);
  }

  if (
    !VISIBILITIES.includes(
      visibility as typeof VISIBILITIES[number],
    )
  ) {
    return jsonError("Invalid visibility setting.", 400);
  }

  if (status === "published" && visibility === "private") {
    return jsonError(
      "Published universes must be public or unlisted.",
      400,
    );
  }

  if (visibility === "public" && status !== "published") {
    return jsonError(
      "A public universe must have published status.",
      400,
    );
  }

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

  const settings =
    body.settings !== null &&
    typeof body.settings === "object" &&
    !Array.isArray(body.settings)
      ? body.settings
      : {};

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
    `).bind(
      id, category, description,
      sortOrder, themeKey, settingsJson,
    ),
  ]);

  return Response.json(
    {
      status: "created",
      universe: await getUniverse(env, id),
    },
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

  if (!existing) {
    return jsonError("Universe not found.", 404);
  }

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

  const slug = body.slug === undefined
    ? existing.slug ?? slugify(title)
    : typeof body.slug === "string" && body.slug.trim()
      ? body.slug
      : title;

  const finalSlug = await uniqueSlug(env, slug, id);
  const status = body.status ?? existing.status;
  const visibility = body.visibility ?? existing.visibility;

  if (!STATUSES.includes(status as typeof STATUSES[number])) {
    return jsonError("Invalid publication status.", 400);
  }

  if (
    !VISIBILITIES.includes(
      visibility as typeof VISIBILITIES[number],
    )
  ) {
    return jsonError("Invalid visibility setting.", 400);
  }

  if (status === "published" && visibility === "private") {
    return jsonError(
      "Published universes must be public or unlisted.",
      400,
    );
  }

  if (visibility === "public" && status !== "published") {
    return jsonError(
      "A public universe must have published status.",
      400,
    );
  }

  const finalVisibility =
    status === "archived" ? "private" : visibility;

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

  if (sortOrder === null) {
    return jsonError("Invalid sort order.", 400);
  }

  let settingsJson = existing.settings_json;

  if (body.settings !== undefined) {
    if (
      body.settings === null ||
      typeof body.settings !== "object" ||
      Array.isArray(body.settings)
    ) {
      return jsonError("Settings must be a JSON object.", 400);
    }

    settingsJson = JSON.stringify(body.settings);

    if (settingsJson.length > 20000) {
      return jsonError("Universe settings are too large.", 400);
    }
  }

  await env.DB.batch([
    env.DB.prepare(`
      UPDATE archive_records
      SET
        title = ?,
        slug = ?,
        status = ?,
        visibility = ?,
        summary = ?,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
        published_at = CASE
          WHEN ? = 'published' AND status <> 'published'
            THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          ELSE published_at
        END,
        archived_at = CASE
          WHEN ? = 'archived'
            THEN COALESCE(
              archived_at,
              strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
            )
          ELSE NULL
        END,
        updated_by = ?
      WHERE id = ? AND record_type = 'universe'
    `).bind(
      title, finalSlug, status, finalVisibility,
      summary, status, status, email, id,
    ),

    env.DB.prepare(`
      UPDATE universes
      SET
        category = ?,
        description = ?,
        sort_order = ?,
        theme_key = ?,
        settings_json = ?
      WHERE record_id = ?
    `).bind(
      category, description, sortOrder,
      themeKey, settingsJson, id,
    ),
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

  if (!existing) {
    return jsonError("Universe not found.", 404);
  }

  await env.DB.prepare(`
    UPDATE archive_records
    SET
      status = 'archived',
      visibility = 'private',
      archived_at = COALESCE(
        archived_at,
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      ),
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
      updated_by = ?
    WHERE id = ? AND record_type = 'universe'
  `)
    .bind(email, id)
    .run();

  return Response.json({
    status: "archived",
    universe: await getUniverse(env, id),
  });
}

/*
 * Quotes an identifier obtained from sqlite_master.
 * Identifiers are never accepted from a request.
 */
function quoteIdentifier(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/*
 * Finds every foreign-key relationship pointing to either
 * archive_records or universes, then counts matching rows.
 *
 * The universes row belonging to the universe being checked
 * is excluded because it is the record's own subtype row.
 */
async function getForeignKeyDependencies(
  env: Env,
  id: string,
): Promise<Array<{ label: string; total: number }>> {
  const tables = await env.DB.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
  `).all<{ name: string }>();

  const checks: Array<Promise<{
    label: string;
    total: number;
  } | null>> = [];

  for (const table of tables.results) {
    const references = await env.DB.prepare(`
      SELECT
        "table" AS parent_table,
        "from" AS child_column
      FROM pragma_foreign_key_list('${table.name.replace(/'/g, "''")}')
      WHERE "table" IN ('archive_records', 'universes')
      `)
      .bind(table.name)
      .all<ForeignKeyReference>();

    for (const reference of references.results) {
      if (
        table.name === "universes" &&
        reference.parent_table === "archive_records"
      ) {
        continue;
      }

      if (!reference.child_column) continue;

      const sql = `
        SELECT COUNT(*) AS total
        FROM ${quoteIdentifier(table.name)}
        WHERE ${quoteIdentifier(reference.child_column)} = ?
      `;

      checks.push(
        env.DB.prepare(sql)
          .bind(id)
          .first<{ total: number }>()
          .then((result) => {
            const total = result?.total ?? 0;

            return total > 0
              ? {
                  label: `${table.name}.${reference.child_column}`,
                  total,
                }
              : null;
          }),
      );
    }
  }

  const results = await Promise.all(checks);
  return results.filter(
    (item): item is { label: string; total: number } =>
      item !== null,
  );
}

async function getUniverseDependencies(
  env: Env,
  id: string,
): Promise<Array<{ label: string; total: number }>> {
  const staticResults = await Promise.all(
    UNIVERSE_DEPENDENCIES.map(async (dependency) => {
      const statement = env.DB.prepare(dependency.sql);

      const result = dependency.sql.includes(
        "source_record_id = ? OR target_record_id = ?",
      )
        ? await statement.bind(id, id).first<{ total: number }>()
        : await statement.bind(id).first<{ total: number }>();

      return {
        label: dependency.label,
        total: result?.total ?? 0,
      };
    }),
  );

  const foreignKeyResults =
    await getForeignKeyDependencies(env, id);

  const combined = [
    ...staticResults,
    ...foreignKeyResults,
  ];

  return combined.filter((item) => item.total > 0);
}

async function checkUniverseDeletion(
  env: Env,
  id: string,
): Promise<Response> {
  const existing = await getUniverse(env, id);

  if (!existing) {
    return jsonError("Universe not found.", 404);
  }

  try {
    const dependencies = await getUniverseDependencies(env, id);

    return Response.json({
      status: "checked",
      universe: {
        id: existing.id,
        title: existing.title,
        status: existing.status,
      },
      can_delete: dependencies.length === 0,
      checked_dependency_count:
        UNIVERSE_DEPENDENCIES.length,
      checked_foreign_key_relationships: true,
      dependencies,
      message: dependencies.length === 0
        ? "No linked records were found. This universe appears safe to delete."
        : "Linked records were found. This universe cannot be safely deleted.",
    });
    } catch (error) {
    return jsonError(
      "The universe check failed.",
      500,
      {
        debug: error instanceof Error
          ? error.message
          : String(error),
      },
    );
  }

/*
 * Permanent deletion:
 * - Requires an exact title confirmation.
 * - Only targets archive records of type universe.
 * - Rechecks all known and foreign-key dependencies.
 * - Refuses deletion if any check fails.
 * - Returns an error if the database refuses the deletion.
 */
async function deleteUniverse(
  request: Request,
  env: Env,
  id: string,
): Promise<Response> {
  const existing = await getUniverse(env, id);

  if (!existing) {
    return jsonError("Universe not found.", 404);
  }

  let body: Record<string, unknown>;

  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return jsonError(
      "A confirmation request is required.",
      400,
    );
  }

  if (
    typeof body.confirm_title !== "string" ||
    body.confirm_title !== existing.title
  ) {
    return jsonError(
      "The confirmation title does not match. Nothing was deleted.",
      400,
    );
  }

  try {
    const dependencies = await getUniverseDependencies(env, id);

    if (dependencies.length > 0) {
      return jsonError(
        "This universe has linked records and cannot be deleted.",
        409,
        { dependencies },
      );
    }

    /*
     * Confirm the record still exists as a universe immediately
     * before attempting the deletion.
     */
    const stillExists = await getUniverse(env, id);

    if (!stillExists || stillExists.title !== existing.title) {
      return jsonError(
        "The universe changed during the deletion check. Nothing was deleted.",
        409,
      );
    }

    const result = await env.DB.prepare(`
      DELETE FROM archive_records
      WHERE id = ?
        AND record_type = 'universe'
        AND EXISTS (
          SELECT 1
          FROM universes
          WHERE universes.record_id = archive_records.id
        )
    `)
      .bind(id)
      .run();

    if ((result.meta.changes ?? 0) !== 1) {
      return jsonError(
        "The universe was not deleted. It may have changed or already been removed.",
        409,
      );
    }

    return Response.json({
      status: "deleted",
      id,
      title: existing.title,
      message: "The universe was permanently deleted.",
    });
  } catch {
    return jsonError(
      "The database refused the deletion or a safety check failed. No successful deletion was confirmed.",
      409,
    );
  }
}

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

    if (path === "/admin/api/overview") {
      if (request.method !== "GET") {
        return jsonError("Method not allowed.", 405);
      }

      try {
        const [
          universes,
          characters,
          works,
          media,
        ] = await Promise.all([
          env.DB.prepare(
            "SELECT COUNT(*) AS total FROM universes",
          ).first<{ total: number }>(),

          env.DB.prepare(
            "SELECT COUNT(*) AS total FROM characters",
          ).first<{ total: number }>(),

          env.DB.prepare(
            "SELECT COUNT(*) AS total FROM literature_works",
          ).first<{ total: number }>(),

          env.DB.prepare(
            "SELECT COUNT(*) AS total FROM media_assets",
          ).first<{ total: number }>(),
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
        return jsonError(
          "Could not retrieve archive statistics.",
          500,
        );
      }
    }

    if (path === "/admin/api/universes") {
      try {
        if (request.method === "GET") {
          return await listUniverses(request, env);
        }

        if (request.method === "POST") {
          return await createUniverse(
            request,
            env,
            adminEmail,
          );
        }

        return jsonError("Method not allowed.", 405);
      } catch {
        return jsonError(
          "Could not process the universe request.",
          500,
        );
      }
    }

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
          if (request.method !== "POST") {
            return jsonError("Method not allowed.", 405);
          }

          return await archiveUniverse(
            env,
            id,
            adminEmail,
          );
        }

        if (action === "deletion-check") {
          if (request.method !== "GET") {
            return jsonError("Method not allowed.", 405);
          }

          return await checkUniverseDeletion(env, id);
        }

        if (request.method === "GET") {
          const universe = await getUniverse(env, id);

          if (!universe) {
            return jsonError("Universe not found.", 404);
          }

          return Response.json({
            status: "online",
            universe,
          });
        }

        if (request.method === "PATCH") {
          return await updateUniverse(
            request,
            env,
            id,
            adminEmail,
          );
        }

        if (request.method === "DELETE") {
          return await deleteUniverse(
            request,
            env,
            id,
          );
        }

        return jsonError("Method not allowed.", 405);
      } catch {
        return jsonError(
          "Could not process the universe request.",
          500,
        );
      }
    }

    if (path === "/api/health") {
      try {
        const result = await env.DB
          .prepare("SELECT 1 AS connected")
          .first<{ connected: number }>();

        return Response.json({
          status: "online",
          archive: "The Nightjar Archive",
          database:
            result?.connected === 1 ? "connected" : "error",
          message: "The archive backend is running.",
        });
      } catch {
        return Response.json(
          {
            status: "error",
            database: "disconnected",
            message: "The database connection failed.",
          },
          { status: 500 },
        );
      }
    }

    if (path === "/api/storage/health") {
      if (request.method !== "GET") {
        return jsonError("Method not allowed.", 405);
      }

      try {
        await env.MEDIA.list({ limit: 1 });

        return Response.json({
          status: "online",
          storage: "connected",
          bucket: "nightjar-media",
          message: "R2 storage is accessible.",
        });
      } catch {
        return Response.json(
          {
            status: "error",
            storage: "disconnected",
            bucket: "nightjar-media",
            message: "R2 storage could not be accessed.",
          },
          { status: 500 },
        );
      }
    }

    if (path === "/api/backups/health") {
      if (request.method !== "GET") {
        return jsonError("Method not allowed.", 405);
      }

      try {
        await env.BACKUPS.list({ limit: 1 });

        return Response.json({
          status: "online",
          storage: "connected",
          bucket: "nightjar-backups",
          message: "Backup storage is accessible.",
        });
      } catch {
        return Response.json(
          {
            status: "error",
            storage: "disconnected",
            bucket: "nightjar-backups",
            message: "Backup storage could not be accessed.",
          },
          { status: 500 },
        );
      }
    }

    return new Response("Not found", { status: 404 });
  },
};

