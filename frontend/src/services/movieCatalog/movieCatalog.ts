import type {
  CatalogGenre,
  CatalogLanguage,
  CatalogMovie,
  CatalogProvider,
  CatalogVideo,
  MovieAvailability,
  MovieCatalogAdapter,
} from "./movieCatalog.types";

type RecordValue = Record<string, unknown>;
const record = (value: unknown): RecordValue =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as RecordValue)
    : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const positiveId = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) > 0;
const text = (v: unknown) => (typeof v === "string" ? v : "");
export function imageUrl(
  path: unknown,
  size: "w92" | "w342" | "w1280",
): string | null {
  return typeof path === "string" &&
    /^\/[A-Za-z0-9_-]+\.(?:jpg|png|webp)$/.test(path)
    ? import.meta.env.PROD
      ? `/api/images/${size}${path}`
      : `https://image.tmdb.org/t/p/${size}${path}`
    : null;
}
export function mapMovie(raw: unknown): CatalogMovie | null {
  const v = record(raw);
  if (!positiveId(v.id) || v.adult === true || !text(v.title)) return null;
  return {
    id: v.id,
    title: text(v.title),
    year: /^\d{4}-/.test(text(v.release_date))
      ? text(v.release_date).slice(0, 4)
      : "",
    posterUrl: imageUrl(v.poster_path, "w342"),
    backdropUrl: imageUrl(v.backdrop_path, "w1280"),
    genreIds: list(
      v.genre_ids ?? list(v.genres).map((g) => record(g).id),
    ).filter(positiveId),
    language: text(v.original_language),
    ...(typeof v.overview === "string" ? { overview: v.overview } : {}),
    ...(Number.isInteger(v.runtime) && Number(v.runtime) > 0
      ? { runtime: Number(v.runtime) }
      : {}),
  };
}
export function mapMovies(raw: unknown) {
  return [
    ...new Map(
      list(record(raw).results)
        .map(mapMovie)
        .filter((m): m is CatalogMovie => m !== null)
        .map((m) => [m.id, m]),
    ).values(),
  ];
}
export function mapGenres(raw: unknown): CatalogGenre[] {
  return list(record(raw).genres).flatMap((g) => {
    const v = record(g);
    return positiveId(v.id) && text(v.name)
      ? [{ id: v.id, name: text(v.name) }]
      : [];
  });
}
export function mapLanguages(raw: unknown): CatalogLanguage[] {
  return list(raw).flatMap((l) => {
    const v = record(l);
    return /^[a-z]{2,3}$/.test(text(v.iso_639_1)) && text(v.english_name)
      ? [{ code: text(v.iso_639_1), name: text(v.english_name) }]
      : [];
  });
}
export function mapProviders(raw: unknown): CatalogProvider[] {
  return [
    ...new Map(
      list(record(raw).results).flatMap((p) => {
        const v = record(p);
        return positiveId(v.provider_id) && text(v.provider_name)
          ? [
              [
                v.provider_id,
                {
                  id: v.provider_id,
                  name: text(v.provider_name),
                  logoUrl: imageUrl(v.logo_path, "w92"),
                },
              ] as const,
            ]
          : [];
      }),
    ).values(),
  ];
}

