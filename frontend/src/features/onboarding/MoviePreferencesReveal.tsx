import type {
  CatalogGenre,
  CatalogLanguage,
  CatalogMovie,
  CatalogProvider,
} from "../../services/movieCatalog/movieCatalog.types";
import { MOODS, preferenceSummary } from "./onboarding.model";
import type { OnboardingPreferences } from "./onboarding.types";
import { Poster } from "./CatalogUi";

export function MoviePreferencesReveal({
  draft,
  genres,
  languages,
  providers,
  movies,
  onEdit,
}: {
  draft: OnboardingPreferences;
  genres: CatalogGenre[];
  languages: CatalogLanguage[];
  providers: CatalogProvider[];
  movies: Map<number, CatalogMovie>;
  onEdit: () => void;
}) {
  const summary = preferenceSummary(draft);
  const genreNames = draft.genreIds.map(
    (id) => genres.find((g) => g.id === id)?.name ?? `Genre #${id}`,
  );
  const languageNames = draft.languageCodes.map(
    (code) =>
      languages.find((l) => l.code === code)?.name ??
      new Intl.DisplayNames(["en"], { type: "language" }).of(code) ??
      code,
  );
  const moodNames = draft.moodIds.map(
    (id) => MOODS.find((m) => m.id === id)?.label ?? id,
  );
  const companyNames = draft.company.map(
    (v) =>
      ({
        solo: "Solo",
        friends: "Friends",
        family: "Family",
        partner: "Partner",
      })[v],
  );
  const runtimeNames = {
    any: "Any runtime",
    short: "Under 90 minutes",
    feature: "90–150 minutes",
    epic: "Over 150 minutes",
  };
  const lines = [
    genreNames,
    languageNames,
    moodNames,
    [runtimeNames[draft.runtime], ...companyNames],
  ];
  const sparks = Math.min(32, Math.max(8, summary.selections * 2));
  return (
    <section className="preferences-reveal" aria-labelledby="preferences-scene-title">
      <div className="preferences-reveal-top">
        <div>
          <p className="preferences-eyebrow">Act IV · Made of your choices</p>
          <h1 id="preferences-scene-title" tabIndex={-1}>
            This is your
            <br />
            <em>User Preferences.</em>
          </h1>
          <p className="preferences-lede">{summary.title}</p>
          <span className="preferences-profile-label">{summary.label}</span>
        </div>
        <div className="preferences-orb">
          <svg
            viewBox="0 0 360 360"
            role="img"
            aria-label="Abstract User Preferences visualization shaped by your selections"
          >
            <defs>
              <linearGradient id="preferences-spectrum" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="var(--amber)" />
                <stop offset="1" stopColor="var(--preferences-accent)" />
              </linearGradient>
            </defs>
            <circle cx="180" cy="180" r="156" className="preferences-orb-ring" />
            <circle
              cx="180"
              cy="180"
              r="126"
              className="preferences-orb-ring preferences-orb-ring-inner"
            />
            <g className="preferences-helix">
              {Array.from({ length: sparks }, (_, i) => {
                const y = 67 + (i * 226) / Math.max(1, sparks - 1);
                const x = Math.sin(i * 0.55) * 58;
                return (
                  <g key={i} style={{ animationDelay: `${i * 28}ms` }}>
                    <path
                      d={`M ${180 + x} ${y} Q 180 ${y + 12} ${180 - x} ${y}`}
                      stroke="url(#preferences-spectrum)"
                    />
                    <circle cx={180 + x} cy={y} r="4" fill="var(--amber)" />
                    <circle
                      cx={180 - x}
                      cy={y}
                      r="3"
                      fill="var(--preferences-accent)"
                    />
                  </g>
                );
              })}
            </g>
            <text x="180" y="337" textAnchor="middle">
              SHIORI · YOUR CINEMA SIGNATURE
            </text>
          </svg>
          <span className="preferences-orb-member" />
        </div>
      </div>
      <div className="preferences-profile-grid">
        {[
          "Your genres",
          "Your languages",
          "Your moods",
          "Your movie nights",
        ].map((label, i) => (
          <article className="preferences-profile-card" key={label}>
            <span className="preferences-card-index">0{i + 1}</span>
            <h2>{label}</h2>
            <div>
              {lines[i]?.length ? (
                lines[i]?.map((name) => (
                  <span className="preferences-profile-tag" key={name}>
                    {name}
                  </span>
                ))
              ) : (
                <p>Open to discovery</p>
              )}
            </div>
          </article>
        ))}
      </div>
      {draft.favouriteMovieIds.length > 0 && (
        <div className="preferences-reveal-favourites">
          <h2>The movies that made your mix</h2>
          <ul>
            {draft.favouriteMovieIds.map((id) => (
              <li key={id}>
                <Poster src={movies.get(id)?.posterUrl ?? null} />
                <span>{movies.get(id)?.title ?? `Movie #${id}`}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="preferences-reveal-streaming">
        <span>
          Watching from{" "}
          <strong>
            {new Intl.DisplayNames(["en"], { type: "region" }).of(
              draft.region,
            ) ?? draft.region}
          </strong>
        </span>
        <p>
          {draft.providerIds.length
            ? draft.providerIds
                .map(
                  (id) =>
                    providers.find((p) => p.id === id)?.name ??
                    `Provider #${id}`,
                )
                .join(" · ")
            : "No provider preference"}
        </p>
        <small>Provider selection does not confirm availability.</small>
      </div>
      <div className="preferences-reveal-note">
        <p>
          A starting point, not a label. This profile is a summary of your
          selections, with no AI personality score or compatibility percentage.
        </p>
        <button type="button" className="preferences-text-button" onClick={onEdit}>
          Edit preferences ↗
        </button>
      </div>
    </section>
  );
}
