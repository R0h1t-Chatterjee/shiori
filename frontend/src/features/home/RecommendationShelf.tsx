import MovieCard from "../../components/movies/MovieCard";
import type { CatalogMovie } from "../../services/movieCatalog/movieCatalog.types";
import { useAppContext } from "../app/AppContext";
export default function RecommendationShelf({
  title,
  subtitle,
  movies,
  loading,
  error,
  retry,
}: {
  title: string;
  subtitle: string;
  movies: CatalogMovie[];
  loading: boolean;
  error: string;
  retry: () => void;
}) {
  const { openDetails } = useAppContext();
  return (
    <section className="member-shelf" aria-label={title}>
      <header className="member-section-heading">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <span className="member-section-mark" aria-hidden="true">
          ↗
        </span>
      </header>
      {loading ? (
        <div
          className="member-shelf-grid"
          role="status"
          aria-label={`Loading ${title}`}
        >
          {Array.from({ length: 6 }, (_, index) => (
            <div className="member-poster member-skeleton" key={index} />
          ))}
        </div>
      ) : error ? (
        <div className="member-inline-state" role="status">
          <p>{error}</p>
          <button type="button" className="member-subtle-button" onClick={retry}>
            Retry catalogue
          </button>
        </div>
      ) : movies.length ? (
        <div className="member-shelf-grid">
          {movies.map((movie) => (
            <MovieCard key={movie.id} movie={movie} onDetails={openDetails} />
          ))}
        </div>
      ) : (
        <p className="member-inline-state">
          No additional movies matched this shelf. Adjust User Preferences or explore
          the catalogue.
        </p>
      )}
    </section>
  );
}
