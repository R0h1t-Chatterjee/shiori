import { lazy, Suspense, useEffect, useState } from "react";
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";
import AppHeader from "../components/navigation/AppHeader";
import ArtworkThemeProvider from "../features/theme/ArtworkThemeProvider";
import { AppContext } from "../features/app/AppContext";
import {
  currentMember,
  loadMemberPreferences,
  readPreview,
  resolveOnboardingAccess,
} from "../features/onboarding/onboarding.service";
import { getAuthAdapter } from "../features/auth/auth.service";
import type { ServerSession } from "../features/auth/auth.types";
import type { OnboardingPreferences } from "../features/onboarding/onboarding.types";
import {
  assertAppMember,
  loadAccount,
  SESSION_CHANGED_EVENT,
  type MemberProfile,
} from "../features/app/app.services";
import { MovieActionsProvider } from "../components/movies/MovieActions";
import "../styles/app-shell.css";
const GlobalSearch = lazy(() => import("../features/search/GlobalSearch"));
const UtilityOverlay = lazy(() => import("../features/app/UtilityOverlay"));
const MovieDetails = lazy(() => import("../components/movies/MovieDetails"));
type Utility = "search" | "help" | "notifications" | "profile";
export default function AppShell({ preview = false }: { preview?: boolean }) {
  const isolatedPreview = import.meta.env.DEV && preview,
    navigate = useNavigate(),
    location = useLocation(),
    [params, setParams] = useSearchParams();
  const [access, setAccess] = useState<{
    path: string;
    session: ServerSession | null;
    pending: boolean;
    error: string;
  }>({ path: "", session: null, pending: true, error: "" });
  const [data, setData] = useState<{
    userId: string | null;
    preferences: OnboardingPreferences | null;
    profile: MemberProfile | null;
    error: string;
  }>({ userId: null, preferences: null, profile: null, error: "" });
  const [utility, setUtility] = useState<Utility | null>(null),
    [check, setCheck] = useState(0);
  const verified =
    isolatedPreview ||
    (!access.pending &&
      access.path === location.pathname &&
      resolveOnboardingAccess(access.session) === "home");
  const userId =
    verified && access.session?.kind === "member"
      ? access.session.userId
      : null;
  useEffect(() => {
    setUtility(null);
    if (import.meta.env.DEV && preview) {
      let preferences: OnboardingPreferences | null = null;
      try {
        preferences = readPreview(localStorage);
      } catch {
        /* Storage access can be disabled. Open discovery remains usable. */
      }
      setData({ userId: null, profile: null, preferences, error: "" });
      return;
    }
    const controller = new AbortController(),
      signal = controller.signal;
    setAccess((old) => ({ ...old, pending: true, error: "" }));
    void currentMember(signal)
      .then((session) => {
        if (signal.aborted) return;
        const result = resolveOnboardingAccess(session);
        if (result !== "home") {
          setAccess({
            path: location.pathname,
            session: null,
            pending: false,
            error: "",
          });
          setData({
            userId: null,
            preferences: null,
            profile: null,
            error: "",
          });
          const target =
            result === "onboarding"
              ? "/onboarding"
              : result === "admin"
                ? getAuthAdapter()?.destinations.adminDashboard
                : "/login";
          void navigate(
            target &&
              /^\/(?!\/)/.test(target) &&
              !target.includes("\\") &&
              !/^\/(?:app|dev\/app)(?:\/|$)/.test(target)
              ? target
              : "/admin/login",
            { replace: true },
          );
          return;
        }
        setAccess({
          path: location.pathname,
          session,
          pending: false,
          error: "",
        });
      })
      .catch(() => {
        if (!signal.aborted)
          setAccess({
            path: location.pathname,
            session: null,
            pending: false,
            error: "Your member session could not be confirmed.",
          });
      });
    return () => controller.abort();
  }, [isolatedPreview, location.pathname, navigate, check]);
  useEffect(() => {
    if (isolatedPreview) return;
    const refresh = () => {
        setAccess((old) => ({ ...old, pending: true }));
        setUtility(null);
        setCheck((value) => value + 1);
      },
      visible = () => {
        if (!document.hidden) refresh();
      };
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener(SESSION_CHANGED_EVENT, refresh);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener(SESSION_CHANGED_EVENT, refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [isolatedPreview]);
  useEffect(() => {
    if (isolatedPreview || !userId) return;
    const c = new AbortController();
    setData({ userId, preferences: null, profile: null, error: "" });
    void Promise.allSettled([
      loadMemberPreferences(userId, c.signal),
      loadAccount(userId, c.signal),
    ])
      .then(async ([p, account]) => {
        await assertAppMember(userId, c.signal);
        if (!c.signal.aborted)
          setData({
            userId,
            preferences: p.status === "fulfilled" ? p.value : null,
            profile: account.status === "fulfilled" ? account.value : null,
            error:
              p.status === "rejected"
                ? "User Preferences could not be loaded from your account."
                : "",
          });
      })
      .catch(() => {
        if (!c.signal.aborted)
          setData({
            userId,
            preferences: null,
            profile: null,
            error: "Account data could not be confirmed.",
          });
      });
    return () => c.abort();
  }, [userId, isolatedPreview]);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !e.altKey &&
        !e.isComposing
      ) {
        e.preventDefault();
        if (verified) {
          setUtility("search");
          document.getElementById("member-global-search")?.focus();
        }
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [verified]);
  const movieParam = params.get("movie"),
    movieId =
      movieParam && /^[1-9]\d{0,8}$/.test(movieParam)
        ? Number(movieParam)
        : null;
  const availableData =
    isolatedPreview || (verified && data.userId === userId)
      ? data
      : { preferences: null, profile: null, error: "" };
  const openDetails = (id: number) => {
    setUtility(null);
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.set("movie", String(id));
      return next;
    });
  };
  function dismissDetails() {
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.delete("movie");
        return next;
      },
      { replace: true },
    );
  }
  return (
    <ArtworkThemeProvider>
      <AppContext.Provider
        value={{
          preview: isolatedPreview,
          userId,
          profile: availableData.profile,
          preferences: availableData.preferences,
          preferenceError: availableData.error,
          openDetails,
          openUtility: setUtility,
        }}
      >
        <div className="member-shell">
          <a className="member-skip-link" href="#member-main">
            Skip to content
          </a>
          <AppHeader />
          {isolatedPreview && (
            <div className="member-preview-notice">
              <span>
                Development preview · no authenticated session · personal
                actions are temporary
              </span>
              <Link to="/dev/onboarding">User Preferences preview ↗</Link>
            </div>
          )}
          <MovieActionsProvider
            key={isolatedPreview ? "preview" : (userId ?? "unconfirmed")}
            preview={isolatedPreview}
            userId={userId}
          >
            <main id="member-main" className="member-main" tabIndex={-1}>
              {verified ? (
                <Outlet />
              ) : (
                <section className="member-access">
                  <h1>
                    {access.error
                      ? "Access could not be confirmed."
                      : "Preparing your cinema…"}
                  </h1>
                  <p role="status">
                    {access.error ||
                      "Checking your server-confirmed member session."}
                  </p>
                  {access.error && (
                    <button
                      type="button"
                      className="member-subtle-button"
                      onClick={() => setCheck((v) => v + 1)}
                    >
                      Retry session check
                    </button>
                  )}
                  <Link to="/login">Member sign in</Link>
                </section>
              )}
            </main>
            {verified && (
              <Suspense
                fallback={
                  <p className="member-overlay-loading" role="status">
                    Opening…
                  </p>
                }
              >
                {utility === "search" ? (
                  <GlobalSearch onDismiss={() => setUtility(null)} />
                ) : utility ? (
                  <UtilityOverlay
                    kind={utility}
                    onDismiss={() => setUtility(null)}
                  />
                ) : movieId ? (
                  <MovieDetails
                    key={movieId}
                    id={movieId}
                    onDismiss={dismissDetails}
                  />
                ) : null}
              </Suspense>
            )}
          </MovieActionsProvider>
          <details className="member-credits">
            <summary>Catalogue credits</summary>
            <img
              src="/credits/tmdb-approved.svg"
              width="110"
              height="32"
              alt="TMDB"
            />
            <p>
              This product uses the TMDB API but is not endorsed or certified by
              TMDB.
            </p>
            <p>
              Regional availability data by JustWatch via TMDB. SHIORI does not
              host or stream movies.
            </p>
          </details>
        </div>
      </AppContext.Provider>
    </ArtworkThemeProvider>
  );
}
