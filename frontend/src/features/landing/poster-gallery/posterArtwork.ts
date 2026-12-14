import type { CatalogMovie } from "../../../services/movieCatalog/movieCatalog.types";
export interface PosterArtwork {
  id: number;
  title: string;
  year: string;
  description: string;
  src: string | null;
}
/** Prefer landscape stills for the reference's near-square crop. No sample data. */
export function posterArtwork(movies: CatalogMovie[]): PosterArtwork[] {
  return [
    ...new Map(
      movies
        .filter((movie) => Number.isSafeInteger(movie.id) && movie.id > 0)
        .map((movie) => [
          movie.id,
          {
            id: movie.id,
            title: movie.title,
            year: movie.year,
            description: movie.overview ?? "",
            // Existing development configuration probe confirms w780 support.
            // Custom production-adapter origins/paths remain untouched.
            src:
              movie.backdropUrl?.replace(
                "https://image.tmdb.org/t/p/w1280/",
                "https://image.tmdb.org/t/p/w780/",
              ) ?? movie.posterUrl,
          },
        ]),
    ).values(),
  ].slice(0, 20);
}
