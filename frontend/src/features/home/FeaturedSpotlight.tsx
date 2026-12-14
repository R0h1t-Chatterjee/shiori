import { useEffect, useState } from "react";
import type {
  CatalogGenre,
  CatalogMovie,
} from "../../services/movieCatalog/movieCatalog.types";
import { useArtworkTheme } from "../theme/ArtworkThemeProvider";
import { useAppContext } from "../app/AppContext";
import GlassLens from "../../components/glass/GlassLens";
import { WishlistButton } from "../../components/movies/MovieActions";

export default function FeaturedSpotlight({
  movies,
  genres,
}: {
  movies: CatalogMovie[];
  genres: CatalogGenre[];
}) {
  const [index, setIndex] = useState(0),
    movie = movies[index % Math.max(1, movies.length)],
    feature = useArtworkTheme(),
    { openDetails } = useAppContext();
  useEffect(() => {
    feature(movie?.backdropUrl ?? movie?.posterUrl ?? null);
    return () => feature(null);
  }, [movie?.id, movie?.backdropUrl, movie?.posterUrl, feature]);
  if (!movie)
    return (
      <section className="member-spotlight member-feature-empty">
        <p className="member-eyebrow">The spotlight</p>
        <h2>Your next great movie awaits.</h2>
        <p>Featured films appear when the catalogue is available.</p>
      </section>
    );
  const labels = movie.genreIds
    .map((id) => genres.find((g) => g.id === id)?.name)
    .filter(Boolean)
    .slice(0, 3);
  return (
    <section className="member-spotlight" aria-labelledby="spotlight-title">
      <div className="member-feature-art" key={movie.id}>
        {movie.backdropUrl ? (
          <img
            src={movie.backdropUrl}
            srcSet={`${movie.backdropUrl.replace("/w1280/", "/w780/")} 780w, ${movie.backdropUrl} 1280w`}
            sizes="(max-width: 800px) 100vw, 1200px"
            alt=""
            width="1280"
            height="720"
            fetchPriority="high"
            decoding="async"
            onError={(e) => {
              e.currentTarget.hidden = true;
            }}
          />
        ) : (
          <span className="member-feature-art-fallback" aria-hidden="true">
            栞
          </span>
        )}
      </div>
      <div className="member-feature-gradient" aria-hidden="true" />
      <GlassLens />
      <div className="member-feature-copy" key={`copy-${movie.id}`}>
        <p className="member-eyebrow">
          In the spotlight{" "}
          <span> / {String((index % movies.length) + 1).padStart(2, "0")}</span>
        </p>
        <h2 id="spotlight-title">{movie.title}</h2>
        <p className="member-feature-meta">
          {[movie.year, ...labels].filter(Boolean).join(" · ")}
        </p>
        <p className="member-feature-synopsis">
          {movie.overview ||
            "Explore this film’s details and find a new story for your next movie night."}
        </p>
        <div className="member-feature-actions">
          <button
            type="button"
            className="member-primary-button"
            onClick={() => openDetails(movie.id)}
          >
            Explore movie <span aria-hidden="true">↗</span>
          </button>
          <WishlistButton id={movie.id} title={movie.title} />
        </div>
      </div>
      <div className="member-feature-controls">
        <button
          type="button"
          className="member-icon-button"
          aria-label="Previous featured movie"
          onClick={() =>
            setIndex((v) => (v - 1 + movies.length) % movies.length)
          }
        >
          ←
        </button>
        <div
          className="member-feature-dots"
          aria-label="Featured movie selection"
        >
          {movies.map((m, i) => (
            <button
              key={m.id}
              type="button"
              aria-label={`Show featured movie ${i + 1}: ${m.title}`}
              aria-pressed={index % movies.length === i}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
        <button
          type="button"
          className="member-icon-button"
          aria-label="Next featured movie"
          onClick={() => setIndex((v) => (v + 1) % movies.length)}
        >
          →
        </button>
        <span className="member-sr-only" role="status">
          Featured movie {(index % movies.length) + 1} of {movies.length}:{" "}
          {movie.title}
        </span>
      </div>
    </section>
  );
}
