
interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  BACKUPS: R2Bucket;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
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
        return Response.json({
          status: "error",
          storage: "disconnected",
          message: "R2 storage could not be accessed.",
        }, { status: 500 });
      }
    }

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
        return Response.json({
          status: "error",
          storage: "disconnected",
          message: "Backup storage could not be accessed.",
        }, { status: 500 });
      }
    }

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
