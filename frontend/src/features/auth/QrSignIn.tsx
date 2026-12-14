import { useEffect, useRef, useState } from "react";

import {
  AuthProblem,
  finishAuthentication,
  publicAuthError,
  requireAuthAdapter,
} from "./auth.service";
import type { QrChallenge, QrStatus } from "./auth.types";

interface QrProps {
  active: boolean;
  onUsePassword: () => void;
}

interface QrViewProps {
  challenge: QrChallenge | null;
  status: QrStatus;
  remaining: number;
  pending: boolean;
  error: string | null;
  demo?: boolean;
  onRefresh: () => void;
  onUsePassword: () => void;
}

function validModules(value: unknown): value is boolean[][] {
  if (!Array.isArray(value)) return false;

  const size = value.length;

  return (
    size >= 21 &&
    size <= 177 &&
    (size - 17) % 4 === 0 &&
    value.every(
      (row: unknown) =>
        Array.isArray(row) &&
        row.length === size &&
        row.every((cell: unknown) => typeof cell === "boolean"),
    )
  );
}

function safeImage(source: string | undefined): string | null {
  if (!source) return null;

  if (/^data:image\/(?:png|webp);base64,[A-Za-z0-9+/=]+$/.test(source)) {
    return source;
  }

  try {
    const url = new URL(source, window.location.origin);

    return url.origin === window.location.origin &&
      url.protocol === window.location.protocol
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function validStatus(value: unknown): value is QrStatus {
  return (
    value === "waiting" ||
    value === "scanned" ||
    value === "confirmed" ||
    value === "expired"
  );
}

/**
 * Production state changes come only from the configured backend adapter.
 * Neither countdown nor decorative scanner motion can approve a session.
 */
export function QrSignIn({ active, onUsePassword }: QrProps) {
  const [generation, setGeneration] = useState(0);
  const [challenge, setChallenge] = useState<QrChallenge | null>(null);
  const [status, setStatus] = useState<QrStatus>("waiting");
  const [remaining, setRemaining] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!active) return;

    const current = new AbortController();
    controller.current = current;

    let pollTimer = 0;
    let clockTimer = 0;
    let done = false;
    let liveChallenge: QrChallenge | null = null;

    setPending(true);
    setChallenge(null);
    setStatus("waiting");
    setRemaining(0);
    setError(null);

    function isCurrent() {
      return !current.signal.aborted && controller.current === current;
    }

    function expire() {
      if (!isCurrent() || done) return;

      done = true;
      window.clearTimeout(pollTimer);
      window.clearInterval(clockTimer);
      setRemaining(0);
      setStatus("expired");
    }

    function tick() {
      if (!isCurrent() || !liveChallenge || done) return;

      const seconds = Math.max(
        0,
        Math.ceil((liveChallenge.expiresAt - Date.now()) / 1000),
      );

      setRemaining(seconds);

      if (seconds === 0) expire();
    }

    async function poll() {
      if (!isCurrent() || !liveChallenge || done) return;

      if (Date.now() >= liveChallenge.expiresAt) {
        expire();
        return;
      }

      try {
        const update = await requireAuthAdapter().qr.read(
          liveChallenge.id,
          current.signal,
        );

        if (!isCurrent() || done) return;

        if (Date.now() >= liveChallenge.expiresAt) {
          expire();
          return;
        }

        if (
          update.challengeId !== liveChallenge.id ||
          !validStatus(update.status)
        ) {
          throw new AuthProblem(
            "The sign-in code could not be confirmed. Refresh it.",
          );
        }

        if (update.status === "expired") {
          expire();
          return;
        }

        setStatus(update.status);

        if (update.status === "confirmed") {
          done = true;
          window.clearInterval(clockTimer);

          await finishAuthentication("member", current.signal);
          return;
        }

        pollTimer = window.setTimeout(() => {
          void poll();
        }, 1500);
      } catch (failure) {
        if (!isCurrent()) return;

        done = true;
        window.clearInterval(clockTimer);
        setError(publicAuthError(failure));
      }
    }

    async function start() {
      try {
        const next = await requireAuthAdapter().qr.create(current.signal);

        if (!isCurrent()) return;

        if (
          !next.id ||
          !Number.isFinite(next.expiresAt) ||
          (!validModules(next.modules) && !safeImage(next.imageSrc))
        ) {
          throw new AuthProblem(
            "QR sign-in is unavailable. Use your password or try again.",
          );
        }

        liveChallenge = next;
        setChallenge(next);
        setPending(false);

        tick();

        if (!done) {
          clockTimer = window.setInterval(tick, 250);
          void poll();
        }
      } catch (failure) {
        if (!isCurrent()) return;

        setPending(false);
        setError(publicAuthError(failure));
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible") tick();
    };

    document.addEventListener("visibilitychange", onVisibility);
    void start();

    return () => {
      done = true;
      current.abort();
      window.clearTimeout(pollTimer);
      window.clearInterval(clockTimer);
      document.removeEventListener("visibilitychange", onVisibility);

      if (controller.current === current) {
        controller.current = null;
      }
    };
  }, [active, generation]);

  return (
    <QrView
      challenge={challenge}
      status={status}
      remaining={remaining}
      pending={pending}
      error={error}
      onRefresh={() => {
        controller.current?.abort();
        setGeneration((value) => value + 1);
      }}
      onUsePassword={onUsePassword}
    />
  );
}

