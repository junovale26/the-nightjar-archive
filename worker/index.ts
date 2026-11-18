
interface Env {
  DB: D1Database;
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
      } catch (error) {
        return Response.json({
          status: "error",
          database: "disconnected",
          message: "The database connection failed.",
          detail: error instanceof Error ? error.message : "Unknown error",
        }, { status: 500 });
      }
    }

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
