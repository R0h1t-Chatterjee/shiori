import type { KeyboardEvent } from "react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import { AuthForm } from "./AuthForm";
import SentinelAuth from "./sentinel/SentinelAuth";
import type { AdminCategory } from "./sentinel/sentinel.service";
import type { TransitionPhase } from "./AuthGlass";
import { AuthGlass } from "./AuthGlass";
import { PasskeyPanel } from "./PasskeyPanel";
import { useReducedMotion } from "./auth.hooks";
import { resumeMemberSession } from "./auth.service";
import type { AuthDraft, AuthFormMode, AuthView } from "./auth.types";

import "../../styles/auth.css";

const COPY: Record<AuthView, { title: string; subtitle: string }> = {
  signin: {
    title: "Welcome back.",
    subtitle: "Your next great movie night starts here.",
  },
  signup: {
    title: "Make room for your taste.",
    subtitle: "Create your SHIORI account.",
  },
  forgot: {
    title: "Find your way back.",
    subtitle: "We’ll help you request a password reset.",
  },
  reset: {
    title: "A fresh start.",
    subtitle: "Choose a new password for your account.",
  },
  passkey: {
    title: "Your passkey.",
    subtitle: "A secure way to sign in on a compatible device.",
  },
  admin: {
    title: "Control Room.",
    subtitle: "Individual identity. Mandatory authenticator verification.",
  },
};

function modalOrigin(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    "authModal" in state &&
    state.authModal === true
  );
}

