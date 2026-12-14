import type { OnboardingPreferences } from "../onboarding/onboarding.types";
import type {
  CatalogMovie,
  DiscoveryPreferences,
  MovieCatalogAdapter,
} from "../../services/movieCatalog/movieCatalog.types";
export function discoveryFromDna(
  preferences: OnboardingPreferences | null,
  language?: string,
): DiscoveryPreferences {
  if (!preferences) return {};
  const runtime =
    preferences.runtime === "short"
      ? { maximum: 90 }
      : preferences.runtime === "feature"
        ? { minimum: 90, maximum: 150 }
        : preferences.runtime === "epic"
          ? { minimum: 150 }
          : undefined;
  return {
    genreIds: preferences.genreIds,
    language,
    runtime,
    providerIds: preferences.providerIds,
    region: preferences.region,
  };
}
export function rankForDna(
  movies: CatalogMovie[],
  preferences: OnboardingPreferences | null,
) {
  const unique = [
    ...new Map(movies.map((movie) => [movie.id, movie])).values(),
  ];
  if (!preferences) return unique;
  const score = (movie: CatalogMovie) =>
    movie.genreIds.filter((id) => preferences.genreIds.includes(id)).length *
      2 +
    (preferences.languageCodes.includes(movie.language) ? 1 : 0);
  return unique
    .map((movie, index) => ({ movie, index }))
    .sort((a, b) => score(b.movie) - score(a.movie) || a.index - b.index)
    .map(({ movie }) => movie);
}
export async function loadPreferenceRecommendations(
  catalog: MovieCatalogAdapter,
  preferences: OnboardingPreferences | null,
  signal: AbortSignal,
) {
  if (!catalog.recommendations)
    return rankForDna(await catalog.popular(signal), preferences);
  const languages = preferences?.languageCodes.length
    ? preferences.languageCodes
    : [undefined];
  // Bound requests while including every selected language over successive pages is a future catalogue concern.
  const outcomes = await Promise.allSettled(
    languages
      .slice(0, 3)
      .map((language) =>
        catalog.recommendations!(
          discoveryFromDna(preferences, language),
          signal,
        ),
      ),
  );
  signal.throwIfAborted();
  const movies = outcomes.flatMap((result) =>
    result.status === "fulfilled" ? result.value : [],
  );
  if (outcomes.every((result) => result.status === "rejected"))
    throw new Error("Preference-based discovery is unavailable.");
  return rankForDna(movies, preferences);
}
export function uniqueShelf(
  movies: CatalogMovie[],
  excluded: readonly CatalogMovie[],
  limit = 8,
) {
  const seen = new Set(excluded.map((m) => m.id));
  return movies
    .filter((m) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    })
    .slice(0, limit);
}
