import type { CountryCode } from "libphonenumber-js";
import type { PasskeyAdapter } from "./passkey";
import type { PasskeyManagementAdapter } from "./passkeyManagement";

export type AuthFormMode = "signin" | "signup" | "forgot" | "reset" | "admin";
export type MemberAuthFormMode = Exclude<AuthFormMode, "admin">;

export type AuthView = AuthFormMode | "passkey";

export type AuthIdentifier =
  | { kind: "email"; value: string }
  | { kind: "phone"; value: string };

export interface AuthDraft {
  fullName: string;
  email: string;
  identifier: string;
  phone: string;
  country: CountryCode;
}

export interface PasswordPolicy {
  minLength: number;
  maxLength: number;
}

export interface RegistrationTerms {
  version: string;
  developmentOnly: boolean;
  notice: string;
}

export type ServerSession =
  | {
      kind: "member";
      userId: string;
      onboardingComplete: boolean;
    }
  | {
      kind: "admin";
      userId: string;
    };

export type AdminSignInResult =
  | { next: "session" }
  | { next: "mfa"; challengeId: string };

export interface AuthAdapter {
  /**
   * Must query the backend's current session.
   * Never synthesize this from localStorage or submitted credentials.
   */
  getServerSession(signal: AbortSignal): Promise<ServerSession | null>;

  memberSignIn(
    input: {
      identifier: AuthIdentifier;
      password: string;
    },
    signal: AbortSignal,
  ): Promise<void>;

  register(
    input: {
      fullName: string;
      email: string;
      password: string;
      acceptedTerms: true;
      termsVersion: string;
    },
    signal: AbortSignal,
  ): Promise<void>;

  /** Returns the exact terms version shown before registration. */
  getRegistrationTerms?(signal: AbortSignal): Promise<RegistrationTerms>;

  requestPasswordReset(
    input: { email: string },
    signal: AbortSignal,
  ): Promise<void>;

  /**
   * Pure extraction of the approved backend's reset-link context.
   * Query parameter names are deliberately not assumed here.
   */
  readResetContext(url: URL): string | null;

  resetPassword(
    input: {
      context: string;
      newPassword: string;
    },
    signal: AbortSignal,
  ): Promise<void>;

  /**
   * Backend-controlled Google OAuth.
   * The adapter owns initiation and returns to /login after completion.
   */
  beginGoogle(signal: AbortSignal): Promise<void>;

  adminSignIn(
    input: { email: string; password: string },
    signal: AbortSignal,
  ): Promise<AdminSignInResult>;

  /**
   * Optional front door for your approved MFA experience.
   * It must complete real backend/provider verification.
   */
  continueAdminMfa?(challengeId: string, signal: AbortSignal): Promise<void>;

  /**
   * Optional WebAuthn passkey authentication boundary.
   * When omitted, passkey sign-in remains honestly unavailable.
   */
  passkey?: PasskeyAdapter;

  /**
   * Optional authenticated member passkey enrollment and management boundary.
   * When omitted, passkey enrollment and credential management remain unavailable.
   */
  passkeyManagement?: PasskeyManagementAdapter;

  /** Existing, approved authenticated destinations supplied at integration. */
  destinations: {
    memberOnboarding: string;
    memberDashboard: string;
    adminDashboard: string;
  };

  termsUrl: string;
  passwordPolicy?: PasswordPolicy;
}
