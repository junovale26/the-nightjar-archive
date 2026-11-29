
interface MediaEnv {
  DB: D1Database;
  MEDIA: R2Bucket;
}

interface MediaAsset {
  id: string;
  original_filename: string;
  display_name: string | null;
  mime_type: string;
  file_extension: string | null;
  storage_provider: string;
  storage_bucket: string;
  storage_key: string;
  file_size_bytes: number;
  width: number | null;
  height: number | null;
  checksum: string | null;
  asset_type: string;
  processing_status: string;
  alt_text: string | null;
  default_caption: string | null;
  credit: string | null;
  source: string | null;
  metadata_json: string;
  visibility: string;
  is_spoiler: number;
  warnings_json: string;
  uploaded_at: string;
  updated_at: string;
}

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "image/gif": "image",
  "image/avif": "image",
  "audio/mpeg": "audio",
  "audio/wav": "audio",
  "audio/ogg": "audio",
  "audio/mp4": "audio",
  "video/mp4": "video",
  "video/webm": "video",
  "application/pdf": "document",
  "text/plain": "document",
};

function mediaError(message: string, status: number): Response {
  return Response.json({ status: "error", message }, { status });
}

function cleanFilename(value: string): string {
  return value
    .replace(/[\\/]/g, "_")
    .replace(/[^\w.\- ()]/g, "")
    .trim()
    .slice(0, 180) || "upload";
}

function extensionOf(filename: string): string | null {
  const match = filename.match(/\.([a-zA-Z0-9]{1,12})$/);
  return match ? match[1].toLowerCase() : null;
}

function parseWarnings(value: unknown): string[] | null {
  if (value === undefined) return null;
  if (!Array.isArray(value)) return null;

  return value
    .filter((item): item is string => typeof item === "string")
    .map(item => item.trim().slice(0, 160))
    .filter(Boolean)
    .slice(0, 30);
}

function safeJsonArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function listMedia(
  request: Request,
  env: MediaEnv,
): Promise<Response> {
  const url = new URL(request.url);
  const search = (url.searchParams.get("q") || "").trim().slice(0, 120);
  const type = url.searchParams.get("type") || "";
  const visibility = url.searchParams.get("visibility") || "";
  const limit = Math.min(
    Math.max(Number(url.searchParams.get("limit")) || 40, 1),
    100,
  );
  const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);

  const conditions: string[] = [];
  const bindings: unknown[] = [];

  if (search) {
    conditions.push(
      "(original_filename LIKE ? OR display_name LIKE ? OR alt_text LIKE ? OR default_caption LIKE ?)",
    );
    const term = `%${search}%`;
    bindings.push(term, term, term, term);
  }

  if (type && ["image", "audio", "video", "document", "other"].includes(type)) {
    conditions.push("asset_type = ?");
    bindings.push(type);
  }

  if (visibility && ["private", "unlisted", "public"].includes(visibility)) {
    conditions.push("visibility = ?");
    bindings.push(visibility);
  }

  const where = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const countQuery = env.DB.prepare(
    `SELECT COUNT(*) AS total FROM media_assets ${where}`,
  );

  const listQuery = env.DB.prepare(`
    SELECT *
    FROM media_assets
    ${where}
    ORDER BY uploaded_at DESC
    LIMIT ? OFFSET ?
  `);

  const [count, rows] = await Promise.all([
    countQuery.bind(...bindings).first<{ total: number }>(),
    listQuery.bind(...bindings, limit, offset).all<MediaAsset>(),
  ]);

  return Response.json({
    status: "online",
    assets: rows.results.map(asset => ({
      ...asset,
      is_spoiler: Boolean(asset.is_spoiler),
      warnings: safeJsonArray(asset.warnings_json),
      file_url: `/admin/api/media/${encodeURIComponent(asset.id)}/file`,
    })),
    pagination: {
      total: count?.total ?? 0,
      limit,
      offset,
      has_more: offset + rows.results.length < (count?.total ?? 0),
    },
  });
}

