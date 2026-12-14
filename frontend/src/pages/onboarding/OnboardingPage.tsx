import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { getAuthAdapter } from "../../features/auth/auth.service";
import { useReducedMotion } from "../../features/auth/auth.hooks";
import { OnboardingLayout } from "../../features/onboarding/OnboardingLayout";
import { OpeningScene } from "../../features/onboarding/OpeningScene";
import {
  CinemaHabits,
  GenreSelection,
  LanguageMoodSelection,
} from "../../features/onboarding/PreferenceScenes";
import { MoviePreferencesReveal } from "../../features/onboarding/MoviePreferencesReveal";
import {
  adjacentStage,
  changeRegion,
  createPreferences,
  toggleSelection,
} from "../../features/onboarding/onboarding.model";
import {
  completeMemberPreferences,
  currentMember,
  hasPreferenceAdapter,
  loadMemberPreferences,
  PreferenceError,
  publicPreferenceError,
  readPreview,
  resolveOnboardingAccess,
  saveMemberPreferences,
  writePreview,
} from "../../features/onboarding/onboarding.service";
import type {
  OnboardingPreferences,
  OnboardingStage,
} from "../../features/onboarding/onboarding.types";
import {
  useArtworkAtmosphere,
  useCatalogResource,
  useCinemaPointer,
} from "../../features/onboarding/onboarding.hooks";
import type {
  CatalogGenre,
  CatalogLanguage,
  CatalogMovie,
  CatalogProvider,
} from "../../services/movieCatalog/movieCatalog.types";
import { CURATED_HERO_ARTWORK } from "../../features/landing/heroArtwork";
import "../../styles/onboarding.css";

