import { describe, expect, test } from "bun:test";
import {
  CatalogError,
  createTmdbCatalog,
  imageUrl,
  mapGenres,
  mapLanguages,
  mapMovie,
  mapMovies,
  mapProviders,
} from "../src/services/movieCatalog/movieCatalog";

const movieFixture = {
  id: 11,
  title: "Fixture Movie",
  release_date: "1977-05-25",
  poster_path: "/POSTER_GALLERY.jpg",
  backdrop_path: "/backdrop.jpg",
  genre_ids: [12, 878],
  original_language: "en",
  adult: false,
};
describe("catalogue response mapping (fixtures, not live TMDB data)", () => {
  test("maps real transport fields to the independent movie model", () => {
    expect(mapMovie(movieFixture)).toEqual({
      id: 11,
      title: "Fixture Movie",
      year: "1977",
      posterUrl: "https://image.tmdb.org/t/p/w342/POSTER_GALLERY.jpg",
      backdropUrl: "https://image.tmdb.org/t/p/w1280/backdrop.jpg",
      genreIds: [12, 878],
      language: "en",
    });
  });
  test("maps detail genre objects and missing artwork/year", () => {
    const movie = mapMovie({
      id: 99,
      title: "Fixture",
      genres: [{ id: 28 }],
      poster_path: null,
    });
    expect(movie?.genreIds).toEqual([28]);
    expect(movie?.posterUrl).toBeNull();
    expect(movie?.year).toBe("");
  });
  test("filters adult and malformed movie records", () => {
    expect(mapMovie({ ...movieFixture, adult: true })).toBeNull();
    expect(mapMovie({ id: "11" })).toBeNull();
    expect(
      mapMovies({ results: [movieFixture, movieFixture, null] }),
    ).toHaveLength(1);
  });
  test("never turns arbitrary URLs into image requests", () => {
    expect(imageUrl("https://malicious.invalid/key", "w342")).toBeNull();
    expect(imageUrl("/../../secret.png", "w342")).toBeNull();
    expect(imageUrl("/valid_path-1.png", "w92")).toBe(
      "https://image.tmdb.org/t/p/w92/valid_path-1.png",
    );
  });
  test("maps genres/languages/providers and tolerates empty responses", () => {
    expect(
      mapGenres({ genres: [{ id: 28, name: "Action" }, { id: -1 }] }),
    ).toEqual([{ id: 28, name: "Action" }]);
    expect(
      mapLanguages([{ iso_639_1: "bn", english_name: "Bengali" }]),
    ).toEqual([{ code: "bn", name: "Bengali" }]);
    expect(
      mapProviders({
        results: [
          {
            provider_id: 8,
            provider_name: "Fixture provider",
            logo_path: null,
          },
        ],
      })[0]?.id,
    ).toBe(8);
    expect(mapMovies({})).toEqual([]);
  });
});
describe("catalogue transport", () => {
  test("client sends only local catalogue requests, never a TMDB credential", async () => {
    const calls: string[] = [];
    const catalog = createTmdbCatalog((async (url: string) => {
      calls.push(url);
      return Response.json({ results: [movieFixture] });
    }) as typeof fetch);
    const data = await catalog.search(
      "a movie & another",
      new AbortController().signal,
    );
    expect(data[0]?.id).toBe(11);
    expect(calls[0]).toBe(
      "/__dev/catalog/search/movie?query=a+movie+%26+another",
    );
    expect(calls[0]).not.toContain("api_key");
  });
  test("successful identical requests use a bounded lightweight cache", async () => {
    let calls = 0;
    const catalog = createTmdbCatalog((async () => {
      calls++;
      return Response.json({ results: [] });
    }) as typeof fetch);
    await catalog.popular(new AbortController().signal);
    await catalog.popular(new AbortController().signal);
    expect(calls).toBe(1);
  });
  test("an empty search avoids a network call", async () => {
    const catalog = createTmdbCatalog((async () => {
      throw Error("must not fetch");
    }) as typeof fetch);
    expect(await catalog.search(" ", new AbortController().signal)).toEqual([]);
  });
  test.each([401, 429, 503, 502])(
    "HTTP %i remains an actionable error, not fabricated data",
    async (status) => {
      const catalog = createTmdbCatalog(
        (async () =>
          new Response("upstream detail must not be shown", {
            status,
          })) as typeof fetch,
      );
      try {
        await catalog.popular(new AbortController().signal);
        throw Error("expected rejection");
      } catch (error) {
        expect(error).toBeInstanceOf(CatalogError);
        expect((error as CatalogError).status).toBe(status);
        expect((error as Error).message).not.toContain("upstream detail");
      }
    },
  );
  test("a stale search that ignores fetch cancellation still cannot publish or cache data", async () => {
    const controller = new AbortController();
    const catalog = createTmdbCatalog((async () => {
      controller.abort();
      return Response.json({ results: [movieFixture] });
    }) as typeof fetch);
    await expect(
      catalog.search("old query", controller.signal),
    ).rejects.toBeInstanceOf(DOMException);
  });
  test("a request aborted before it starts never uses network or cache", async () => {
    const controller = new AbortController();
    controller.abort();
    const catalog = createTmdbCatalog((async () => {
      throw Error("network called");
    }) as typeof fetch);
    await expect(catalog.popular(controller.signal)).rejects.toBeInstanceOf(
      DOMException,
    );
  });
  test("network and malformed JSON failures remain failures", async () => {
    const offline = createTmdbCatalog((async () => {
      throw Error("offline");
    }) as typeof fetch);
    await expect(
      offline.popular(new AbortController().signal),
    ).rejects.toBeInstanceOf(CatalogError);
    const malformed = createTmdbCatalog(
      (async () => new Response("<html>")) as typeof fetch,
    );
    await expect(
      malformed.popular(new AbortController().signal),
    ).rejects.toBeInstanceOf(CatalogError);
  });
});
