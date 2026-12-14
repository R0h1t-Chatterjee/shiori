import { memo, useState, type CSSProperties } from "react";
import type { CatalogMovie } from "../../services/movieCatalog/movieCatalog.types";
import { extractArtworkPalette } from "../../features/theme/themePalette";
import { WishlistButton } from "./MovieActions";
export interface MovieCardProps {
  movie: CatalogMovie;
  onDetails: (id: number) => void;
  blind?: boolean;
  position?: number;
}
function MovieCard({
  movie,
  onDetails,
  blind = false,
  position = 1,
}: MovieCardProps) {
  const [failed, setFailed] = useState(false),
    [color, setColor] = useState("255 194 71");
  if (blind)
    return (
      <article className="member-movie-card member-blind-card">
        <div className="member-poster member-blind-art" aria-hidden="true">
          栞
        </div>
        <h3>Mystery selection {position}</h3>
        <p>Identity concealed · Blind Mode</p>
        <button type="button" className="member-subtle-button" disabled>
          Actions hidden in Blind Mode
        </button>
      </article>
    );
  const light = () => {
    void extractArtworkPalette(movie.posterUrl).then((palette) =>
      setColor(palette.primary),
    );
  };
  return (
    <article
      className="member-movie-card"
      style={{ "--card-light": color } as CSSProperties}
      onPointerEnter={light}
      onFocus={light}
    >
      <button
        type="button"
        className="member-poster-button"
        onClick={() => onDetails(movie.id)}
        aria-label={`Movie details: ${movie.title}${movie.year ? ` (${movie.year})` : ""}`}
      >
        <span className="member-poster">
          {movie.posterUrl && !failed ? (
            <img
              src={movie.posterUrl}
              alt=""
              loading="lazy"
              decoding="async"
              width="342"
              height="513"
              onError={() => setFailed(true)}
            />
          ) : (
            <span className="member-missing-art" aria-hidden="true">
              栞<small>Artwork unavailable</small>
            </span>
          )}
          <span className="member-poster-shine" />
        </span>
        <h3>{movie.title}</h3>
        <span className="member-movie-meta">
          {movie.year || "Year unavailable"}
          {movie.language ? ` · ${movie.language.toUpperCase()}` : ""}
        </span>
      </button>
      <WishlistButton id={movie.id} title={movie.title} />
    </article>
  );
}
export default memo(MovieCard);