function adminDestination(): string {
  const target = getAuthAdapter()?.destinations.adminDashboard ?? "/";
  return target.startsWith("/") &&
    !target.startsWith("//") &&
    !target.includes("\\") &&
    target !== "/onboarding"
    ? target
    : "/";
}
export default function OnboardingPage({
  preview = false,
}: {
  preview?: boolean;
}) {
  const isPreview = import.meta.env.DEV && preview;
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const saveController = useRef<AbortController | null>(null);
  const finishController = useRef<AbortController | null>(null);
  const transitionTimers = useRef<number[]>([]);
  const [ready, setReady] = useState(false),
    [unavailable, setUnavailable] = useState("");
  const [userId, setUserId] = useState("");
  const [loadedMemberDraft, setLoadedMemberDraft] = useState(false);
  const [draft, setDraft] = useState<OnboardingPreferences>(createPreferences);
  const [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [finished, setFinished] = useState(false),
    [finishing, setFinishing] = useState(false);
  const [phase, setPhase] = useState<"idle" | "exit" | "enter">("idle");
  const [status, setStatus] = useState("Checking your member session…");
  const [error, setError] = useState("");
  const [knownMovies, setKnownMovies] = useState(
    new Map<number, CatalogMovie>(),
  );
  const [activeArtwork, setActiveArtwork] = useState<string | null>(
    CURATED_HERO_ARTWORK[0]?.imageUrl ?? null,
  );
  const accent = useArtworkAtmosphere(activeArtwork);
  useCinemaPointer(root, reduced || !ready || finished);
  const genres = useCatalogResource<CatalogGenre[]>(
    "genres",
    [],
    (catalog, signal) => catalog.genres(signal),
  );
  const languages = useCatalogResource<CatalogLanguage[]>(
    "languages",
    [],
    (catalog, signal) => catalog.languages(signal),
  );
  const popular = useCatalogResource<CatalogMovie[]>(
    "popular",
    [],
    (catalog, signal) => catalog.popular(signal),
  );
  const providers = useCatalogResource<CatalogProvider[]>(
    `providers:${draft.region}`,
    [],
    (catalog, signal) => catalog.providers(draft.region, signal),
  );
  const favourites = useCatalogResource<CatalogMovie[]>(
    `favourites:${draft.favouriteMovieIds.join()}`,
    [],
    async (catalog, signal) => {
      const result: CatalogMovie[] = [];
      for (const id of draft.favouriteMovieIds) {
        if (signal.aborted) break;
        const movie = knownMovies.get(id) ?? (await catalog.movie(id, signal));
        if (movie) result.push(movie);
      }
      return result;
    },
  );

  useEffect(() => {
    const controller = new AbortController();
    const previousTitle = document.title;
    document.title = "User Preferences | SHIORI";
    if (isPreview) {
      try {
        const saved = readPreview(window.localStorage);
        setDraft(saved);
        setFinished(saved.onboardingComplete);
        setStatus(
          "Development preview. Preferences stay in this browser, not an account.",
        );
      } catch {
        setStatus(
          "Local storage is unavailable. This preview will keep changes in memory only.",
        );
      }
      setReady(true);
    } else if (!getAuthAdapter())
      setUnavailable(
        "User Authentication is not connected yet. User Preferences requires a server-confirmed member session.",
      );
    else
      void currentMember(controller.signal)
        .then(async (session) => {
          if (controller.signal.aborted) return;
          const access = resolveOnboardingAccess(session);
          if (access === "login") {
            navigate("/login", { replace: true });
            return;
          }
          if (access === "admin") {
            navigate(adminDestination(), { replace: true });
            return;
          }
          if (access === "home") {
            navigate("/app/home", { replace: true });
            return;
          }
          if (session?.kind !== "member") return;
          setUserId(session.userId);
          try {
            const saved = await loadMemberPreferences(
              session.userId,
              controller.signal,
            );
            if (!controller.signal.aborted) {
              setDraft(saved);
              setLoadedMemberDraft(true);
              setStatus("Your saved draft is ready.");
            }
          } catch {
            if (!controller.signal.aborted)
              setStatus(
                "Account preference saving is not connected or could not be loaded. Changes remain in this page until a save is confirmed.",
              );
          }
          if (!controller.signal.aborted) setReady(true);
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setUnavailable(
              "Your member session could not be confirmed. Please return to sign in.",
            );
        });
    return () => {
      controller.abort();
      document.title = previousTitle;
    };
  }, [isPreview, navigate]);

  useEffect(() => {
    setKnownMovies((previous) => {
      const next = new Map(previous);
      for (const movie of [...popular.data, ...favourites.data])
        next.set(movie.id, movie);
      return next;
    });
  }, [popular.data, favourites.data]);
  useEffect(() => {
    if (popular.data[0])
      setActiveArtwork(
        popular.data[0].backdropUrl ?? popular.data[0].posterUrl,
      );
  }, [popular.data]);
  useLayoutEffect(() => {
    if (!isPreview || !ready || !dirty || busy || finished) return;
    try {
      writePreview(window.localStorage, draft);
      setStatus("Preview draft saved in this browser only.");
    } catch {
      setStatus("Preview storage failed. These changes have not been saved.");
    }
  }, [isPreview, ready, dirty, busy, finished, draft]);
  useEffect(() => {
    if (isPreview || !ready || !dirty || busy || finished) return;
    const controller = new AbortController();
    saveController.current = controller;
    const timer = window.setTimeout(() => {
      if (hasPreferenceAdapter() && loadedMemberDraft) {
        setStatus("Saving your draft…");
        void saveMemberPreferences(userId, draft, controller.signal)
          .then(() => {
            if (!controller.signal.aborted)
              setStatus("Draft save confirmed by your preference service.");
          })
          .catch(() => {
            if (!controller.signal.aborted)
              setStatus(
                "Draft could not be saved. Your changes remain here; retry by continuing or editing.",
              );
          });
      } else
        setStatus(
          "Unsaved account draft. Preference saving is not connected yet.",
        );
    }, 600);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      if (saveController.current === controller) saveController.current = null;
    };
  }, [
    draft,
    ready,
    dirty,
    busy,
    finished,
    userId,
    isPreview,
    loadedMemberDraft,
  ]);
  useEffect(
    () => () => {
      transitionTimers.current.forEach(window.clearTimeout);
      saveController.current?.abort();
      finishController.current?.abort();
    },
    [],
  );
  useLayoutEffect(() => {
    if (ready && phase !== "exit")
      document
        .getElementById("preferences-scene-title")
        ?.focus({ preventScroll: true });
  }, [ready, draft.progress.stage, phase, finished]);

  function patch(change: Partial<OnboardingPreferences>) {
    if (busy || phase === "exit") return;
    setDirty(true);
    setDraft((previous) => ({
      ...previous,
      ...change,
      onboardingComplete: false,
    }));
  }
  function atmosphere(movie: CatalogMovie) {
    setActiveArtwork(movie.backdropUrl ?? movie.posterUrl);
  }
  function toggleMovie(movie: CatalogMovie) {
    setKnownMovies((previous) => new Map(previous).set(movie.id, movie));
    patch({
      favouriteMovieIds: toggleSelection(draft.favouriteMovieIds, movie.id),
    });
  }
  function go(stage: OnboardingStage) {
    if (phase !== "idle" || busy || stage === draft.progress.stage) return;
    setError("");
    const swap = () => {
      setDraft((previous) => ({
        ...previous,
        progress: { stage },
        onboardingComplete: false,
      }));
      setDirty(true);
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    if (reduced) {
      swap();
      return;
    }
    setPhase("exit");
    transitionTimers.current.push(
      window.setTimeout(() => {
        swap();
        setPhase("enter");
      }, 170),
    );
    transitionTimers.current.push(
      window.setTimeout(() => {
        setPhase("idle");
        transitionTimers.current = [];
      }, 460),
    );
  }
  async function finish() {
    if (busy || phase !== "idle" || finishController.current) return;
    saveController.current?.abort();
    const controller = new AbortController();
    finishController.current = controller;
    setBusy(true);
    setError("");
    try {
      if (!isPreview && !loadedMemberDraft)
        throw new PreferenceError(
          "Your saved account preferences could not be loaded. Reload before completing; no account data has been overwritten.",
        );
      if (isPreview) {
        const completed = {
          ...draft,
          progress: { stage: "reveal" as const },
          onboardingComplete: true,
        };
        writePreview(window.localStorage, completed);
        setDraft(completed);
        setStatus(
          "Preview completed locally only. No account or server preferences were changed.",
        );
      } else await completeMemberPreferences(userId, draft, controller.signal);
      if (controller.signal.aborted) return;
      setFinishing(true);
      transitionTimers.current.push(
        window.setTimeout(
          () => {
            if (isPreview) {
              setFinished(true);
              setFinishing(false);
              setBusy(false);
              finishController.current = null;
            } else navigate("/app/home", { replace: true });
          },
          reduced ? 0 : 650,
        ),
      );
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(publicPreferenceError(cause));
        setBusy(false);
        finishController.current = null;
      }
    }
  }
  if (unavailable)
    return (
      <div className="movie-preferences preferences-access">
        <a className="preferences-brand" href="/">
          SHIORI <span>栞</span>
        </a>
        <p className="preferences-eyebrow">Your cinema is waiting</p>
        <h1>User Preferences</h1>
        <p role="status">{unavailable}</p>
        <Link className="preferences-primary" to="/login">
          Return to sign in ↗
        </Link>
      </div>
    );
  if (!ready)
    return (
      <div className="movie-preferences preferences-access">
        <p role="status">Preparing your opening scene…</p>
      </div>
    );
  if (finished)
    return (
      <div className="movie-preferences preferences-access preferences-preview-finished">
        <p className="preferences-eyebrow">
          Development preview · local preferences only
        </p>
        <h1 id="preferences-scene-title" tabIndex={-1}>
          The next story
          <br />
          is <em>yours.</em>
        </h1>
        <p>
          Your preview preferences is saved in this browser. No authenticated session
          was created. Continue into the isolated User Dashboard preview.
        </p>
        <button
          className="preferences-primary"
          type="button"
          onClick={() => {
            setFinished(false);
            setDraft((previous) => ({
              ...previous,
              onboardingComplete: false,
              progress: { stage: "genres" },
            }));
            setDirty(true);
          }}
        >
          Edit my preview preferences ↗
        </button>
        {import.meta.env.DEV && (
          <Link className="preferences-primary" to="/dev/app/home">
            Enter the application preview ↗
          </Link>
        )}
        <Link className="preferences-text-button" to="/">
          Return to SHIORI’s landing page
        </Link>
      </div>
    );
  const stage = draft.progress.stage;
  const actStages: OnboardingStage[] = [
    "opening",
    "genres",
    "habits",
    "reveal",
  ];
  return (
    <>
      <OnboardingLayout
        stage={stage}
        preview={isPreview}
        accent={accent}
        artwork={activeArtwork}
        rootRef={root}
        busy={busy}
        phase={phase}
        status={status}
        onBack={() => go(adjacentStage(stage, -1))}
        onContinue={() => {
          if (stage === "reveal") void finish();
          else go(adjacentStage(stage, 1));
        }}
        onSkip={() => {
          if (stage === "reveal") void finish();
          else go(stage === "opening" ? "reveal" : adjacentStage(stage, 1));
        }}
        onAct={(act) => go(actStages[act] ?? "opening")}
      >
        {error && (
          <p className="preferences-error" role="alert">
            {error}
          </p>
        )}
        {stage === "opening" && (
          <OpeningScene
            movies={popular.data}
            onBegin={() => go("genres")}
            onAtmosphere={atmosphere}
            onArtwork={setActiveArtwork}
          />
        )}
        {stage === "genres" && (
          <GenreSelection
            draft={draft}
            genres={genres.data}
            popular={popular.data}
            loading={genres.loading}
            error={genres.error}
            retry={genres.retry}
            onToggle={(id) =>
              patch({ genreIds: toggleSelection(draft.genreIds, id) })
            }
            onAtmosphere={atmosphere}
          />
        )}
        {stage === "taste" && (
          <LanguageMoodSelection
            draft={draft}
            languages={languages.data}
            languageError={languages.error}
            popular={popular.data}
            knownMovies={knownMovies}
            onChange={patch}
            onMovie={toggleMovie}
            onAtmosphere={atmosphere}
          />
        )}
        {stage === "habits" && (
          <CinemaHabits
            draft={draft}
            onChange={patch}
            onRegion={(region) => {
              setDirty(true);
              setDraft((previous) => changeRegion(previous, region));
            }}
            providers={providers.data}
            loading={providers.loading}
            error={providers.error}
            retry={providers.retry}
          />
        )}
        {stage === "reveal" && (
          <MoviePreferencesReveal
            draft={draft}
            genres={genres.data}
            languages={languages.data}
            providers={providers.data}
            movies={knownMovies}
            onEdit={() => go("genres")}
          />
        )}
      </OnboardingLayout>
      {finishing && (
        <div className="preferences-completion" role="status">
          <span className="preferences-completion-sigil" aria-hidden="true">
            栞
          </span>
          <p>
            {isPreview ? "Your preview is ready." : "Your User Preferences are saved."}
          </p>
          <h2>The next story is yours.</h2>
        </div>
      )}
    </>
  );
}

