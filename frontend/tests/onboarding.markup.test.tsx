/** Static React markup checks only; these do not assert browser layout or motion. */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { OpeningScene } from "../src/features/onboarding/OpeningScene";
import {
  CinemaHabits,
  GenreSelection,
  LanguageMoodSelection,
} from "../src/features/onboarding/PreferenceScenes";
import { MoviePreferencesReveal } from "../src/features/onboarding/MoviePreferencesReveal";
import { createPreferences } from "../src/features/onboarding/onboarding.model";
import { OnboardingLayout } from "../src/features/onboarding/OnboardingLayout";
const noop = () => {};
describe("four-act static rendering", () => {
  test("opening provides an optional tour and cinematic ticket artwork", () => {
    const html = renderToStaticMarkup(
      <OpeningScene movies={[]} onBegin={noop} onAtmosphere={noop} />,
    );
    expect(html).toContain("Discover my preferences");
    expect(html).toContain("Take a quick look around");
    expect(html).toContain("Curated welcome artwork");
    expect(html.match(/class="preferences-glass-ticket /g)?.length).toBe(4);
  });
  test("genre cards expose real selected-state buttons and representative titles", () => {
    const html = renderToStaticMarkup(
      <GenreSelection
        draft={{ ...createPreferences(), genreIds: [28] }}
        genres={[{ id: 28, name: "Action" }]}
        popular={[
          {
            id: 11,
            title: "Fixture representative",
            year: "2000",
            posterUrl: null,
            backdropUrl: null,
            genreIds: [28],
            language: "en",
          },
        ]}
        loading={false}
        error=""
        retry={noop}
        onToggle={noop}
        onAtmosphere={noop}
      />,
    );
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("Fixture representative");
  });
  test("language/mood preferences and favourites disclosure stay optional and labelled", () => {
    const html = renderToStaticMarkup(
      <LanguageMoodSelection
        draft={{ ...createPreferences(), moodIds: ["wonder"] }}
        languages={[]}
        languageError="offline"
        popular={[]}
        knownMovies={new Map()}
        onChange={noop}
        onMovie={noop}
        onAtmosphere={noop}
      />,
    );
    expect(html).toContain("Built-in language choices");
    expect(html).toContain("These are not TMDB genres or AI classifications");
    expect(html).toContain("<details");
    expect(html).toContain('aria-pressed="true"');
  });
  test("habit cards include editable region and honest provider availability copy", () => {
    const html = renderToStaticMarkup(
      <CinemaHabits
        draft={createPreferences()}
        onChange={noop}
        onRegion={noop}
        providers={[]}
        loading={false}
        error=""
        retry={noop}
      />,
    );
    expect(html).toContain("Viewing region");
    expect(html).toContain('value="IN" selected=""');
    expect(html).toContain("not guarantee a film is available");
  });
  test("all-skipped reveal is open discovery without invented scores", () => {
    const html = renderToStaticMarkup(
      <MoviePreferencesReveal
        draft={createPreferences()}
        genres={[]}
        languages={[]}
        providers={[]}
        movies={new Map()}
        onEdit={noop}
      />,
    );
    expect(html).toContain("Open discovery");
    expect(html).toContain("Edit preferences");
    expect(html).toContain("<em>User Preferences.</em>");
    expect(html).not.toContain("Movie Preferences");
    expect(html).not.toMatch(/\d+%/);
    expect(html).toContain("No provider preference");
  });
  test("the layout keeps Back/Continue/Skip, act progress and attribution accessible", () => {
    const html = renderToStaticMarkup(
      <OnboardingLayout
        stage="taste"
        preview
        accent="#ffc247"
        artwork={null}
        rootRef={{ current: null }}
        busy={false}
        phase="idle"
        onBack={noop}
        onContinue={noop}
        onSkip={noop}
        onAct={noop}
        status="Preview only"
      >
        <p>Fixture stage</p>
      </OnboardingLayout>,
    );
    expect(html).toContain("Development preview");
    expect(html).toContain("USER PREFERENCES");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="2"');
    expect(html).toContain("← Back");
    expect(html).toContain("Continue");
    expect(html).toContain(">Skip</button>");
    expect(html).toContain(
      "This product uses the TMDB API but is not endorsed or certified by TMDB.",
    );
    expect(html).toContain("tmdb-approved.svg");
  });
});