async function uploadMedia(
  request: Request,
  env: MediaEnv,
): Promise<Response> {
  let form: FormData;

  try {
    form = await request.formData();
  } catch {
    return mediaError("The upload form could not be read.", 400);
  }

  const file = form.get("file");

  if (!(file instanceof File)) {
    return mediaError("Choose a file to upload.", 400);
  }

  if (file.size === 0) {
    return mediaError("The selected file is empty.", 400);
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return mediaError("Files must be 25 MB or smaller.", 413);
  }

  const mimeType = file.type.toLowerCase();
  const assetType = ALLOWED_TYPES[mimeType];

  if (!assetType) {
    return mediaError(
      "This file type is not supported. Accepted formats include common images, audio, video, PDF and plain text.",
      415,
    );
  }

  const originalFilename = cleanFilename(file.name);
  const extension = extensionOf(originalFilename);
  const id = crypto.randomUUID();
  const storageKey = `uploads/${id}${extension ? `.${extension}` : ""}`;

  const displayName = String(form.get("display_name") || "")
    .trim()
    .slice(0, 180) || null;

  const altText = String(form.get("alt_text") || "")
    .trim()
    .slice(0, 1000) || null;

  const caption = String(form.get("default_caption") || "")
    .trim()
    .slice(0, 2000) || null;

  const credit = String(form.get("credit") || "")
    .trim()
    .slice(0, 500) || null;

  const source = String(form.get("source") || "")
    .trim()
    .slice(0, 1000) || null;

  const visibilityValue = String(form.get("visibility") || "private");
  const visibility = ["private", "unlisted", "public"].includes(visibilityValue)
    ? visibilityValue
    : "private";

  const isSpoiler = form.get("is_spoiler") === "true" ? 1 : 0;

  let warnings: string[] = [];
  const warningsValue = form.get("warnings");

  if (typeof warningsValue === "string" && warningsValue.trim()) {
    try {
      const parsed = JSON.parse(warningsValue);
      warnings = parseWarnings(parsed) || [];
    } catch {
      return mediaError("Warnings must be a valid list.", 400);
    }
  }

  const bytes = await file.arrayBuffer();
  const checksumBuffer = await crypto.subtle.digest("SHA-256", bytes);
  const checksum = Array.from(new Uint8Array(checksumBuffer))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  try {
    await env.MEDIA.put(storageKey, bytes, {
      httpMetadata: {
        contentType: mimeType,
        contentDisposition: `inline; filename="${originalFilename.replace(/["\\]/g, "")}"`,
      },
      customMetadata: {
        assetId: id,
        originalFilename,
      },
    });
  } catch {
    return mediaError("The file could not be saved to media storage.", 502);
  }

  try {
    await env.DB.prepare(`
      INSERT INTO media_assets (
        id, original_filename, display_name, mime_type,
        file_extension, storage_provider, storage_bucket,
        storage_key, file_size_bytes, checksum, asset_type,
        processing_status, alt_text, default_caption,
        credit, source, visibility, is_spoiler, warnings_json
      ) VALUES (
        ?, ?, ?, ?, ?, 'cloudflare_r2', 'nightjar-media',
        ?, ?, ?, ?, 'ready', ?, ?, ?, ?, ?, ?, ?
      )
    `).bind(
      id,
      originalFilename,
      displayName,
      mimeType,
      extension,
      storageKey,
      file.size,
      checksum,
      assetType,
      altText,
      caption,
      credit,
      source,
      visibility,
      isSpoiler,
      JSON.stringify(warnings),
    ).run();
  } catch {
    await env.MEDIA.delete(storageKey);
    return mediaError(
      "The file reached storage, but its archive record could not be created. The stored file has been cleaned up.",
      500,
    );
  }

  return Response.json({
    status: "created",
    asset: {
      id,
      original_filename: originalFilename,
      display_name: displayName,
      mime_type: mimeType,
      file_extension: extension,
      file_size_bytes: file.size,
      checksum,
      asset_type: assetType,
      processing_status: "ready",
      alt_text: altText,
      default_caption: caption,
      credit,
      source,
      visibility,
      is_spoiler: Boolean(isSpoiler),
      warnings,
      file_url: `/admin/api/media/${encodeURIComponent(id)}/file`,
    },
  }, { status: 201 });
}

