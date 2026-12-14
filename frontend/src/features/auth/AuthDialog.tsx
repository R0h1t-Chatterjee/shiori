import type { KeyboardEvent } from "react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import { AuthForm } from "./AuthForm";
import AdminAuth from "../admin/AdminAuth";
import type { AdminCategory } from "../admin/admin.service";
import type { TransitionPhase } from "./AuthGlass";
import { AuthGlass } from "./AuthGlass";
import { QrSignIn, QrSignInPreview } from "./QrSignIn";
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
  qr: {
    title: "Your phone. Your approval.",
    subtitle: "Continue on this browser with a secure sign-in request.",
  },
  admin: {
    title: "Admin dashboard.",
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
  const restoreFrame = useRef(0);
  const dismissTimer = useRef<number | undefined>(undefined);
  const dismissing = useRef(false);
  const [closing, setClosing] = useState(false);
  const [adminCategory,setAdminCategory] = useState<AdminCategory>("SUPER_ADMIN");

  const titleId = useId();
  const descriptionId = useId();

  const [qrOpen, setQrOpen] = useState(false);
  const [preview, setPreview] = useState(false);
  const [previewFeedback, setPreviewFeedback] = useState<
    "pending" | "long-error" | null
  >(null);
  const [view, setView] = useState<AuthView>(mode ?? "signin");
  const displayed = useRef<AuthView>(mode ?? "signin");
  const [phase, setPhase] = useState<TransitionPhase>("idle");

  const [draft, setDraft] = useState<AuthDraft>({
    fullName: "",
    email: "",
    identifier: "",
    phone: "",
    country: "IN",
  });

  const requested: AuthView =
    import.meta.env.DEV && previewView
      ? previewView
      : mode === "signin" && qrOpen
        ? "qr"
        : (mode ?? "signin");

  const open = mode !== null;
  const active = open && !closing && phase === "idle" && requested === view;
  const isAdmin = view === "admin";
  const copy = COPY[view];

  useEffect(() => {
    setQrOpen(false);
    setPreview(false);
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
      setPhase("idle");
      return;
    }

    const realmChange = requested === "admin" || displayed.current === "admin";

    if (
      !element.open ||
      reduced ||
      realmChange ||
      requested === displayed.current
    ) {
      displayed.current = requested;
      setView(requested);
      setPhase("idle");
      return;
    }

    setPhase("exit");
    closeButton.current?.focus({ preventScroll: true });

    const swap = window.setTimeout(() => {
      displayed.current = requested;
      setView(requested);
      setPhase("enter");
    }, 120);

    const finish = window.setTimeout(() => {
      setPhase("idle");

      if (dialog.current?.open) {
        heading.current?.focus({ preventScroll: true });
      }
    }, 240);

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
        "--auth-viewport-height",
        `${viewport.height}px`,
      );
      element.style.setProperty(
        "--auth-keyboard-offset",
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
      element.style.removeProperty("--auth-viewport-height");
      element.style.removeProperty("--auth-keyboard-offset");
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
    setQrOpen(false);
    setPreview(false);

    navigate(path, {
      replace: true,
      state: { authModal: modalOrigin(location.state) },
    });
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
    onQr: () => setQrOpen(true),
    preview: import.meta.env.DEV && Boolean(previewView),
    previewFeedback,
  };

  return (
    <dialog
      ref={dialog}
      className="auth-dialog"
      data-view={view}
      data-admin={isAdmin}
      data-admin-category={isAdmin?adminCategory:undefined}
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
        className="auth-close"
        aria-label="Close authentication"
        onClick={dismiss}
      >
        <span aria-hidden="true">×</span>
      </button>

      <AuthGlass view={view} phase={phase} reduced={reduced}>
        {import.meta.env.DEV && previewView && onPreviewView && (
          <nav
            className="auth-demo-controls"
            aria-label="Development authentication states"
          >
            {(
              ["signin", "signup", "qr", "forgot", "reset", "admin"] as const
            ).map((next) => (
              <button
                key={next}
                type="button"
                className="auth-text-button"
                aria-pressed={requested === next}
                onClick={() => onPreviewView(next)}
              >
                {next}
              </button>
            ))}
            <p className="auth-help">
              Development presentation only. No preview session or
              authentication adapter is created.
            </p>
            <button
              type="button"
              className="auth-text-button"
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
              className="auth-text-button"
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
        <header className="auth-head">
          <p className="auth-emblem">
            <span aria-hidden="true">栞</span>
            SHIORI{" "}
            <span className="auth-edition">
              {isAdmin ? "Restricted · ADMIN" : "auth"}
            </span>
          </p>

          <h1 ref={heading} id={titleId} tabIndex={-1}>
            {copy.title}
          </h1>

          <p id={descriptionId}>{copy.subtitle}</p>
        </header>

        {view === "qr" ? (
          <>
            {import.meta.env.DEV && (preview || previewView === "qr") ? (
              <QrSignInPreview
                active={active}
                onUsePassword={() => {
                  setQrOpen(false);
                  if (import.meta.env.DEV) onPreviewView?.("signin");
                }}
              />
            ) : (
              <QrSignIn
                active={active}
                onUsePassword={() => setQrOpen(false)}
              />
            )}

            {import.meta.env.DEV && (
              <button
                type="button"
                className="auth-text-button auth-preview-toggle"
                aria-pressed={preview}
                onClick={() => setPreview((value) => !value)}
              >
                {preview
                  ? "Return to connected QR sign-in"
                  : "Preview QR states without authentication"}
              </button>
            )}
          </>
        ) : view === "admin" ? (
          <AdminAuth key={`admin:${location.pathname}`} active={active} reduced={reduced} preview={import.meta.env.DEV && Boolean(previewView)} onCategory={setAdminCategory}/>
        ) : (
          <AuthForm
            key={`${view}:${location.search}`}
            mode={view}
            {...sharedFormProps}
          />
        )}

        {!isAdmin && (
          <nav className="auth-mode-navigation" aria-label="Authentication">
            {view === "signin" || view === "qr" ? (
              <>
                <span>New to SHIORI?</span>
                <Link
                  to="/register"
                  replace
                  state={{ authModal: modalOrigin(location.state) }}
                  onClick={() => setQrOpen(false)}
                >
                  Create an account
                </Link>
              </>
            ) : (
              <Link
                to="/login"
                replace
                state={{ authModal: modalOrigin(location.state) }}
                onClick={() => setQrOpen(false)}
              >
                ← Back to sign in
              </Link>
            )}
          </nav>
        )}
        {isAdmin && (
          <nav className="auth-mode-navigation" aria-label="Member access">
            <Link to="/login" replace>
              ← Return to member sign in
            </Link>
          </nav>
        )}
      </AuthGlass>
    </dialog>
  );
}