function QrView({
  challenge,
  status,
  remaining,
  pending,
  error,
  demo = false,
  onRefresh,
  onUsePassword,
}: QrViewProps) {
  const image = safeImage(challenge?.imageSrc);
  const modules = validModules(challenge?.modules) ? challenge.modules : null;

  const hasCode = demo || Boolean(image || modules);
  const unavailable =
    Boolean(error) ||
    status === "expired" ||
    (hasCode && remaining === 0 && status !== "confirmed");

  const statusText = error
    ? error
    : pending
      ? "Preparing your sign-in code…"
      : unavailable
        ? "Code unavailable or expired. Get a fresh one."
        : status === "confirmed"
          ? demo
            ? "Preview confirmed. No session was created."
            : "Approved. Confirming your server session…"
          : status === "scanned"
            ? "Scanned. Review this browser and approve on your phone."
            : hasCode
              ? "Waiting for a scan…"
              : "QR sign-in is not available yet.";

  const steps = [
    "Open SHIORI on a phone already signed in.",
    "Scan this browser’s sign-in code.",
    "Review the request and approve on your phone.",
  ];

  return (
    <section
      className="auth-qr"
      aria-label={demo ? "QR visual preview" : "QR sign-in"}
      data-state={status}
      data-unavailable={unavailable}
    >
      {demo && (
        <p className="auth-demo-label" role="status">
          Development preview · no authentication
        </p>
      )}

      <div className="auth-qr-layout">
        <div className="auth-code-column">
          <div className="auth-code-frame">
            <div className="auth-code-tile">
              <div
                className="auth-code-art"
                aria-hidden={unavailable || status === "confirmed" || undefined}
              >
                {demo ? (
                  <div className="auth-demo-pattern" aria-hidden="true">
                    DEMO
                  </div>
                ) : modules ? (
                  <svg
                    role="img"
                    aria-label="Scan this code to request SHIORI sign-in"
                    viewBox={`0 0 ${modules.length + 8} ${modules.length + 8}`}
                    shapeRendering="crispEdges"
                  >
                    <rect
                      width={modules.length + 8}
                      height={modules.length + 8}
                      fill="#fff"
                    />

                    {modules.flatMap((row, y) =>
                      row.map((filled, x) =>
                        filled ? (
                          <rect
                            key={`${x}-${y}`}
                            x={x + 4}
                            y={y + 4}
                            width="1"
                            height="1"
                            fill="#000"
                          />
                        ) : null,
                      ),
                    )}
                  </svg>
                ) : image ? (
                  <img
                    src={image}
                    alt="Scan this code to request SHIORI sign-in"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="auth-code-placeholder">
                    {pending ? "Preparing…" : "Code unavailable"}
                  </span>
                )}
              </div>

              {hasCode && status === "waiting" && !unavailable && (
                <span className="auth-scan-line" aria-hidden="true" />
              )}

              {status === "scanned" && !unavailable && (
                <span className="auth-phone-stamp" aria-hidden="true">
                  ↗
                </span>
              )}

              {status === "confirmed" && !error && (
                <span className="auth-confirmed-stamp" aria-hidden="true">
                  ✓
                </span>
              )}

              {unavailable && (
                <button
                  type="button"
                  className="auth-code-refresh"
                  onClick={onRefresh}
                  disabled={pending}
                >
                  ↻ Refresh code
                </button>
              )}
            </div>

            <span className="auth-countdown" aria-hidden="true">
              {status === "confirmed"
                ? demo
                  ? "Preview only"
                  : "Approval received"
                : unavailable
                  ? "Code unavailable"
                  : hasCode
                    ? `Expires in ${remaining}s`
                    : "Waiting for a code"}
            </span>
          </div>

          <p
            className="auth-qr-status"
            role={error ? "alert" : "status"}
            aria-live={error ? "assertive" : "polite"}
            aria-atomic="true"
          >
            {statusText}
          </p>
        </div>

        <div className="auth-qr-guidance">
          <p className="auth-eyebrow">Phone → desktop</p>
          <h3>
            Point. Confirm.
            <br />
            Continue together.
          </h3>

          <ol>
            {steps.map((step, index) => (
              <li key={step}>
                <span aria-hidden="true">
                  {status === "confirmed" || (status === "scanned" && index < 2)
                    ? "✓"
                    : `0${index + 1}`}
                </span>
                {step}
              </li>
            ))}
          </ol>

          <p className="auth-help">
            Scanning alone does not sign you in. Approval and session
            confirmation are required.
          </p>
        </div>
      </div>

      <footer className="auth-qr-footer">
        <button
          type="button"
          className="auth-text-button"
          onClick={onRefresh}
          disabled={pending}
        >
          {pending ? "Preparing…" : "↻ Get a fresh code"}
        </button>

        <button
          type="button"
          className="auth-text-button"
          onClick={onUsePassword}
        >
          Use password instead →
        </button>
      </footer>
    </section>
  );
}

