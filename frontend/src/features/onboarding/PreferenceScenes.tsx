import { getCountries } from "libphonenumber-js";
import type {
  CatalogGenre,
  CatalogLanguage,
  CatalogMovie,
  CatalogProvider,
} from "../../services/movieCatalog/movieCatalog.types";
import { MOODS } from "./onboarding.model";
import { useCatalogResource } from "./onboarding.hooks";
import { CatalogNotice, Poster, Skeletons } from "./CatalogUi";
import { FavouriteMovies } from "./FavouriteMovies";
import type { OnboardingPreferences } from "./onboarding.types";

type SceneProps = {
  draft: OnboardingPreferences;
  onChange: (patch: Partial<OnboardingPreferences>) => void;
};
export function GenreSelection({
  draft,
  genres,
  popular,
  loading,
  error,
  retry,
  onToggle,
  onAtmosphere,
}: {
  draft: OnboardingPreferences;
  genres: CatalogGenre[];
  popular: CatalogMovie[];
  loading: boolean;
  error: string;
  retry: () => void;
  onToggle: (id: number) => void;
  onAtmosphere: (m: CatalogMovie) => void;
}) {
  const art = useCatalogResource<Map<number, CatalogMovie>>(
    `genre-art:${genres.map((g) => g.id).join()}:${popular.map((m) => m.id).join()}`,
    new Map(),
    async (catalog, signal) => {
      const result = new Map<number, CatalogMovie>();
      for (const genre of genres) {
        const movie = popular.find(
          (m) => m.genreIds.includes(genre.id) && m.backdropUrl,
        );
        if (movie) result.set(genre.id, movie);
      }
      const missing = genres.filter((g) => !result.has(g.id));
      let cursor = 0;
      await Promise.all(
        Array.from({ length: 3 }, async () => {
          while (cursor < missing.length && !signal.aborted) {
            const genre = missing[cursor++];
            if (!genre) break;
            try {
              const movies = await catalog.discover(genre.id, signal);
              const movie = movies.find(
                (m) =>
                  m.genreIds.includes(genre.id) &&
                  (m.backdropUrl || m.posterUrl),
              );
              if (movie) result.set(genre.id, movie);
            } catch {
              /* A missing representative must not disable a genre choice. */
            }
          }
        }),
      );
      return result;
    },
  );
  return (
    <section aria-labelledby="preferences-scene-title">
      <p className="preferences-eyebrow">Act II · Scene 01</p>
      <h1 id="preferences-scene-title" tabIndex={-1}>
        What pulls you
        <br />
        <em>into a story?</em>
      </h1>
      <p className="preferences-lede">
        Pick the worlds you keep coming back to. Choose as many as you like.
      </p>
      <div className="preferences-selection-summary" role="status">
        <span className="preferences-live-dot" />
        {draft.genreIds.length
          ? `${draft.genreIds.length} genres in your mix`
          : "Your screen is wide open"}
        <span>Optional · multi-select</span>
      </div>
      {loading ? (
        <Skeletons count={6} />
      ) : error ? (
        <CatalogNotice
          error={`${error} Skip to explore languages and moods without live genres.`}
          retry={retry}
        />
      ) : genres.length ? (
        <div className="preferences-genre-grid">
          {genres.map((genre, index) => {
            const movie =
              art.data.get(genre.id) ??
              popular.find((m) => m.genreIds.includes(genre.id));
            const selected = draft.genreIds.includes(genre.id);
            return (
              <button
                key={genre.id}
                type="button"
                className="preferences-genre-card"
                aria-pressed={selected}
                onClick={() => onToggle(genre.id)}
                onPointerEnter={() => {
                  if (movie) onAtmosphere(movie);
                }}
                onFocus={() => {
                  if (movie) onAtmosphere(movie);
                }}
              >
                <Poster
                  src={
                    movie?.backdropUrl?.replace("/w1280/", "/w780/") ??
                    movie?.posterUrl ??
                    null
                  }
                />
                <span className="preferences-genre-shade" />
                <span className="preferences-card-index">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="preferences-selection-mark" aria-hidden="true">
                  {selected ? "✓" : "+"}
                </span>
                <span className="preferences-genre-copy">
                  <strong>{genre.name}</strong>
                  <span>
                    {movie?.title ?? "A world waiting to be explored"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="preferences-empty">
          No genres were returned. You can retry or skip this scene.
        </p>
      )}
    </section>
  );
}
const BUILTIN_LANGUAGES: CatalogLanguage[] = [
  { code: "en", name: "English" },
  { code: "hi", name: "Hindi" },
  { code: "bn", name: "Bengali" },
  { code: "ta", name: "Tamil" },
  { code: "te", name: "Telugu" },
  { code: "ml", name: "Malayalam" },
  { code: "kn", name: "Kannada" },
  { code: "mr", name: "Marathi" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "fr", name: "French" },
  { code: "es", name: "Spanish" },
];
export function LanguageMoodSelection({
  draft,
  languages,
  languageError,
  popular,
  knownMovies,
  onChange,
  onMovie,
  onAtmosphere,
}: SceneProps & {
  languages: CatalogLanguage[];
  languageError: string;
  popular: CatalogMovie[];
  knownMovies: Map<number, CatalogMovie>;
  onMovie: (movie: CatalogMovie) => void;
  onAtmosphere: (movie: CatalogMovie) => void;
}) {
  const options = languages.length
    ? [...languages].sort((a, b) => {
        const priority = (code: string) =>
          ["en", "hi", "bn", "ta", "te", "ml", "ja", "ko"].indexOf(code);
        return (
          (priority(a.code) < 0 ? 99 : priority(a.code)) -
            (priority(b.code) < 0 ? 99 : priority(b.code)) ||
          a.name.localeCompare(b.name)
        );
      })
    : BUILTIN_LANGUAGES;
  const toggle = <T,>(values: T[], value: T) =>
    values.includes(value)
      ? values.filter((v) => v !== value)
      : [...values, value];
  return (
    <section aria-labelledby="preferences-scene-title">
      <p className="preferences-eyebrow">Act II · Scene 02</p>
      <h1 id="preferences-scene-title" tabIndex={-1}>
        Stories speak
        <br />
        <em>your language.</em>
      </h1>
      <p className="preferences-lede">
        The languages you love. The feelings you chase.
      </p>
      <fieldset className="preferences-choice-field">
        <legend>Which languages feel like home?</legend>
        <p>Pick freely. Subtitles are always an invitation.</p>
        {languageError && (
          <p className="preferences-caption" role="status">
            Built-in language choices shown; the live language list is
            unavailable.
          </p>
        )}
        <div className="preferences-language-options">
          {options.map((language) => (
            <button
              className="preferences-chip"
              key={language.code}
              type="button"
              aria-pressed={draft.languageCodes.includes(language.code)}
              onClick={() =>
                onChange({
                  languageCodes: toggle(draft.languageCodes, language.code),
                })
              }
            >
              <span>{language.name}</span>
              <span aria-hidden="true">
                {draft.languageCodes.includes(language.code) ? "✓" : "+"}
              </span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="preferences-choice-field">
        <legend>What are you in the mood for?</legend>
        <p>
          SHIORI mood preferences, chosen by you. These are not TMDB genres or
          AI classifications.
        </p>
        <div className="preferences-mood-grid">
          {MOODS.map((mood) => (
            <button
              key={mood.id}
              type="button"
              className="preferences-mood-card"
              style={{
                borderColor: draft.moodIds.includes(mood.id)
                  ? mood.color
                  : undefined,
              }}
              aria-pressed={draft.moodIds.includes(mood.id)}
              onClick={() =>
                onChange({ moodIds: toggle(draft.moodIds, mood.id) })
              }
            >
              <span
                className="preferences-mood-symbol"
                style={{ color: mood.color }}
                aria-hidden="true"
              >
                {mood.symbol}
              </span>
              <strong>{mood.label}</strong>
              <span>{mood.detail}</span>
              <span className="preferences-mood-check" aria-hidden="true">
                {draft.moodIds.includes(mood.id) ? "✓" : "+"}
              </span>
            </button>
          ))}
        </div>
      </fieldset>
      <details className="preferences-favourites-disclosure">
        <summary>
          <span>
            <strong>A few all-time favourites?</strong>
            <small>Optional · add the movies that made you</small>
          </span>
          <span aria-hidden="true">+</span>
        </summary>
        <FavouriteMovies
          selectedIds={draft.favouriteMovieIds}
          popular={popular}
          knownMovies={knownMovies}
          onToggle={onMovie}
          onAtmosphere={onAtmosphere}
        />
      </details>
    </section>
  );
}
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
const REGIONS = getCountries()
  .map((code) => ({ code, name: regionNames.of(code) ?? code }))
  .sort((a, b) => a.name.localeCompare(b.name));
export function CinemaHabits({
  draft,
  onChange,
  onRegion,
  providers,
  loading,
  error,
  retry,
}: SceneProps & {
  onRegion: (region: string) => void;
  providers: CatalogProvider[];
  loading: boolean;
  error: string;
  retry: () => void;
}) {
  const runtimes: {
    value: OnboardingPreferences["runtime"];
    label: string;
    detail: string;
  }[] = [
    { value: "short", label: "A quick escape", detail: "Under 90 minutes" },
    { value: "feature", label: "A proper story", detail: "90–150 minutes" },
    { value: "epic", label: "Make it an epic", detail: "Over 150 minutes" },
    { value: "any", label: "Follow the story", detail: "Any runtime" },
  ];
  const company: {
    value: OnboardingPreferences["company"][number];
    label: string;
    icon: string;
  }[] = [
    { value: "solo", label: "Just me", icon: "◉" },
    { value: "friends", label: "With friends", icon: "✧" },
    { value: "family", label: "Family night", icon: "⌂" },
    { value: "partner", label: "With my partner", icon: "♡" },
  ];
  return (
    <section aria-labelledby="preferences-scene-title">
      <p className="preferences-eyebrow">Act III</p>
      <h1 id="preferences-scene-title" tabIndex={-1}>
        Set the scene
        <br />
        <em>for movie night.</em>
      </h1>
      <p className="preferences-lede">
        A little about how you watch. Everything here is optional.
      </p>
      <fieldset className="preferences-choice-field">
        <legend>How long have you got?</legend>
        <div className="preferences-runtime-grid">
          {runtimes.map((runtime) => (
            <button
              type="button"
              className="preferences-habit-card"
              key={runtime.value}
              aria-pressed={draft.runtime === runtime.value}
              onClick={() => onChange({ runtime: runtime.value })}
            >
              <strong>{runtime.label}</strong>
              <span>{runtime.detail}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="preferences-choice-field">
        <legend>Who’s sharing your screen?</legend>
        <p>Choose more than one. Movie nights take many forms.</p>
        <div className="preferences-company-grid">
          {company.map((item) => (
            <button
              key={item.value}
              type="button"
              className="preferences-habit-card"
              aria-pressed={draft.company.includes(item.value)}
              onClick={() =>
                onChange({
                  company: draft.company.includes(item.value)
                    ? draft.company.filter((v) => v !== item.value)
                    : [...draft.company, item.value],
                })
              }
            >
              <span className="preferences-company-icon" aria-hidden="true">
                {item.icon}
              </span>
              <strong>{item.label}</strong>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="preferences-provider-heading">
        <div>
          <h2>Where do you press play?</h2>
          <p>
            Provider preferences help describe your setup, not guarantee a film
            is available.
          </p>
        </div>
        <label className="preferences-region">
          Viewing region
          <select
            value={draft.region}
            onChange={(e) => onRegion(e.target.value)}
          >
            {REGIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="preferences-caption">
        Changing region clears provider picks, so they stay tied to the selected
        catalogue.
      </p>
      {loading ? (
        <Skeletons count={4} />
      ) : error ? (
        <CatalogNotice error={error} retry={retry} />
      ) : providers.length ? (
        <div className="preferences-provider-grid">
          {providers.map((provider) => (
            <button
              key={provider.id}
              type="button"
              className="preferences-provider-card"
              aria-pressed={draft.providerIds.includes(provider.id)}
              onClick={() =>
                onChange({
                  providerIds: draft.providerIds.includes(provider.id)
                    ? draft.providerIds.filter((v) => v !== provider.id)
                    : [...draft.providerIds, provider.id],
                })
              }
            >
              <Poster src={provider.logoUrl} />
              <span>{provider.name}</span>
              <span aria-hidden="true">
                {draft.providerIds.includes(provider.id) ? "✓" : "+"}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="preferences-empty">
          No providers were returned for this region. Continue without selecting
          one.
        </p>
      )}
    </section>
  );
}