export class CatalogError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}
export function mapVideos(raw: unknown): CatalogVideo[] {
  return list(record(raw).results)
    .flatMap((value) => {
      const v = record(value);
      return v.site === "YouTube" &&
        v.type === "Trailer" &&
        /^[A-Za-z0-9_-]{6,20}$/.test(text(v.key))
        ? [
            {
              name: text(v.name) || "Trailer",
              url: `https://www.youtube.com/watch?v=${text(v.key)}`,
              official: v.official === true,
            },
          ]
        : [];
    })
    .sort((a, b) => Number(b.official) - Number(a.official));
}
export function mapAvailability(
  raw: unknown,
  region: string,
): MovieAvailability {
  const v = record(record(record(raw).results)[region]);
  const link = text(v.link);
  return {
    region,
    link: /^https:\/\/www\.themoviedb\.org\/movie\/\d+\/watch(?:\?[^\s]*)?$/.test(
      link,
    )
      ? link
      : null,
    subscription: mapProviders({ results: v.flatrate }),
    rent: mapProviders({ results: v.rent }),
    buy: mapProviders({ results: v.buy }),
  };
}
export function createTmdbCatalog(
  fetcher: typeof fetch = fetch,
  basePath = "/__dev/catalog",
): MovieCatalogAdapter {
  const cache = new Map<string, { until: number; data: unknown }>();
  async function request(
    path: string,
    params: Record<string, string>,
    signal: AbortSignal,
  ): Promise<unknown> {
    signal.throwIfAborted();
    const query = new URLSearchParams(params).toString();
    const url = `${basePath}${path}${query ? `?${query}` : ""}`;
    const cached = cache.get(url);
    if (cached && cached.until > Date.now()) return cached.data;
    let response: Response;
    try {
      response = await fetcher(url, {
        signal,
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
    } catch (error) {
      if (signal.aborted) throw error;
      throw new CatalogError(
        "The movie catalogue could not be reached. You can keep exploring without it.",
      );
    }
    if (!response.ok) {
      const message =
        response.status === 401
          ? "TMDB authorization needs attention in the local server configuration."
          : response.status === 429
            ? "The movie catalogue is busy. Pause briefly, then retry."
            : response.status === 503
              ? "Live TMDB is not configured. Optional preferences still work."
              : "The movie catalogue is temporarily unavailable. Please retry.";
      throw new CatalogError(message, response.status);
    }
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new CatalogError("The catalogue returned an unreadable response.");
    }
    signal.throwIfAborted();
    if (cache.size >= 80) cache.delete(cache.keys().next().value ?? "");
    cache.set(url, { until: Date.now() + 5 * 60_000, data });
    return data;
  }
  return {
    genres: async (s) => mapGenres(await request("/genre/movie/list", {}, s)),
    languages: async (s) =>
      mapLanguages(await request("/configuration/languages", {}, s)),
    popular: async (s) => mapMovies(await request("/movie/popular", {}, s)),
    search: async (q, s) =>
      q.trim()
        ? mapMovies(await request("/search/movie", { query: q.trim() }, s))
        : [],
    discover: async (id, s) =>
      mapMovies(
        await request("/discover/movie", { with_genres: String(id) }, s),
      ),
    movie: async (id, s) => mapMovie(await request(`/movie/${id}`, {}, s)),
    providers: async (region, s) =>
      mapProviders(
        await request("/watch/providers/movie", { watch_region: region }, s),
      ),
    recommendations: async (p, s) => {
      const params: Record<string, string> = {};
      if (p.genreIds?.length)
        params.with_genres = p.genreIds.slice(0, 8).join("|");
      if (p.language) params.with_original_language = p.language;
      if (p.runtime?.minimum)
        params["with_runtime.gte"] = String(p.runtime.minimum);
      if (p.runtime?.maximum)
        params["with_runtime.lte"] = String(p.runtime.maximum);
      if (p.providerIds?.length)
        params.with_watch_providers = p.providerIds.slice(0, 12).join("|");
      if (p.region) params.watch_region = p.region;
      if (p.page) params.page = String(p.page);
      return mapMovies(await request("/discover/movie", params, s));
    },
    videos: async (id, s) =>
      mapVideos(await request(`/movie/${id}/videos`, {}, s)),
    availability: async (id, region, s) =>
      mapAvailability(
        await request(`/movie/${id}/watch/providers`, {}, s),
        region,
      ),
  };
}
let productionAdapter: MovieCatalogAdapter | null = null;
let developmentAdapter: MovieCatalogAdapter | null = null;
export function configureMovieCatalog(adapter: MovieCatalogAdapter) {
  productionAdapter = adapter;
}
export function getMovieCatalog(): MovieCatalogAdapter | null {
  if (productionAdapter) return productionAdapter;
  if (import.meta.env.DEV) return (developmentAdapter ??= createTmdbCatalog());
  return null;
}