/**
 * Separate visual preview. It never calls any authentication service.
 * AuthDialog exposes it only when import.meta.env.DEV is true.
 */
export function QrSignInPreview({ active, onUsePassword }: QrProps) {
  const [status, setStatus] = useState<QrStatus>("waiting");
  const [feedback, setFeedback] = useState<"pending" | "error" | null>(null);
  const [deadline, setDeadline] = useState(() => Date.now() + 60_000);
  const [remaining, setRemaining] = useState(60);

  useEffect(() => {
    if (!active || status === "confirmed" || status === "expired") {
      return;
    }

    const tick = () => {
      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

      setRemaining(next);
      if (next === 0) setStatus("expired");
    };

    tick();
    const timer = window.setInterval(tick, 250);

    return () => window.clearInterval(timer);
  }, [active, deadline, status]);

  function refresh() {
    setFeedback(null);
    setDeadline(Date.now() + 60_000);
    setRemaining(60);
    setStatus("waiting");
  }

  return (
    <>
      <QrView
        challenge={null}
        status={status}
        remaining={remaining}
        pending={feedback === "pending"}
        error={feedback === "error" ? "Preview error: code unavailable. Refresh to retry. No authentication request was sent." : null}
        demo
        onRefresh={refresh}
        onUsePassword={onUsePassword}
      />

      <div className="auth-demo-controls" aria-label="Preview QR states">
        <button type="button" className="auth-text-button" aria-pressed={feedback === "pending"} onClick={() => setFeedback((value) => value === "pending" ? null : "pending")}>Pending</button>
        <button type="button" className="auth-text-button" aria-pressed={feedback === "error"} onClick={() => setFeedback((value) => value === "error" ? null : "error")}>Error</button>
        {(["waiting", "scanned", "confirmed", "expired"] as const).map(
          (next) => (
            <button
              key={next}
              type="button"
              className="auth-text-button"
              aria-pressed={status === next}
              onClick={() => {
                setFeedback(null);
                if (next === "waiting") refresh();
                else setStatus(next);
              }}
            >
              {next}
            </button>
          ),
        )}
      </div>
    </>
  );
}
