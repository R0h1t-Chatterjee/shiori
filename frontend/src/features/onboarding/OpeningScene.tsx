import { useState } from "react";
import { CURATED_HERO_ARTWORK } from "../landing/heroArtwork";
import type { CatalogMovie } from "../../services/movieCatalog/movieCatalog.types";
import { Poster } from "./CatalogUi";

const TOUR = [
  {
    name: "Discover",
    number: "01",
    title: "Find your next obsession.",
    detail:
      "Explore stories through the genres, languages and moods you choose. Your preferences are a starting point, never a box.",
    icon: "✧",
  },
  {
    name: "Cinema Arena",
    number: "02",
    title: "Different tastes. One decision.",
    detail:
      "Nominate together, vote privately and let the collective result guide movie night. The host cannot replace the winner.",
    icon: "◈",
  },
  {
    name: "Planner",
    number: "03",
    title: "Make a night of it.",
    detail:
      "The planned shared space for turning your group's movie choice into a movie-night plan.",
    icon: "↗",
  },
  {
    name: "Library",
    number: "04",
    title: "Keep the stories that matter.",
    detail:
      "A planned home for your watchlist and viewing history, separate from your Cinema Arena votes.",
    icon: "▥",
  },
];
export function OpeningScene({
  movies,
  onBegin,
  onAtmosphere,
  onArtwork,
}: {
  movies: CatalogMovie[];
  onBegin: () => void;
  onAtmosphere: (m: CatalogMovie) => void;
  onArtwork?: (url: string | null) => void;
}) {
  const [tour, setTour] = useState<number | null>(null);
  const artworks = movies.length
    ? movies
        .slice(0, 4)
        .map((m) => ({
          id: String(m.id),
          title: m.title,
          imageUrl: m.posterUrl,
        }))
    : CURATED_HERO_ARTWORK;
  const card = tour === null ? null : TOUR[tour];
  return (
    <section className="preferences-opening" aria-labelledby="preferences-scene-title">
      <div className="preferences-welcome-copy">
        <p className="preferences-eyebrow">A story only you can write</p>
        <h1 id="preferences-scene-title" tabIndex={-1}>
          Every great story
          <br />
          starts with <em>you.</em>
        </h1>
        <p className="preferences-lede">
          The films you love. The worlds you escape to.
          <br />
          Let’s find the cinema that feels like you.
        </p>
        <button className="preferences-primary" type="button" onClick={onBegin}>
          Discover my preferences <span aria-hidden="true">↗</span>
        </button>
        <p className="preferences-whisper">
          Four acts. No wrong answers. Every choice is optional.
        </p>
      </div>
      <div
        className="preferences-ticket-stage"
        aria-label={
          movies.length ? "Popular movies from TMDB" : "Curated welcome artwork"
        }
      >
        <div className="preferences-ticket-orbit" aria-hidden="true" />
        {artworks.map((art, index) => (
          <button
            key={art.id}
            className={`preferences-glass-ticket preferences-glass-ticket-${index}`}
            type="button"
            aria-label={`Explore the atmosphere of ${art.title}`}
            onPointerEnter={() => {
              const movie = movies[index];
              if (movie) onAtmosphere(movie);
              else onArtwork?.(art.imageUrl);
            }}
            onFocus={() => {
              const movie = movies[index];
              if (movie) onAtmosphere(movie);
              else onArtwork?.(art.imageUrl);
            }}
            onClick={() => {
              const movie = movies[index];
              if (movie) onAtmosphere(movie);
              else onArtwork?.(art.imageUrl);
            }}
          >
            <Poster src={art.imageUrl} />
            <span className="preferences-ticket-bevel" />
            <span className="preferences-ticket-label">
              <span>SHIORI · ADMIT ONE</span>
              <strong>{art.title}</strong>
              <span>YOUR NEXT GREAT STORY</span>
            </span>
            <span className="preferences-ticket-hole" aria-hidden="true" />
          </button>
        ))}
        <span className="preferences-ticket-caption">
          {movies.length
            ? "A glimpse of the movies waiting for you"
            : "Curated artwork · live catalogue optional"}
        </span>
      </div>
      <div className="preferences-tour">
        <button
          type="button"
          className="preferences-text-button"
          aria-expanded={tour !== null}
          onClick={() => setTour(tour === null ? 0 : null)}
        >
          {tour === null ? "Take a quick look around" : "Close the tour"}{" "}
          <span aria-hidden="true">↗</span>
        </button>
        {card && (
          <div className="preferences-tour-panel">
            <nav aria-label="Product tour">
              {TOUR.map((item, index) => (
                <button
                  key={item.name}
                  type="button"
                  aria-current={tour === index ? "step" : undefined}
                  onClick={() => setTour(index)}
                >
                  {item.name}
                </button>
              ))}
            </nav>
            <div key={card.name} className="preferences-tour-story">
              <span aria-hidden="true">{card.icon}</span>
              <div>
                <p className="preferences-eyebrow">
                  {card.number} / {card.name}
                </p>
                <h2>{card.title}</h2>
                <p>{card.detail}</p>
                <small>
                  Product overview. Authenticated modules are not connected in
                  this preview.
                </small>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
