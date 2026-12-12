import { createCatalogProxy } from "./dev/tmdbProxy.ts";

// ==================================================
// TMDB CATALOGUE PROXY
// ==================================================

let catalogProxy;
let catalogToken;

function getCatalogProxy(token) {
  if (!catalogProxy || catalogToken !== token) {
    catalogToken = token;
    catalogProxy = createCatalogProxy(token);
  }

  return catalogProxy;
}

// ==================================================
// TMDB IMAGE PROXY
// ==================================================

async function proxyImage(request) {
  const url = new URL(request.url);

  const match = url.pathname.match(
    /^\/api\/images\/(w92|w342|w1280)\/([A-Za-z0-9_-]+\.(?:jpg|png|webp))$/
  );

  if (request.method !== "GET") {
    return new Response("Method not allowed", {
      status: 405
    });
  }

  if (!match || url.search) {
    return new Response("Invalid image path", {
      status: 400
    });
  }

  const upstream = await fetch(
    `https://image.tmdb.org/t/p/${match[1]}/${match[2]}`,
    {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      cf: {
        cacheEverything: true,
        cacheTtlByStatus: {
          "200": 86400,
          "400-599": 0
        }
      }
    }
  );

  if (!upstream.ok) {
    await upstream.body?.cancel();

    return new Response("Image unavailable", {
      status: upstream.status === 404 ? 404 : 502
    });
  }

  const type = upstream.headers.get("Content-Type") || "";

  if (!/^image\/(jpeg|png|webp)(;|$)/i.test(type)) {
    await upstream.body?.cancel();

    return new Response("Invalid image response", {
      status: 502
    });
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

// ==================================================
// MAIN CLOUDFLARE WORKER
// ==================================================

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    try {

      // ----------------------------------------------
      // 1. TMDB Catalogue API
      // ----------------------------------------------

      if (path.startsWith("/api/catalog/")) {
        const catalogUrl = new URL(request.url);

        catalogUrl.pathname =
          "/__dev/catalog" + path.slice("/api/catalog".length);

        return await getCatalogProxy(env.TMDB_API_KEY || "")(
          new Request(catalogUrl, {
            method: request.method,
            signal: request.signal
          })
        );
      }

      // ----------------------------------------------
      // 2. TMDB Images
      // ----------------------------------------------

      if (path.startsWith("/api/images/")) {
        return await proxyImage(request);
      }

      // ----------------------------------------------
      // 3. Azure Backend Health Check
      // ----------------------------------------------

      if (path === "/api/health" && request.method === "GET") {
        const response = await env.SHIORI_BACKEND.fetch(
          "http://127.0.0.1:8080/actuator/health"
        );

        const health = await response.json();
        const healthy = response.ok && health.status === "UP";

        return Response.json(
          {
            status: healthy ? "UP" : "DOWN"
          },
          {
            status: healthy ? 200 : 503,
            headers: {
              "Cache-Control": "no-store"
            }
          }
        );
      }

      // ----------------------------------------------
      // 4. Azure Authentication and SENTINEL APIs
      // ----------------------------------------------

      if (
        path.startsWith("/api/auth/") ||
        path.startsWith("/api/admin/")
      ) {
        const target =
          "http://127.0.0.1:8080" + path + url.search;

        const upstream = new Request(target, request);

        const response = await env.SHIORI_BACKEND.fetch(
          upstream,
          {
            redirect: "manual"
          }
        );

        const result = new Response(response.body, response);

        result.headers.set("Cache-Control", "no-store");

        return result;
      }

      // ----------------------------------------------
      // 5. Unknown API Routes
      // ----------------------------------------------

      if (path === "/api" || path.startsWith("/api/")) {
        return Response.json(
          {
            error: "API endpoint not found"
          },
          {
            status: 404,
            headers: {
              "Cache-Control": "no-store"
            }
          }
        );
      }

      // ----------------------------------------------
      // 6. React Frontend and Static Assets
      // ----------------------------------------------

      return env.ASSETS.fetch(request);

    } catch {
      return Response.json(
        {
          error: "Upstream service unavailable"
        },
        {
          status: 502,
          headers: {
            "Cache-Control": "no-store"
          }
        }
      );
    }
  }
};