async function getMediaFile(
  env: MediaEnv,
  asset: MediaAsset,
): Promise<Response> {
  const object = await env.MEDIA.get(asset.storage_key);

  if (!object) {
    return mediaError("The stored file could not be found.", 404);
  }

  const filename = asset.original_filename.replace(/["\\]/g, "");

  return new Response(object.body, {
    headers: {
      "Content-Type": asset.mime_type,
      "Content-Length": String(asset.file_size_bytes),
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function updateMedia(
  request: Request,
  env: MediaEnv,
  id: string,
): Promise<Response> {
  let body: Record<string, unknown>;

  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return mediaError("The update request was not valid JSON.", 400);
  }

  const existing = await env.DB.prepare(
    "SELECT * FROM media_assets WHERE id = ?",
  ).bind(id).first<MediaAsset>();

  if (!existing) return mediaError("Media asset not found.", 404);

  const displayName = body.display_name === undefined
    ? existing.display_name
    : typeof body.display_name === "string"
      ? body.display_name.trim().slice(0, 180) || null
      : null;

  const altText = body.alt_text === undefined
    ? existing.alt_text
    : typeof body.alt_text === "string"
      ? body.alt_text.trim().slice(0, 1000) || null
      : null;

  const caption = body.default_caption === undefined
    ? existing.default_caption
    : typeof body.default_caption === "string"
      ? body.default_caption.trim().slice(0, 2000) || null
      : null;

  const credit = body.credit === undefined
    ? existing.credit
    : typeof body.credit === "string"
      ? body.credit.trim().slice(0, 500) || null
      : null;

  const source = body.source === undefined
    ? existing.source
    : typeof body.source === "string"
      ? body.source.trim().slice(0, 1000) || null
      : null;

  const visibility = body.visibility === undefined
    ? existing.visibility
    : body.visibility;

  if (!["private", "unlisted", "public"].includes(String(visibility))) {
    return mediaError("Choose private, unlisted or public visibility.", 400);
  }

  const isSpoiler = body.is_spoiler === undefined
    ? existing.is_spoiler
    : body.is_spoiler === true || body.is_spoiler === 1 ? 1
    : body.is_spoiler === false || body.is_spoiler === 0 ? 0
    : null;

  if (isSpoiler === null) {
    return mediaError("The spoiler setting must be true or false.", 400);
  }

  const warnings = body.warnings === undefined
    ? safeJsonArray(existing.warnings_json)
    : parseWarnings(body.warnings);

  if (!warnings) {
    return mediaError("Warnings must be a list of text values.", 400);
  }

  await env.DB.prepare(`
    UPDATE media_assets
    SET display_name = ?,
        alt_text = ?,
        default_caption = ?,
        credit = ?,
        source = ?,
        visibility = ?,
        is_spoiler = ?,
        warnings_json = ?,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?
  `).bind(
    displayName,
    altText,
    caption,
    credit,
    source,
    visibility,
    isSpoiler,
    JSON.stringify(warnings),
    id,
  ).run();

  return Response.json({
    status: "updated",
    message: "Media details saved.",
    asset: {
      id,
      display_name: displayName,
      alt_text: altText,
      default_caption: caption,
      credit,
      source,
      visibility,
      is_spoiler: Boolean(isSpoiler),
      warnings,
    },
  });
}

async function deleteMedia(
  env: MediaEnv,
  id: string,
): Promise<Response> {
  const asset = await env.DB.prepare(
    "SELECT * FROM media_assets WHERE id = ?",
  ).bind(id).first<MediaAsset>();

  if (!asset) return mediaError("Media asset not found.", 404);

  try {
    await env.MEDIA.delete(asset.storage_key);
  } catch {
    return mediaError(
      "The file could not be removed from storage. Its archive record has been left untouched.",
      502,
    );
  }

  try {
    await env.DB.prepare(
      "DELETE FROM media_assets WHERE id = ?",
    ).bind(id).run();
  } catch {
    return mediaError(
      "The stored file was removed, but its database record could not be deleted. Please contact the archive administrator.",
      500,
    );
  }

  return Response.json({
    status: "deleted",
    deleted_id: id,
    message: "The media asset and its file have been deleted.",
  });
}

export async function handleAdminMedia(
  request: Request,
  env: MediaEnv,
  path: string,
): Promise<Response | null> {
  if (path === "/admin/api/media") {
    if (request.method === "GET") return listMedia(request, env);
    if (request.method === "POST") return uploadMedia(request, env);
    return mediaError("Method not allowed.", 405);
  }

  const match = path.match(
    /^\/admin\/api\/media\/([^/]+)(?:\/(file))?\/?$/,
  );

  if (!match) return null;

  let id: string;

  try {
    id = decodeURIComponent(match[1]);
  } catch {
    return mediaError("Invalid media asset ID.", 400);
  }

  const action = match[2];

  const asset = await env.DB.prepare(
    "SELECT * FROM media_assets WHERE id = ?",
  ).bind(id).first<MediaAsset>();

  if (!asset) return mediaError("Media asset not found.", 404);

  if (action === "file") {
    if (request.method !== "GET") {
      return mediaError("Method not allowed.", 405);
    }
    return getMediaFile(env, asset);
  }

  if (request.method === "PATCH") {
    return updateMedia(request, env, id);
  }

  if (request.method === "DELETE") {
    return deleteMedia(env, id);
  }

  if (request.method === "GET") {
    return Response.json({
      status: "online",
      asset: {
        ...asset,
        is_spoiler: Boolean(asset.is_spoiler),
        warnings: safeJsonArray(asset.warnings_json),
        file_url: `/admin/api/media/${encodeURIComponent(id)}/file`,
      },
    });
  }

  return mediaError("Method not allowed.", 405);
}
