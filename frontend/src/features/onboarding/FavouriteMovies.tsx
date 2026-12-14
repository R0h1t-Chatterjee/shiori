import { useState } from "react";
import type { CatalogMovie } from "../../services/movieCatalog/movieCatalog.types";
import { CatalogNotice, MovieCard, Skeletons } from "./CatalogUi";
import { useCatalogResource } from "./onboarding.hooks";

export function FavouriteMovies({
  selectedIds,
  popular,
  knownMovies,
  onToggle,
  onAtmosphere,
}: {
  selectedIds: number[];
  popular: CatalogMovie[];
  knownMovies: Map<number, CatalogMovie>;
  onToggle: (movie: CatalogMovie) => void;
  onAtmosphere: (movie: CatalogMovie) => void;
}) {
  const [query, setQuery] = useState("");
  const search = useCatalogResource<CatalogMovie[]>(
    `search:${query}`,
    [],
    (catalog, signal) =>
      query.trim() ? catalog.search(query, signal) : Promise.resolve(popular),
    350,
  );
  const movies = query.trim() ? search.data : popular;
  return (
    <div className="preferences-favourites">
      <p className="preferences-section-intro">
        Some movies say more than words. Add the ones that feel like you.
      </p>
      <label className="preferences-search">
        <span className="preferences-sr-only">Search favourite movies</span>
        <span aria-hidden="true">⌕</span>
        <input
          type="search"
          value={query}
          maxLength={120}
          autoComplete="off"
          placeholder="Find a film you love…"
          onChange={(e) => setQuery(e.target.value)}
        />
        <kbd aria-hidden="true">TMDB</kbd>
      </label>
      {selectedIds.length > 0 && (
        <ul
          className="preferences-selected-films"
          aria-label="Selected favourite movies"
        >
          {selectedIds.map((id) => (
            <li key={id}>
              <span>{knownMovies.get(id)?.title ?? `Movie #${id}`}</span>
              <button
                type="button"
                aria-label={`Remove ${knownMovies.get(id)?.title ?? `movie ${id}`}`}
                onClick={() =>
                  onToggle(
                    knownMovies.get(id) ?? {
                      id,
                      title: `Movie #${id}`,
                      year: "",
                      posterUrl: null,
                      backdropUrl: null,
                      genreIds: [],
                      language: "",
                    },
                  )
                }
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="preferences-results-heading">
        <h3>{query.trim() ? "Search results" : "Popular right now on TMDB"}</h3>
        <span role="status">
          {query.trim() && search.loading
            ? "Searching…"
            : `${movies.length} movies`}
        </span>
      </div>
      {query.trim() && search.loading ? (
        <Skeletons />
      ) : query.trim() && search.error ? (
        <CatalogNotice error={search.error} retry={search.retry} />
      ) : movies.length ? (
        <div className="preferences-movie-grid">
          {movies.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              selected={selectedIds.includes(movie.id)}
              onToggle={() => onToggle(movie)}
              onAtmosphere={onAtmosphere}
            />
          ))}
        </div>
      ) : (
        <p className="preferences-empty" role="status">
          {query.trim()
            ? "No matching movies. Try another title, or continue without favourites."
            : "Movie suggestions are unavailable. You can add favourites another time."}
        </p>
      )}
    </div>
  );
}
