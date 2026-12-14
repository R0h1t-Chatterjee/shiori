import type { AuthAdapter, RegistrationTerms, ServerSession } from "./auth.types";
import type { AppAccountAdapter } from "../app/app.services";
import { AuthProblem } from "./auth.service";

type Csrf = { headerName?: string; token?: string };
type ApiError = { message?: string; code?: string };

export function readRawCsrfCookie(cookieString: string): string | null {
  const entry = cookieString.split(";").map((part) => part.trim()).find((part) => part.startsWith("XSRF-TOKEN="));
  if (!entry) return null;
  try {
    const value = decodeURIComponent(entry.slice("XSRF-TOKEN=".length));
    return value.length ? value : null;
  } catch {
    return null;
  }
}

async function csrf(fetcher: typeof fetch, signal: AbortSignal): Promise<{ header: string; token: string }> {
  const response = await fetcher("/api/auth/csrf", { credentials: "include", signal, headers: { Accept: "application/json" } });
  if (!response.ok) throw new AuthProblem("Authentication is temporarily unavailable.");
  const body = await response.json() as Csrf;
  const token = typeof document === "undefined" ? null : readRawCsrfCookie(document.cookie);
  if (body.headerName !== "X-XSRF-TOKEN" || !token) throw new AuthProblem("Authentication security could not be initialized.");
  return { header: body.headerName, token };
}

async function post(fetcher: typeof fetch, path: string, body: unknown, signal: AbortSignal): Promise<Response> {
  const token = await csrf(fetcher, signal);
  return fetcher(path, { method: "POST", credentials: "include", signal, headers: { Accept: "application/json", "Content-Type": "application/json", [token.header]: token.token }, body: JSON.stringify(body) });
}

async function assertOk(response: Response, unauthorizedMessage = "Email or password was not accepted."): Promise<void> {
  if (response.ok) return;
  const body = await response.json().catch(() => ({})) as ApiError;
  if (response.status === 401) throw new AuthProblem(unauthorizedMessage);
  if (response.status === 403) throw new AuthProblem(body.message ?? "This request was not permitted. Refresh the page and try again.");
  if (response.status === 409) throw new AuthProblem("An account already exists for these details.");
  if (response.status === 400) throw new AuthProblem(body.message ?? "Please check the information and try again.");
  throw new AuthProblem("Authentication is temporarily unavailable. Please try again later.");
}

export function createSpringAuthAdapter(fetcher: typeof fetch = fetch): AuthAdapter & AppAccountAdapter {
  const request = async (input: RequestInfo | URL, init?: RequestInit) => fetcher(input, init);
  return {
    destinations: { memberOnboarding: "/onboarding", memberDashboard: "/app/home", adminDashboard: "/admin/control-room" },
    termsUrl: "/terms",
    async getServerSession(signal): Promise<ServerSession | null> {
      const response = await request("/api/auth/me", { credentials: "include", cache: "no-store", signal, headers: { Accept: "application/json" } });
      if (response.status === 401 || response.status === 403) return null;
      if (!response.ok) throw new AuthProblem("Your session could not be checked.");
      const data = await response.json() as { kind?: string; userId?: string; role?: string; onboardingComplete?: boolean };
      if (data.kind !== "member" || data.role !== "USER" || typeof data.userId !== "string" || !data.userId.trim() || typeof data.onboardingComplete !== "boolean") return null;
      return { kind: "member", userId: data.userId, onboardingComplete: data.onboardingComplete };
    },
    async memberSignIn({ identifier, password }, signal) {
      if (identifier.kind !== "email") throw new AuthProblem("Sign in with email is currently supported.");
      const response = await post(request, "/api/auth/login", { email: identifier.value.trim(), password }, signal);
      await assertOk(response);
    },
    async getRegistrationTerms(signal): Promise<RegistrationTerms> {
      const response = await request("/api/auth/terms", { credentials: "include", cache: "no-store", signal, headers: { Accept: "application/json" } });
      if (response.status === 503) throw new AuthProblem("Account creation is unavailable because published terms are not configured.");
      if (!response.ok) throw new AuthProblem("The current terms could not be loaded.");
      const data = await response.json() as Partial<RegistrationTerms>;
      if (typeof data.version !== "string" || !data.version || typeof data.developmentOnly !== "boolean" || typeof data.notice !== "string") {
        throw new AuthProblem("The current terms could not be verified.");
      }
      return { version: data.version, developmentOnly: data.developmentOnly, notice: data.notice };
    },
    async register({ fullName, email, password, acceptedTerms, termsVersion }, signal) {
      const response = await post(request, "/api/auth/register", { fullName, email, password, acceptedTerms, termsVersion }, signal);
      await assertOk(response);
    },
    async requestPasswordReset() { throw new AuthProblem("Password recovery is not connected yet."); },
    readResetContext() { return null; },
    async resetPassword() { throw new AuthProblem("Password recovery is not connected yet."); },
    async beginGoogle() { throw new AuthProblem("Google sign in is not connected yet."); },
    async adminSignIn() { throw new AuthProblem("Use the separate SENTINEL administrator sign in."); },
    async profile(userId, signal) {
      const session = await this.getServerSession(signal);
      if (!session || session.kind !== "member" || session.userId !== userId) throw new AuthProblem("Your member session could not be confirmed.");
      return { userId };
    },
    async logout(userId, signal) {
      const session = await this.getServerSession(signal);
      if (!session || session.kind !== "member" || session.userId !== userId) throw new AuthProblem("Your member session could not be confirmed.");
      const response = await post(request, "/api/auth/logout", {}, signal);
      if (response.status !== 204) await assertOk(response, "Your session could not be ended. Please try again.");
    },
  };
}