export default function AuthDialog({
  mode,
  previewView,
  onPreviewView,
  onPreviewDismiss,
}: {
  mode: AuthFormMode | null;
  previewView?: AuthView;
  onPreviewView?: (view: AuthView) => void;
  onPreviewDismiss?: () => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const reduced = useReducedMotion();

  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const passkeySource = useRef<DOMRect | null>(null);
  const passkeyAnchor = useRef<HTMLButtonElement | null>(null);
  const restoreFrame = useRef(0);
  const dismissTimer = useRef<number | undefined>(undefined);
  const dismissing = useRef(false);
  const [closing, setClosing] = useState(false);
  const [adminCategory,setAdminCategory] = useState<AdminCategory>("SUPER_ADMIN");

  const titleId = useId();
  const descriptionId = useId();

  const [passkeyRequested, setPasskeyRequested] = useState(false);
  const [previewFeedback, setPreviewFeedback] = useState<
    "pending" | "long-error" | null
  >(null);
  const [view, setView] = useState<AuthView>(mode ?? "signin");
  const displayed = useRef<AuthView>(mode ?? "signin");
  const [phase, setPhase] = useState<TransitionPhase>("idle");
  const switching = useRef(false);

  const [draft, setDraft] = useState<AuthDraft>({
    fullName: "",
    email: "",
    identifier: "",
    phone: "",
    country: "IN",
  });

  const passkeyOpen = mode === "signin" && passkeyRequested && !(import.meta.env.DEV && previewView);
  const requested: AuthView =
    import.meta.env.DEV && previewView
      ? previewView
      : (mode ?? "signin");

  const open = mode !== null;
  const active = open && !closing && phase === "idle" && requested === view;
  const isAdmin = view === "admin";
  const copy = COPY[view];

  useEffect(() => {
    setPasskeyRequested(false);
  }, [mode]);

  useEffect(() => {
    dismissing.current = false;
    setClosing(false);
    setPreviewFeedback(null);
    return () => {
      window.clearTimeout(dismissTimer.current);
    };
  }, [location.key, open]);

  useLayoutEffect(() => {
    const element = dialog.current;

    if (!mode || !element) {
      switching.current = false;
      setPhase("idle");
      return;
    }

    const realmChange = requested === "admin" || displayed.current === "admin";

    if (
      !element.open ||
      reduced ||
      realmChange ||
      (requested === displayed.current && !switching.current)
    ) {
      switching.current = false;
      displayed.current = requested;
      setView(requested);
      setPhase("idle");
      return;
    }

    const memberSwitch = (requested === "signin" || requested === "signup") &&
      (displayed.current === "signin" || displayed.current === "signup");
    switching.current = memberSwitch;
    setPhase("exit");
    closeButton.current?.focus({ preventScroll: true });

    const swap = window.setTimeout(() => {
      displayed.current = requested;
      setView(requested);
      setPhase("enter");
    }, memberSwitch ? 850 : 120);

    const finish = window.setTimeout(() => {
      setPhase("idle");
      switching.current = false;

      if (dialog.current?.open) {
        heading.current?.focus({ preventScroll: true });
      }
    }, memberSwitch ? 1700 : 240);

    return () => {
      window.clearTimeout(swap);
      window.clearTimeout(finish);
    };
  }, [mode, requested, reduced]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element || !open) return;
    cancelAnimationFrame(restoreFrame.current);

    const originalFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousOverflow = document.body.style.overflow;
    const previousGutter = document.documentElement.style.scrollbarGutter;

    document.documentElement.style.scrollbarGutter = "stable";
    document.body.style.overflow = "hidden";

    if (!element.open) element.showModal();
    heading.current?.focus({ preventScroll: true });

    // Mobile keyboards and pinch zoom can shrink the visual viewport without
    // resizing the layout viewport used to centre a native dialog.
    const viewport = window.visualViewport;
    let viewportFrame = 0;
    const measureViewport = () => {
      viewportFrame = 0;
      if (!viewport) return;
      element.style.setProperty(
        "--prism-viewport-height",
        `${viewport.height}px`,
      );
      element.style.setProperty(
        "--prism-keyboard-offset",
        `${viewport.offsetTop + (viewport.height - window.innerHeight) / 2}px`,
      );
    };
    const scheduleViewport = () => {
      if (!viewportFrame)
        viewportFrame = requestAnimationFrame(measureViewport);
    };
    measureViewport();
    viewport?.addEventListener("resize", scheduleViewport);
    viewport?.addEventListener("scroll", scheduleViewport);

    return () => {
      cancelAnimationFrame(viewportFrame);
      viewport?.removeEventListener("resize", scheduleViewport);
      viewport?.removeEventListener("scroll", scheduleViewport);
      element.style.removeProperty("--prism-viewport-height");
      element.style.removeProperty("--prism-keyboard-offset");
      if (element.open) element.close();

      document.body.style.overflow = previousOverflow;
      document.documentElement.style.scrollbarGutter = previousGutter;

      restoreFrame.current = requestAnimationFrame(() => {
        if (
          originalFocus?.isConnected &&
          originalFocus.getClientRects().length > 0 &&
          !originalFocus.closest("[inert]")
        ) {
          originalFocus.focus({ preventScroll: true });
          return;
        }

        document
          .querySelector<HTMLElement>(".public-navbar-brand")
          ?.focus({ preventScroll: true });
      });
    };
  }, [open]);

  useEffect(() => {
    if (mode !== "signin" || (import.meta.env.DEV && previewView)) return;

    const controller = new AbortController();

    void resumeMemberSession(controller.signal).catch(() => {
      // Submission displays actionable errors.
      // An unavailable initial session check must not invent a session.
    });

    return () => controller.abort();
  }, [mode, previewView]);

  useEffect(() => {
    if (!mode) return;

    const previous = document.title;
    document.title = `${COPY[mode].title} | SHIORI`;

    return () => {
      document.title = previous;
    };
  }, [mode]);

  function dismiss() {
    if (dismissing.current) return;
    dismissing.current = true;
    setClosing(true);
    if (reduced) return finishDismiss();
    dismissTimer.current = window.setTimeout(finishDismiss, 180);
  }

  function finishDismiss() {
    if (import.meta.env.DEV && onPreviewDismiss) {
      onPreviewDismiss();
      return;
    }
    if (modalOrigin(location.state)) {
      navigate(-1);
    } else {
      navigate("/", { replace: true });
    }
  }

  function switchRoute(path: string) {
    setPasskeyRequested(false);

    navigate(path, {
      replace: true,
      state: { authModal: modalOrigin(location.state) },
    });
  }

  function returnFromPasskey() {
    setPasskeyRequested(false);
    requestAnimationFrame(() => passkeyAnchor.current?.focus({ preventScroll: true }));
  }

  function trapTab(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;

    const elements = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not(:disabled), " +
          "select:not(:disabled), textarea:not(:disabled), " +
          'a[href], summary, [tabindex]:not([tabindex="-1"])',
      ),
    ).filter(
      (element) =>
        element.getClientRects().length > 0 && !element.closest("[inert]"),
    );

    const first = elements[0];
    const last = elements[elements.length - 1];

    if (!first || !last) {
      event.preventDefault();
      closeButton.current?.focus();
      return;
    }

    const current = document.activeElement;
    const included = elements.some((element) => element === current);

    if (event.shiftKey && (current === first || !included)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (current === last || !included)) {
      event.preventDefault();
      first.focus();
    }
  }

  function patchDraft(patch: Partial<AuthDraft>) {
    setDraft((previous) => ({ ...previous, ...patch }));
  }

  const sharedFormProps = {
    active,
    draft,
    onDraftChange: patchDraft,
    onForgot: () => switchRoute("/forgot-password"),
    onPasskey: (source: DOMRect, element: HTMLButtonElement) => {
      passkeySource.current = source;
      passkeyAnchor.current = element;
      setPasskeyRequested(true);
    },
    onPasskeyAnchor: (element: HTMLButtonElement | null) => {
      passkeyAnchor.current = element;
    },
    preview: import.meta.env.DEV && Boolean(previewView),
    previewFeedback,
  };

  return (
    <dialog
      ref={dialog}
      className="prism-dialog"
      data-view={view}
      data-admin={isAdmin}
      data-sentinel-category={isAdmin?adminCategory:undefined}
      data-passkey-open={passkeyOpen ? "true" : undefined}
      data-closing={closing}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onKeyDown={trapTab}
    >
      <button
        ref={closeButton}
        type="button"
        className="prism-close"
        aria-label="Close authentication"
        onClick={dismiss}
      >
        <span aria-hidden="true">×</span>
      </button>

      <AuthGlass view={view} phase={phase} reduced={reduced} target={requested} switching={switching.current}>
        {import.meta.env.DEV && previewView && onPreviewView && (
          <nav
            className="prism-demo-controls"
            aria-label="Development authentication states"
          >
            {(
              ["signin", "signup", "passkey", "forgot", "reset", "admin"] as const
            ).map((next) => (
              <button
                key={next}
                type="button"
                className="prism-text-button"
                aria-pressed={requested === next}
                onClick={() => onPreviewView(next)}
              >
                {next}
              </button>
            ))}
            <p className="prism-help">
              Development presentation only. No preview session or
              authentication adapter is created.
            </p>
            <button
              type="button"
              className="prism-text-button"
              aria-pressed={previewFeedback === "pending"}
              onClick={() =>
                setPreviewFeedback((value) =>
                  value === "pending" ? null : "pending",
                )
              }
            >
              Pending form
            </button>
            <button
              type="button"
              className="prism-text-button"
              aria-pressed={previewFeedback === "long-error"}
              onClick={() =>
                setPreviewFeedback((value) =>
                  value === "long-error" ? null : "long-error",
                )
              }
            >
              Long error message
            </button>
          </nav>
        )}
        <div className="prism-main"><header className="prism-head">
          <p className="prism-emblem">
            <span aria-hidden="true">栞</span>
            SHIORI{" "}
            <span className="prism-edition">
              {isAdmin ? "Restricted · SENTINEL" : "PRISM"}
            </span>
          </p>

          <h1 ref={heading} id={titleId} tabIndex={-1}>
            {copy.title}
          </h1>

          <p id={descriptionId}>{copy.subtitle}</p>
        </header>

        {passkeyOpen ? (
          <>
            <div className="prism-passkey-underlay" aria-hidden="true" inert>
              <AuthForm
                key={`passkey-anchor:${location.search}`}
                mode="signin"
                {...sharedFormProps}
                active={false}
              />
            </div>
            <PasskeyPanel
              source={passkeySource.current}
              anchorRef={passkeyAnchor}
              reduced={reduced}
              active={active}
              onBack={returnFromPasskey}
            />
          </>
        ) : view === "passkey" ? (
          <>
            <PasskeyPanel source={passkeySource.current} reduced={reduced} active={active} preview={import.meta.env.DEV && Boolean(previewView)} onBack={() => { setPasskeyRequested(false); if (import.meta.env.DEV) onPreviewView?.("signin"); }} />
          </>
        ) : view === "admin" ? (
          <SentinelAuth key={`sentinel:${location.pathname}`} active={active} reduced={reduced} preview={import.meta.env.DEV && Boolean(previewView)} onCategory={setAdminCategory}/>
        ) : (
          <AuthForm
            key={`${view}:${location.search}`}
            mode={view}
            {...sharedFormProps}
          />
        )}

        </div>{!isAdmin && (
          <nav className="prism-mode-navigation" aria-label="Authentication">
            {view === "signin" || view === "passkey" ? (
              <>
                <span className="prism-invitation-title">New to SHIORI?</span>
                <span className="prism-invitation-copy">Bring your people together for the next great movie night.</span>
                <Link
                  to="/register"
                  replace
                  state={{ authModal: modalOrigin(location.state) }}
                  onClick={() => setPasskeyRequested(false)}
                >
                  Create an account →
                </Link>
              </>
            ) : (
              <><span className="prism-invitation-title">Welcome back.</span><span className="prism-invitation-copy">Your cinema and your people are waiting.</span><Link
                to="/login"
                replace
                state={{ authModal: modalOrigin(location.state) }}
                onClick={() => setPasskeyRequested(false)}
              >
                ← Back to sign in
              </Link></>
            )}
          </nav>
        )}
        {isAdmin && (
          <nav className="prism-mode-navigation" aria-label="Member access">
            <Link to="/login" replace>
              ← Return to member sign in
            </Link>
          </nav>
        )}
      </AuthGlass>
    </dialog>
  );
}
