import type { AuthAdapter, ServerSession } from "./auth.types";

let configuredAdapter: AuthAdapter | null = null;

export class AuthProblem extends Error {
  constructor(publicMessage: string) {
    super(publicMessage);
    this.name = "AuthProblem";
  }
}

/**
 * Call once before rendering App, after implementing the approved
 * Spring Boot adapter. No default adapter fabricates success.
 */
export function configureAuthAdapter(adapter: AuthAdapter | null): void {
  if (!adapter) {
    configuredAdapter = null;
    return;
  }

  const terms = new URL(adapter.termsUrl, window.location.origin);

  if (terms.origin !== window.location.origin && terms.protocol !== "https:") {
    throw new Error("Terms must use a same-origin or HTTPS URL.");
  }

  if (
    adapter.passwordPolicy &&
    (!Number.isInteger(adapter.passwordPolicy.minLength) ||
      !Number.isInteger(adapter.passwordPolicy.maxLength) ||
      adapter.passwordPolicy.minLength < 1 ||
      adapter.passwordPolicy.maxLength < adapter.passwordPolicy.minLength)
  ) {
    throw new Error("Invalid authentication password policy.");
  }

  configuredAdapter = adapter;
}

export function getAuthAdapter(): AuthAdapter | null {
  return configuredAdapter;
}

export function requireAuthAdapter(): AuthAdapter {
  if (!configuredAdapter) {
    throw new AuthProblem(
      "Authentication is temporarily unavailable. Please try again later.",
    );
  }

  return configuredAdapter;
}

export function publicAuthError(error: unknown): string {
  return error instanceof AuthProblem
    ? error.message
    : "We could not complete that request. Please try again.";
}

export function getResetContext(): string | null {
  try {
    return (
      configuredAdapter?.readResetContext(new URL(window.location.href)) ?? null
    );
  } catch {
    return null;
  }
}

const AUTH_PATHS = new Set([
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/admin/login",
]);

function navigateConfirmedSession(
  adapter: AuthAdapter,
  session: ServerSession,
  signal: AbortSignal,
  navigate?: (url: string) => void,
): void {
  if (signal.aborted) return;

  if (typeof session.userId !== "string" || !session.userId.trim()) {
    throw new AuthProblem(
      "Your session could not be confirmed. Please sign in again.",
    );
  }

  let destination: string;

  if (session.kind === "member") {
    if (typeof session.onboardingComplete !== "boolean") {
      throw new AuthProblem("Your account status could not be confirmed.");
    }

    destination = session.onboardingComplete ? "/app/home" : "/onboarding";
  } else {
    destination = adapter.destinations.adminDashboard;
  }

  if (
    !destination.startsWith("/") ||
    destination.startsWith("//") ||
    destination.includes("\\")
  ) {
    throw new AuthProblem(
      "Your destination is unavailable. Please try again later.",
    );
  }

  const url = new URL(destination, window.location.origin);

  if (url.origin !== window.location.origin || AUTH_PATHS.has(url.pathname)) {
    throw new AuthProblem(
      "Your destination is unavailable. Please try again later.",
    );
  }

  if (!signal.aborted) {
    if (navigate) {
      navigate(url.href);
    } else {
      window.location.replace(url.href);
    }
  }
}

/**
 * Verifies an authoritative server session for the expected realm before
 * navigating. Rejects absent, malformed, or cross-realm sessions.
 */
export async function completeConfirmedAuthentication(
  adapter: AuthAdapter,
  expectedKind: ServerSession["kind"],
  signal: AbortSignal,
  navigate?: (url: string) => void,
): Promise<ServerSession | null> {
  if (signal.aborted) return null;

  const session = await adapter.getServerSession(signal);

  if (signal.aborted) return null;

  if (!session) {
    throw new AuthProblem("Sign-in could not be confirmed. Please try again.");
  }

  if (expectedKind === "member" && session.kind === "admin") {
    throw new AuthProblem(
      "Administrator accounts cannot sign in through the member flow. Use SENTINEL.",
    );
  }

  if (session.kind !== expectedKind) {
    throw new AuthProblem("Sign-in could not be confirmed. Please try again.");
  }

  navigateConfirmedSession(adapter, session, signal, navigate);
  return session;
}

/** A fresh server session is required after every authentication flow. */
export async function finishAuthentication(
  expectedKind: ServerSession["kind"],
  signal: AbortSignal,
): Promise<void> {
  await completeConfirmedAuthentication(
    requireAuthAdapter(),
    expectedKind,
    signal,
  );
}

/** Also handles the return from a backend-controlled OAuth flow. */
export async function resumeMemberSession(
  signal: AbortSignal,
): Promise<boolean> {
  const adapter = getAuthAdapter();
  if (!adapter) return false;

  const session = await adapter.getServerSession(signal);

  if (signal.aborted || session?.kind !== "member") return false;

  navigateConfirmedSession(adapter, session, signal);
  return true;
}
