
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

let cachedAccessKeys: AccessJwk[] | null = null;
let accessKeysCachedAt = 0;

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
): Promise<boolean> {
  try {
    const token = request.headers.get(
      "Cf-Access-Jwt-Assertion",
    );

    if (!token) return false;

    const parts = token.split(".");

    if (parts.length !== 3) return false;

    const header = JSON.parse(
      new TextDecoder().decode(
        decodeBase64Url(parts[0]),
      ),
    ) as Record<string, unknown>;

    const claims = JSON.parse(
      new TextDecoder().decode(
        decodeBase64Url(parts[1]),
      ),
    ) as Record<string, unknown>;

    if (header.alg !== "RS256") return false;
    if (typeof header.kid !== "string") return false;

    if (claims.iss !== ACCESS_ISSUER) return false;

    const audience = claims.aud;
    const audienceIsValid =
      audience === ACCESS_AUDIENCE ||
      (
        Array.isArray(audience) &&
        audience.includes(ACCESS_AUDIENCE)
      );

    if (!audienceIsValid) return false;

    if (
      typeof claims.exp !== "number" ||
      claims.exp <= Math.floor(Date.now() / 1000)
    ) {
      return false;
    }

    if (
      typeof claims.nbf === "number" &&
      claims.nbf > Math.floor(Date.now() / 1000)
    ) {
      return false;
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

    if (!signingKey) return false;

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

    const signature = decodeBase64Url(parts[2]);

    const signedContent = new TextEncoder().encode(
      `${parts[0]}.${parts[1]}`,
    );

    return await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      publicKey,
      signature,
      signedContent,
    );
  } catch {
    return false;
  }
}

export default {
  async fetch(
    request: Request,
    env: Env,
  ): Promise<Response> {
    const url = new URL(request.url);

    // Independently authenticate all admin API requests.
    if (url.pathname.startsWith("/admin/api/")) {
      const authenticated = await verifyAccessToken(request);

      if (!authenticated) {
        return Response.json(
          {
            status: "error",
            message: "Authentication required.",
          },
          { status: 401 },
        );
      }
    }

    // Admin overview statistics
    if (url.pathname === "/admin/api/overview") {
      if (request.method !== "GET") {
        return Response.json(
          { error: "Method not allowed." },
          { status: 405 },
        );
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
        return Response.json(
          {
            status: "error",
            message: "Could not retrieve archive statistics.",
          },
          { status: 500 },
        );
      }
    }

    // General backend health
    if (url.pathname === "/api/health") {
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

    // Media storage health
    if (url.pathname === "/api/storage/health") {
      if (request.method !== "GET") {
        return Response.json(
          { error: "Method not allowed." },
          { status: 405 },
        );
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

    // Backup storage health
    if (url.pathname === "/api/backups/health") {
      if (request.method !== "GET") {
        return Response.json(
          { error: "Method not allowed." },
          { status: 405 },
        );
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
} satisfies ExportedHandler<Env>;
