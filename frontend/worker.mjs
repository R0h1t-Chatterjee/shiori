export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === "/api/health" && request.method === "GET") {
        const response = await env.SHIORI_BACKEND.fetch(
          "http://127.0.0.1:8080/actuator/health"
        );

        const health = await response.json();
        const healthy = response.ok && health.status === "UP";

        return Response.json(
          { status: healthy ? "UP" : "DOWN" },
          {
            status: healthy ? 200 : 503,
            headers: { "Cache-Control": "no-store" }
          }
        );
      }

      if (
        path.startsWith("/api/auth/") ||
        path.startsWith("/api/admin/")
      ) {
        const target =
          "http://127.0.0.1:8080" + path + url.search;

        const upstream = new Request(target, request);
        const response = await env.SHIORI_BACKEND.fetch(
          upstream,
          { redirect: "manual" }
        );

        const result = new Response(response.body, response);
        result.headers.set("Cache-Control", "no-store");
        return result;
      }

      if (path === "/api" || path.startsWith("/api/")) {
        return Response.json(
          { error: "API endpoint not found" },
          { status: 404 }
        );
      }

      return env.ASSETS.fetch(request);
    } catch {
      return Response.json(
        { error: "Backend unavailable" },
        {
          status: 502,
          headers: { "Cache-Control": "no-store" }
        }
      );
    }
  }
};
