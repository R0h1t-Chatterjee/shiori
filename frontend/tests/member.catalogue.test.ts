import { describe, expect, test } from "bun:test";
import {
  createTmdbCatalog,
  mapAvailability,
  mapMovie,
  mapVideos,
} from "../src/services/movieCatalog/movieCatalog";
import {
  createCatalogProxy,
  projectCatalogResponse,
  validateCatalogRequest,
} from "../dev/tmdbProxy";
import { createPreferences } from "../src/features/onboarding/onboarding.model";
import {
  discoveryFromDna,
  loadPreferenceRecommendations,
  rankForDna,
  uniqueShelf,
} from "../src/features/home/home.model";
import type {
  CatalogMovie,
  MovieCatalogAdapter,
} from "../src/services/movieCatalog/movieCatalog.types";
const signal = () => new AbortController().signal;
const movie = (
  id: number,
  genres: number[] = [],
  language = "en",
): CatalogMovie => ({
  id,
  genreIds: genres,
  language,
  title: `Fixture ${id}`,
  year: "2020",
  posterUrl: null,
  backdropUrl: null,
});
const req = (path: string) =>
  new Request("http://localhost/__dev/catalog" + path);
describe("member catalogue extensions (isolated fixtures)", () => {
  test("discover allowlist accepts bounded multi-genre/language/runtime/provider preferences", () => {
    const query = validateCatalogRequest(
      req(
        "/discover/movie?with_genres=18|878&with_original_language=hi&with_runtime.gte=90&with_runtime.lte=150&with_watch_providers=8|119&watch_region=IN&page=3",
      ),
    ).query;
    expect(query.get("with_genres")).toBe("18|878");
    expect(query.get("include_adult")).toBe("false");
    expect(query.get("page")).toBe("3");
  });
  test.each([
    "page=4",
    "with_genres=28%26api_key%3Dsecret",
    "with_genres=-1",
    "with_genres=28|bad",
    "with_original_language=../../",
    "with_runtime.gte=601",
    "with_runtime.gte=151&with_runtime.lte=90",
    "with_watch_providers=8",
    "watch_region=india",
    "with_genres=28&with_genres=35",
    "include_adult=true",
    "url=https://untrusted.invalid",
  ])("rejects unsafe discover query %s", (query) => {
    expect(() =>
      validateCatalogRequest(req(`/discover/movie?${query}`)),
    ).toThrow();
  });
  test.each(["/movie/11/videos", "/movie/11/watch/providers"])(
    "only approved positive-id detail capability %s",
    (path) => {
      expect(validateCatalogRequest(req(path)).path).toBe(path);
    },
  );
  test.each([
    "/movie/0/videos",
    "/movie/11/credits",
    "/movie/11/videos?api_key=unsafe",
    "/movie/11/watch/providers?url=unsafe",
  ])("rejects extra route %s", (path) => {
    expect(() => validateCatalogRequest(req(path))).toThrow();
  });
  test("details retain real synopsis/runtime and unsafe videos are omitted", () => {
    expect(
      mapMovie({
        id: 11,
        title: "Fixture",
        overview: "A real synopsis",
        runtime: 116,
      })?.runtime,
    ).toBe(116);
    expect(
      mapVideos({
        results: [
          {
            site: "YouTube",
            type: "Trailer",
            key: "safe_key123",
            name: "Official",
            official: true,
          },
          { site: "YouTube", type: "Trailer", key: "javascript:alert(1)" },
          { site: "untrusted.invalid", type: "Trailer", key: "safe_key123" },
        ],
      }),
    ).toEqual([
      {
        name: "Official",
        official: true,
        url: "https://www.youtube.com/watch?v=safe_key123",
      },
    ]);
  });
  test("availability distinguishes subscription/rent/buy and sanitizes external links", () => {
    const raw = {
      results: {
        IN: {
          link: "https://www.themoviedb.org/movie/11/watch?locale=IN",
          flatrate: [{ provider_id: 8, provider_name: "Fixture provider" }],
          rent: [{ provider_id: 9, provider_name: "Fixture rental" }],
        },
      },
    };
    const mapped = mapAvailability(raw, "IN");
    expect(mapped.subscription[0]?.id).toBe(8);
    expect(mapped.rent[0]?.id).toBe(9);
    expect(mapped.buy).toEqual([]);
    expect(
      mapAvailability(
        { results: { IN: { link: "https://malicious.invalid/" } } },
        "IN",
      ).link,
    ).toBeNull();
    expect(mapAvailability(raw, "US").subscription).toEqual([]);
  });
  test("proxy strips non-catalogue fields from new response shapes", () => {
    const v = JSON.stringify(
      projectCatalogResponse("/movie/11/videos", {
        secret: "admin",
        results: [{ key: "video", name: "Fixture", api_key: "admin" }],
      }),
    );
    const p = JSON.stringify(
      projectCatalogResponse("/movie/11/watch/providers", {
        secret: "admin",
        results: {
          IN: {
            link: "https://www.themoviedb.org/movie/11/watch",
            api_key: "admin",
            flatrate: [
              { provider_id: 8, provider_name: "Fixture", secret: "admin" },
            ],
          },
        },
      }),
    );
    expect(v).not.toContain("admin");
    expect(p).not.toContain("admin");
  });
  test("new capabilities use same local proxy with no browser credential", async () => {
    const calls: string[] = [],
      catalog = createTmdbCatalog((async (url: string) => {
        calls.push(url);
        return Response.json({ results: [] });
      }) as typeof fetch);
    await catalog.recommendations!(
      { genreIds: [18, 878], language: "hi", region: "IN" },
      signal(),
    );
    await catalog.videos!(11, signal());
    await catalog.availability!(11, "IN", signal());
    expect(calls).toHaveLength(3);
    for (const call of calls) {
      expect(call.startsWith("/__dev/catalog/")).toBe(true);
      expect(call).not.toContain("api_key");
    }
    expect(calls[0]).toContain("with_genres=18%7C878");
  });
  test("moods and personal actions never become fabricated TMDB filters or scores", () => {
    const preferences = {
      ...createPreferences(),
      genreIds: [18],
      languageCodes: ["hi"],
      moodIds: ["wonder" as const],
      runtime: "feature" as const,
      providerIds: [8],
    };
    expect(discoveryFromDna(preferences, "hi")).toEqual({
      genreIds: [18],
      language: "hi",
      runtime: { minimum: 90, maximum: 150 },
      providerIds: [8],
      region: "IN",
    });
    expect(
      rankForDna([movie(1), movie(2, [18], "hi"), movie(1)], preferences).map(
        (m) => m.id,
      ),
    ).toEqual([2, 1]);
  });
  test("open discovery is deterministic and adjacent shelves are deduplicated", () => {
    expect(
      rankForDna([movie(2), movie(1), movie(2)], null).map((m) => m.id),
    ).toEqual([2, 1]);
    expect(
      uniqueShelf([movie(1), movie(2), movie(2), movie(3)], [movie(1)]).map(
        (m) => m.id,
      ),
    ).toEqual([2, 3]);
  });
  test("recommendation failure and cancelled data cannot turn into successful fake data", async () => {
    const controller = new AbortController(),
      catalog = {
        recommendations: async () => {
          throw Error("offline");
        },
      } as unknown as MovieCatalogAdapter;
    await expect(
      loadPreferenceRecommendations(catalog, null, signal()),
    ).rejects.toThrow();
    catalog.recommendations = async () => {
      controller.abort();
      return [movie(1)];
    };
    await expect(
      loadPreferenceRecommendations(catalog, null, controller.signal),
    ).rejects.toBeInstanceOf(DOMException);
  });
  test("new provider endpoint retains sanitized unauthorized/unconfigured failures", async () => {
    expect((await createCatalogProxy("")(req("/movie/11/videos"))).status).toBe(
      503,
    );
    const proxy = createCatalogProxy(
      "TEST_ONLY_NOT_REAL",
      (async () =>
        new Response("private upstream", { status: 401 })) as typeof fetch,
    );
    const result = await proxy(req("/movie/11/watch/providers"));
    expect(result.status).toBe(401);
    expect(await result.text()).not.toContain("private upstream");
  });
  test.each([401, 403, 404])(
    "rejected HTTP %i responses release upstream stream resources",
    async (status) => {
      let cancelled = false;
      const proxy = createCatalogProxy(
        "FIXTURE_ONLY",
        (async () =>
          new Response(
            new ReadableStream({
              cancel: () => {
                cancelled = true;
              },
            }),
            { status },
          )) as typeof fetch,
      );
      const response = await proxy(req("/movie/11/videos"));
      expect(response.status).toBe(
        status === 401 || status === 403 ? 401 : 502,
      );
      expect(cancelled).toBe(true);
    },
  );
});
