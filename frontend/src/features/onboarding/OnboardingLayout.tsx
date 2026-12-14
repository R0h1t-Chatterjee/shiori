import type { CSSProperties, ReactNode, RefObject } from "react";
import { ACTS, ACT_FOR_STAGE } from "./onboarding.model";
import type { OnboardingStage } from "./onboarding.types";

export function OnboardingLayout({
  children,
  stage,
  preview,
  accent,
  artwork,
  rootRef,
  busy,
  phase,
  onBack,
  onContinue,
  onSkip,
  onAct,
  status,
}: {
  children: ReactNode;
  stage: OnboardingStage;
  preview: boolean;
  accent: string;
  artwork: string | null;
  rootRef: RefObject<HTMLDivElement | null>;
  busy: boolean;
  phase: "idle" | "exit" | "enter";
  onBack: () => void;
  onContinue: () => void;
  onSkip: () => void;
  onAct: (act: number) => void;
  status: string;
}) {
  const act = ACT_FOR_STAGE[stage];
  return (
    <div
      className="movie-preferences"
      ref={rootRef}
      style={{ "--preferences-accent": accent } as CSSProperties}
      data-motion={phase}
    >
      <div className="preferences-atmosphere" aria-hidden="true">
        {artwork && <img src={artwork} alt="" decoding="async" />}
        <div className="preferences-atmosphere-wash" />
        <div className="preferences-atmosphere-grain" />
      </div>
      <a className="preferences-skip-link" href="#preferences-content">
        Skip to current scene
      </a>
      <header className="preferences-header">
        <a className="preferences-brand" href="/" aria-label="SHIORI home">
          SHIORI <span>栞</span>
        </a>
        <span className="preferences-header-edition">
          USER PREFERENCES <span aria-hidden="true">/</span> YOUR OPENING CREDITS
        </span>
        <span className="preferences-edition-badge">
          {preview
            ? "Development preview · no account"
            : "Your cinema, taking shape"}
        </span>
      </header>
      <div className="preferences-shell">
        <aside className="preferences-sidebar" aria-label="User Preferences progress">
          <p className="preferences-eyebrow">Your opening credits</p>
          <ol>
            {ACTS.map((label, index) => (
              <li
                key={label}
                data-current={index === act}
                data-passed={index < act}
              >
                <button
                  type="button"
                  disabled={busy || phase !== "idle"}
                  aria-current={index === act ? "step" : undefined}
                  onClick={() => onAct(index)}
                >
                  <span className="preferences-act-number" aria-hidden="true">
                    {index < act ? "✓" : String(index + 1).padStart(2, "0")}
                  </span>
                  <span>
                    <small>Act {String(index + 1).padStart(2, "0")}</small>
                    <strong>{label}</strong>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div className="preferences-sidebar-bottom">
            <span aria-hidden="true">✧</span>
            <p>
              There’s no right taste.
              <br />
              Only yours.
            </p>
            <small>Change any choice before you finish.</small>
          </div>
        </aside>
        <main id="preferences-content" className="preferences-main" tabIndex={-1}>
          <div
            className="preferences-mobile-progress"
            aria-label={`Act ${act + 1} of 4: ${ACTS[act]}`}
          >
            <span>{String(act + 1).padStart(2, "0")} / 04</span>
            <strong>{ACTS[act]}</strong>
          </div>
          <div
            className="preferences-progress-track"
            role="progressbar"
            aria-label="Current onboarding act"
            aria-valuemin={1}
            aria-valuemax={4}
            aria-valuenow={act + 1}
          >
            <span style={{ width: `${(act + 1) * 25}%` }} />
          </div>
          <div className="preferences-scene" inert={phase !== "idle" || busy}>
            {children}
          </div>
          <div className="preferences-save-status" role="status">
            {status}
          </div>
          <details className="preferences-credits">
            <summary>Catalogue & artwork credits</summary>
            <div>
              <a
                href="https://www.themoviedb.org"
                target="_blank"
                rel="noreferrer"
              >
                <img
                  src={`${import.meta.env.BASE_URL}credits/tmdb-approved.svg`}
                  alt="The Movie Database"
                  width="100"
                  height="14"
                />
              </a>
              <p>
                This product uses the TMDB API but is not endorsed or certified
                by TMDB.
              </p>
              <p>
                Provider preferences do not guarantee movie availability.
                Curated welcome artwork is used when the live catalogue is
                unavailable.
              </p>
            </div>
          </details>
        </main>
      </div>
      <footer className="preferences-navigation">
        <div>
          <button
            className="preferences-back"
            type="button"
            onClick={onBack}
            disabled={busy || phase !== "idle" || stage === "opening"}
          >
            ← Back
          </button>
          <span className="preferences-navigation-caption">
            {act === 3
              ? "Your choices. Your starting point."
              : "Make it yours. Or keep an open mind."}
          </span>
        </div>
        <div>
          <button
            type="button"
            className="preferences-skip"
            onClick={onSkip}
            disabled={busy || phase !== "idle"}
          >
            {stage === "reveal"
              ? "Finish for now"
              : stage === "opening"
                ? "Skip preferences"
                : "Skip"}
          </button>
          <button
            type="button"
            className="preferences-primary"
            onClick={onContinue}
            disabled={busy || phase !== "idle"}
          >
            {busy
              ? "Saving…"
              : stage === "reveal"
                ? "Enter SHIORI"
                : stage === "opening"
                  ? "Discover my preferences"
                  : "Continue"}
            <span aria-hidden="true">↗</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
