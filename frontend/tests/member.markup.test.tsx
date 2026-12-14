import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import MovieCard from "../src/components/movies/MovieCard";
import LiquidGlassTabBar from "../src/components/navigation/LiquidGlassTabBar";
import AppHeader from "../src/components/navigation/AppHeader";
import LandingSections from "../src/features/landing/LandingSections";
import OpticalGlass from "../src/components/glass/OpticalGlass";
import { AppContext } from "../src/features/app/AppContext";
import type { CatalogMovie } from "../src/services/movieCatalog/movieCatalog.types";
const movie: CatalogMovie = {
  id: 123456,
  title: "Hidden Fixture Identity",
  year: "1988",
  language: "fr",
  posterUrl: "https://image.tmdb.org/t/p/w342/secret.jpg",
  backdropUrl: null,
  genreIds: [18],
};
describe("member static semantics, not browser acceptance", () => {
  test("Blind Mode conceals poster, title, id, year and identifying accessible labels", () => {
    const output = renderToStaticMarkup(
      <MovieCard
        movie={movie}
        blind
        position={2}
        onDetails={() => {
          throw Error("Blind details must never be offered");
        }}
      />,
    );
    for (const secret of [
      movie.title,
      String(movie.id),
      movie.year,
      "secret.jpg",
      "Movie details:",
      "Wishlist",
      "YouTube",
    ])
      expect(output).not.toContain(secret);
    expect(output).toContain("Mystery selection 2");
    expect(output).toContain("Actions hidden in Blind Mode");
    expect(output).not.toContain("<img");
  });
  test("standard movie cards expose keyboard button details and persistent touch action access", () => {
    const output = renderToStaticMarkup(
      <MovieCard movie={movie} onDetails={() => undefined} />,
    );
    expect(output).toContain("Movie details: Hidden Fixture Identity (1988)");
    expect(output).toContain('loading="lazy"');
    expect(output).toContain('aria-pressed="false"');
    expect(output).toContain("disabled");
  });
  test("six module links have router-derived current page and no bottom nav/tab roles", () => {
    const output = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/app/planner"]}>
        <LiquidGlassTabBar />
      </MemoryRouter>,
    );
    expect(output.match(/href="\/app\//g)).toHaveLength(6);
    expect(output.match(/aria-current="page"/g)).toHaveLength(1);
    expect(output).toMatch(
      /<a(?=[^>]*href="\/app\/planner")(?=[^>]*aria-current="page")[^>]*>/,
    );
    expect(output).toContain('aria-label="Cinema Arena"');
    expect(output).toContain(">Cinema Arena</span>");
    expect(output).not.toContain(">Arena</span>");
    expect(output).not.toContain('role="tab"');
    expect(output).not.toContain("bottom-navigation");
  });
  test("global utility labels use the approved names", () => {
    const output = renderToStaticMarkup(
      <MemoryRouter>
        <AppContext.Provider
          value={{
            preview: true,
            userId: null,
            profile: null,
            preferences: null,
            preferenceError: "",
            openDetails: () => undefined,
            openUtility: () => undefined,
          }}
        >
          <AppHeader />
        </AppContext.Provider>
      </MemoryRouter>,
    );
    for (const label of ["Search", "AI Concierge", "Notifications", "Profile"])
      expect(output).toContain(`aria-label="${label}"`);
  });
  test("Cinema Arena feature names remain standardized", () => {
    const output = renderToStaticMarkup(<LandingSections />);
    for (const label of [
      "Cinema Arena",
      "AI Fusion",
      "Request Ban",
      "Priority Picks",
      "Vote Lock",
      "Decision Conclusion",
      "Final Cut",
    ])
      expect(output).toContain(label);
    expect(output).not.toContain("Consensus Repair");
  });
  test("glass renders the readable frosted base before enhancement measurement", () => {
    const output = renderToStaticMarkup(
      <OpticalGlass material="refractive" refract>
        <button type="button">Readable control</button>
      </OpticalGlass>,
    );
    expect(output).toContain('data-optics="frosted"');
    expect(output).toContain("optical-surface");
    expect(output).toContain("Readable control");
    expect(output).not.toContain("feDisplacementMap");
  });
  test("Home provides honest feature boundaries and catalogue credits are separate", async () => {
    const HomePage = (await import("../src/pages/app/HomePage")).default;
    const output = renderToStaticMarkup(
      <MemoryRouter>
        <AppContext.Provider
          value={{
            preview: true,
            userId: null,
            profile: null,
            preferences: null,
            preferenceError: "",
            openDetails: () => undefined,
            openUtility: () => undefined,
          }}
        >
          <HomePage />
        </AppContext.Provider>
      </MemoryRouter>,
    );
    expect(output).toContain("Your next discovery");
    expect(output).toContain("No movie nights are connected yet");
    expect(output).toContain(
      "Rooms and invitations will appear when collaboration is connected",
    );
    expect(output).toContain("Popular on TMDB");
    expect(output).not.toContain("ZenX");
    expect(output).not.toContain("compatibility");
  });
});
