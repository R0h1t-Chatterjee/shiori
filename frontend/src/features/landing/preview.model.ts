import type { CatalogMovie } from "../../services/movieCatalog/movieCatalog.types";

export const MAX_SPIRAL_POSTERS = 14;

export function galleryMovies(movies: CatalogMovie[]): CatalogMovie[] {
  const seen = new Set<number>();
  return movies
    .filter((movie) => {
      if (
        !Number.isSafeInteger(movie.id) ||
        movie.id <= 0 ||
        seen.has(movie.id) ||
        !movie.posterUrl
      )
        return false;
      seen.add(movie.id);
      return true;
    })
    .slice(0, MAX_SPIRAL_POSTERS);
}

export function scrollProgress(top: number, height: number) {
  if (!Number.isFinite(top) || !Number.isFinite(height) || height <= 0)
    return 0;
  return Math.max(0, Math.min(1, -top / height));
}

/** A bounded helix, not a wrapping conveyor: scroll never swaps a poster. */
export function spiralPose(index: number, count: number, progress: number) {
  const angle = index * 0.59 + Math.max(0, Math.min(1, progress)) * 0.8;
  const axis = (index - (count - 1) / 2) * 0.84;
  return {
    x: axis,
    y: Math.sin(angle) * 1.13 - axis * 0.12,
    z: Math.cos(angle) * 1.65,
    yaw: Math.sin(angle) * 0.43,
    roll: -0.12 + Math.cos(angle) * 0.08,
  };
}

/** Stable threshold pattern: one amber dissolve, never random frame flicker. */
export function ditherCells(count = 96) {
  return Array.from(
    { length: Math.min(160, Math.max(0, Math.floor(count))) },
    (_, i) => ({
      x: (i % 16) / 15,
      y: Math.floor(i / 16) / 5,
      delay: ((i * 37) % 97) / 240,
      dx: (((i * 29) % 61) - 30) * 1.7,
      dy: -12 - ((i * 17) % 57),
    }),
  );
}
