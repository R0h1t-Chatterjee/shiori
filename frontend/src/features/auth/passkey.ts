import {
  AuthProblem,
  completeConfirmedAuthentication,
  getAuthAdapter,
} from "./auth.service";
import type { AuthAdapter } from "./auth.types";

export type PasskeyAuthState =
  | "idle"
  | "unsupported"
  | "unavailable"
  | "requesting-options"
  | "awaiting-native"
  | "verifying-assertion"
  | "checking-session"
  | "authenticated"
  | "cancelled"
  | "failed";

export type PasskeyErrorCode =
  | "INSECURE_CONTEXT"
  | "UNSUPPORTED"
  | "UNAVAILABLE"
  | "MALFORMED_OPTIONS"
  | "EMPTY_CREDENTIAL"
  | "MALFORMED_CREDENTIAL"
  | "NOT_ALLOWED"
  | "ABORTED"
  | "SECURITY_ERROR"
  | "INVALID_STATE"
  | "NOT_SUPPORTED"
  | "CHALLENGE_EXPIRED"
  | "VERIFICATION_FAILED"
  | "NETWORK_ERROR"
  | "SESSION_UNCONFIRMED"
  | "ADMIN_SESSION_REJECTED"
  | "REAUTH_REQUIRED"
  | "ACCOUNT_CHANGED"
  | "LAST_CREDENTIAL_PROTECTED"
  | "INVALID_LABEL";

export class PasskeyProblem extends AuthProblem {
  constructor(
    public readonly code: PasskeyErrorCode,
    publicMessage: string,
  ) {
    super(publicMessage);
    this.name = "PasskeyProblem";
  }
}

export interface WebAuthnCredentialDescriptorJSON {
  id: string;
  type: "public-key";
  transports?: string[];
}

export interface WebAuthnRequestOptionsJSON {
  challenge: string;
  timeout?: number;
  rpId?: string;
  allowCredentials?: WebAuthnCredentialDescriptorJSON[];
  userVerification?: UserVerificationRequirement;
  hints?: string[];
  extensions?: Record<string, unknown>;
}

export interface PasskeyOptionsChallenge {
  /** Optional server-issued ceremony handle used for correlation/cancellation. */
  challengeId?: string;
  publicKey: WebAuthnRequestOptionsJSON;
}

export interface WebAuthnAuthenticationResponseJSON {
  id: string;
  rawId: string;
  type: "public-key";
  authenticatorAttachment: string | null;
  response: {
    clientDataJSON: string;
    authenticatorData: string;
    signature: string;
    userHandle?: string;
  };
  clientExtensionResults: AuthenticationExtensionsClientOutputs;
}

/** Injectable passkey boundary owned by the future backend adapter. */
export interface PasskeyAdapter {
  /** Optional server capability probe before triggering a ceremony. */
  isAvailable?(signal: AbortSignal): Promise<boolean>;
  /** Request server-generated assertion options (discoverable by default). */
  requestOptions(
    signal: AbortSignal,
  ): Promise<WebAuthnRequestOptionsJSON | PasskeyOptionsChallenge>;
  /** Verify the serialized WebAuthn assertion JSON with the backend. */
  verify(
    assertion: WebAuthnAuthenticationResponseJSON,
    signal: AbortSignal,
    challengeId?: string,
  ): Promise<void>;
  /** Optional best-effort server challenge invalidation on client abort. */
  cancel?(challengeId: string, signal: AbortSignal): Promise<void>;
}

export interface PasskeyCapabilityReport {
  environmentKnown: boolean;
  secureContext: boolean;
  publicKeyCredential: boolean;
  credentialsGet: boolean;
  credentialsCreate: boolean;
  parseRequestOptionsFromJSON: boolean;
  parseCreationOptionsFromJSON: boolean;
  credentialToJSON: boolean;
  conditionalMediationMethod: boolean;
  adapterConfigured: boolean;
  supported: boolean;
  reason: "available" | "insecure-context" | "unsupported-browser" | "unknown";
}

export interface PasskeySnapshot {
  state: PasskeyAuthState;
  message: string;
  errorCode: PasskeyErrorCode | null;
  capability: PasskeyCapabilityReport;
  conditionalMediationAvailable: boolean;
  busy: boolean;
  canStart: boolean;
}

export interface PasskeyStartOptions {
  mediation?: CredentialMediationRequirement;
}

export interface PasskeyController {
  getSnapshot(): PasskeySnapshot;
  subscribe(listener: (snapshot: PasskeySnapshot) => void): () => void;
  refreshAvailability(): PasskeySnapshot;
  probeCapabilities(): Promise<void>;
  start(options?: PasskeyStartOptions): Promise<boolean>;
  cancel(): void;
  dispose(): void;
}

export interface PasskeyControllerDeps {
  getAuthAdapter?: () => AuthAdapter | null;
  getPasskeyAdapter?: () => PasskeyAdapter | null;
  preview?: boolean;
  onNavigate?: (url: string) => void;
}

export const BASE64URL_RE = /^[A-Za-z0-9_-]*$/;
export const RP_ID_RE = /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;
export const USER_VERIFICATION_VALUES = new Set<UserVerificationRequirement>([
  "required",
  "preferred",
  "discouraged",
]);
export const MIN_CHALLENGE_BYTES = 16;

export type PublicKeyCredentialStatic = typeof PublicKeyCredential & {
  parseRequestOptionsFromJSON?: (
    options: PublicKeyCredentialRequestOptionsJSON,
  ) => PublicKeyCredentialRequestOptions;
  parseCreationOptionsFromJSON?: (
    options: PublicKeyCredentialCreationOptionsJSON,
  ) => PublicKeyCredentialCreationOptions;
  isConditionalMediationAvailable?: () => Promise<boolean>;
};

export function getWindowRef(): (Window & typeof globalThis) | null {
  return typeof window !== "undefined" ? window : null;
}

export function getPublicKeyCredentialConstructor(): PublicKeyCredentialStatic | null {
  const win = getWindowRef();
  const candidate =
    win && "PublicKeyCredential" in win
      ? win.PublicKeyCredential
      : typeof PublicKeyCredential !== "undefined"
        ? PublicKeyCredential
        : null;
  return typeof candidate === "function"
    ? (candidate as PublicKeyCredentialStatic)
    : null;
}

export function getNavigatorRef(): Navigator | null {
  if (typeof navigator !== "undefined") return navigator;
  const win = getWindowRef();
  return win && "navigator" in win ? win.navigator : null;
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function isBinarySource(value: unknown): value is BufferSource {
  return value instanceof ArrayBuffer || ArrayBuffer.isView(value);
}

export function binaryByteLength(value: BufferSource): number {
  return value.byteLength;
}

export function decodeBase64url(value: string): ArrayBuffer {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length % 4 === 1 ||
    !BASE64URL_RE.test(value)
  ) {
    throw new PasskeyProblem(
      "MALFORMED_OPTIONS",
      "The passkey sign-in request from the server was invalid. Try again or use your password.",
    );
  }

  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "===".slice((value.length + 3) % 4);
  let binary: string;
  try {
    binary = atob(normalized + padding);
  } catch {
    throw new PasskeyProblem(
      "MALFORMED_OPTIONS",
      "The passkey sign-in request from the server was invalid. Try again or use your password.",
    );
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function encodeBase64url(source: BufferSource): string {
  const view =
    source instanceof ArrayBuffer
      ? new Uint8Array(source)
      : new Uint8Array(source.buffer, source.byteOffset, source.byteLength);

  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < view.length; i += chunkSize) {
    const end = Math.min(i + chunkSize, view.length);
    let part = "";
    for (let j = i; j < end; j++) {
      part += String.fromCharCode(view[j]!);
    }
    binary += part;
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function inspectPasskeyEnvironment(
  adapter: { isAvailable?: unknown } | null = getAuthAdapter()?.passkey ?? null,
): PasskeyCapabilityReport {
  const win = getWindowRef();
  const nav = getNavigatorRef();
  const pkc = getPublicKeyCredentialConstructor();
  const adapterConfigured = Boolean(adapter);

  if (!win) {
    return {
      environmentKnown: false,
      secureContext: false,
      publicKeyCredential: false,
      credentialsGet: false,
      credentialsCreate: false,
      parseRequestOptionsFromJSON: false,
      parseCreationOptionsFromJSON: false,
      credentialToJSON: false,
      conditionalMediationMethod: false,
      adapterConfigured,
      supported: false,
      reason: "unknown",
    };
  }

  const secureContext = Boolean(win.isSecureContext);
  const publicKeyCredential = pkc !== null;
  const credentialsGet = typeof nav?.credentials?.get === "function";
  const credentialsCreate = typeof nav?.credentials?.create === "function";
  const parseHelper =
    publicKeyCredential && typeof pkc.parseRequestOptionsFromJSON === "function";
  const parseCreationHelper =
    publicKeyCredential && typeof pkc.parseCreationOptionsFromJSON === "function";
  const toJsonHelper =
    publicKeyCredential && typeof pkc.prototype?.toJSON === "function";
  const conditionalMediationMethod =
    publicKeyCredential &&
    typeof pkc.isConditionalMediationAvailable === "function";

  if (!secureContext) {
    return {
      environmentKnown: true,
      secureContext: false,
      publicKeyCredential,
      credentialsGet,
      credentialsCreate,
      parseRequestOptionsFromJSON: parseHelper,
      parseCreationOptionsFromJSON: parseCreationHelper,
      credentialToJSON: toJsonHelper,
      conditionalMediationMethod,
      adapterConfigured,
      supported: false,
      reason: "insecure-context",
    };
  }

  if (!publicKeyCredential || !credentialsGet) {
    return {
      environmentKnown: true,
      secureContext: true,
      publicKeyCredential,
      credentialsGet,
      credentialsCreate,
      parseRequestOptionsFromJSON: parseHelper,
      parseCreationOptionsFromJSON: parseCreationHelper,
      credentialToJSON: toJsonHelper,
      conditionalMediationMethod,
      adapterConfigured,
      supported: false,
      reason: "unsupported-browser",
    };
  }

  return {
    environmentKnown: true,
    secureContext: true,
    publicKeyCredential: true,
    credentialsGet: true,
    credentialsCreate,
    parseRequestOptionsFromJSON: parseHelper,
    parseCreationOptionsFromJSON: parseCreationHelper,
    credentialToJSON: toJsonHelper,
    conditionalMediationMethod,
    adapterConfigured,
    supported: true,
    reason: "available",
  };
}

export function passkeyCapability(): "unsupported" | "insecure" | "available" {
  const report = inspectPasskeyEnvironment(null);
  if (!report.environmentKnown || report.reason === "insecure-context") {
    return "insecure";
  }
  return report.supported ? "available" : "unsupported";
}

export async function isConditionalMediationSupported(): Promise<boolean> {
  const win = getWindowRef();
  const pkc = getPublicKeyCredentialConstructor();
  if (
    !win?.isSecureContext ||
    !pkc ||
    typeof pkc.isConditionalMediationAvailable !== "function"
  ) {
    return false;
  }
  try {
    return (await pkc.isConditionalMediationAvailable()) === true;
  } catch {
    return false;
  }
}

export function malformedOptionsError(
  message = "The passkey sign-in request from the server was invalid. Try again or use your password.",
): PasskeyProblem {
  return new PasskeyProblem("MALFORMED_OPTIONS", message);
}

export function validateCredentialDescriptors(
  rawList: unknown,
): WebAuthnCredentialDescriptorJSON[] {
  if (!Array.isArray(rawList)) {
    throw malformedOptionsError();
  }
  const descriptors: WebAuthnCredentialDescriptorJSON[] = [];
  for (const entry of rawList) {
    if (!isPlainRecord(entry) || entry.type !== "public-key") {
      throw malformedOptionsError();
    }
    if (typeof entry.id !== "string") {
      throw malformedOptionsError();
    }
    const decodedId = decodeBase64url(entry.id);
    if (decodedId.byteLength === 0) {
      throw malformedOptionsError();
    }
    const descriptor: WebAuthnCredentialDescriptorJSON = {
      type: "public-key",
      id: entry.id,
    };
    if (entry.transports !== undefined) {
      if (
        !Array.isArray(entry.transports) ||
        !entry.transports.every(
          (transport) => typeof transport === "string" && transport.length > 0,
        )
      ) {
        throw malformedOptionsError();
      }
      descriptor.transports = [...entry.transports];
    }
    descriptors.push(descriptor);
  }
  return descriptors;
}

function validateAndSanitizeRequestOptions(
  raw: unknown,
): WebAuthnRequestOptionsJSON {
  if (!isPlainRecord(raw)) {
    throw malformedOptionsError();
  }

  if (typeof raw.challenge !== "string") {
    throw malformedOptionsError();
  }
  const challengeBytes = decodeBase64url(raw.challenge);
  if (challengeBytes.byteLength < MIN_CHALLENGE_BYTES) {
    throw malformedOptionsError();
  }

  const sanitized: WebAuthnRequestOptionsJSON = {
    challenge: raw.challenge,
  };

  if (raw.rpId !== undefined) {
    if (typeof raw.rpId !== "string") throw malformedOptionsError();
    const trimmed = raw.rpId.trim();
    if (!trimmed || !RP_ID_RE.test(trimmed)) {
      throw malformedOptionsError();
    }
    sanitized.rpId = trimmed;
  }

  if (raw.timeout !== undefined) {
    if (
      typeof raw.timeout !== "number" ||
      !Number.isFinite(raw.timeout) ||
      raw.timeout <= 0
    ) {
      throw malformedOptionsError();
    }
    sanitized.timeout = raw.timeout;
  }

  if (raw.userVerification !== undefined) {
    if (
      typeof raw.userVerification !== "string" ||
      !USER_VERIFICATION_VALUES.has(
        raw.userVerification as UserVerificationRequirement,
      )
    ) {
      throw malformedOptionsError();
    }
    sanitized.userVerification =
      raw.userVerification as UserVerificationRequirement;
  }

  if (raw.allowCredentials !== undefined) {
    sanitized.allowCredentials = validateCredentialDescriptors(
      raw.allowCredentials,
    );
  }

  if (raw.hints !== undefined) {
    if (
      !Array.isArray(raw.hints) ||
      !raw.hints.every((hint) => typeof hint === "string" && hint.length > 0)
    ) {
      throw malformedOptionsError();
    }
    sanitized.hints = [...raw.hints];
  }

  if (raw.extensions !== undefined) {
    if (!isPlainRecord(raw.extensions)) {
      throw malformedOptionsError();
    }
    sanitized.extensions = { ...raw.extensions };
  }

  return sanitized;
}

export function normalizeRequestOptionsEnvelope(
  raw: unknown,
): PasskeyOptionsChallenge {
  if (!isPlainRecord(raw)) {
    throw malformedOptionsError();
  }

  if ("publicKey" in raw) {
    let challengeId: string | undefined;
    if (raw.challengeId !== undefined) {
      if (typeof raw.challengeId !== "string" || !raw.challengeId.trim()) {
        throw malformedOptionsError();
      }
      challengeId = raw.challengeId.trim();
    }
    const publicKey = validateAndSanitizeRequestOptions(raw.publicKey);
    return challengeId !== undefined ? { challengeId, publicKey } : { publicKey };
  }

  return { publicKey: validateAndSanitizeRequestOptions(raw) };
}

export function parseRequestOptionsFromJSON(
  raw: unknown,
): PublicKeyCredentialRequestOptions {
  const sanitized = validateAndSanitizeRequestOptions(raw);
  const pkc = getPublicKeyCredentialConstructor();

  if (pkc && typeof pkc.parseRequestOptionsFromJSON === "function") {
    let parsed: PublicKeyCredentialRequestOptions;
    try {
      parsed = pkc.parseRequestOptionsFromJSON(
        sanitized as PublicKeyCredentialRequestOptionsJSON,
      );
    } catch {
      throw malformedOptionsError();
    }
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !isBinarySource(parsed.challenge) ||
      binaryByteLength(parsed.challenge) < MIN_CHALLENGE_BYTES
    ) {
      throw malformedOptionsError();
    }
    return parsed;
  }

  const options: PublicKeyCredentialRequestOptions = {
    challenge: decodeBase64url(sanitized.challenge),
  };

  if (sanitized.rpId !== undefined) {
    options.rpId = sanitized.rpId;
  }
  if (sanitized.timeout !== undefined) {
    options.timeout = sanitized.timeout;
  }
  if (sanitized.userVerification !== undefined) {
    options.userVerification = sanitized.userVerification;
  }
  if (sanitized.allowCredentials !== undefined) {
    options.allowCredentials = sanitized.allowCredentials.map((item) => ({
      type: "public-key",
      id: decodeBase64url(item.id),
      ...(item.transports !== undefined
        ? { transports: item.transports as AuthenticatorTransport[] }
        : {}),
    }));
  }
  if (sanitized.extensions !== undefined) {
    options.extensions =
      sanitized.extensions as AuthenticationExtensionsClientInputs;
  }
  if (sanitized.hints !== undefined) {
    (options as PublicKeyCredentialRequestOptions & { hints?: string[] }).hints =
      [...sanitized.hints];
  }

  return options;
}

export function malformedCredentialError(
  message = "The passkey response could not be processed. Try again or use your password.",
): PasskeyProblem {
  return new PasskeyProblem("MALFORMED_CREDENTIAL", message);
}

export function isValidCredentialJSONString(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length % 4 === 1) {
    return false;
  }
  return BASE64URL_RE.test(value);
}

interface AssertionResponseShape {
  authenticatorData: BufferSource;
  clientDataJSON: BufferSource;
  signature: BufferSource;
  userHandle?: BufferSource | null;
}

export function serializeAuthenticationCredential(
  credential: unknown,
): WebAuthnAuthenticationResponseJSON {
  if (credential === null || credential === undefined) {
    throw new PasskeyProblem(
      "EMPTY_CREDENTIAL",
      "No passkey was returned. Try again or use your password.",
    );
  }

  if (typeof credential !== "object") {
    throw malformedCredentialError();
  }

  const pkc = getPublicKeyCredentialConstructor();
  if (pkc && !(credential instanceof pkc)) {
    throw new PasskeyProblem(
      "EMPTY_CREDENTIAL",
      "No passkey was returned. Try again or use your password.",
    );
  }

  const candidate = credential as Partial<PublicKeyCredential> & {
    toJSON?: () => unknown;
  };

  if (
    typeof candidate.id !== "string" ||
    candidate.id.length === 0 ||
    candidate.type !== "public-key" ||
    !isBinarySource(candidate.rawId) ||
    binaryByteLength(candidate.rawId) === 0
  ) {
    throw malformedCredentialError();
  }

  const response = candidate.response as
    | (Partial<AssertionResponseShape> & { attestationObject?: unknown })
    | undefined;
  if (!response || typeof response !== "object" || "attestationObject" in response) {
    throw malformedCredentialError();
  }

  if (
    typeof AuthenticatorAssertionResponse === "function" &&
    typeof AuthenticatorResponse === "function" &&
    response instanceof AuthenticatorResponse &&
    !(response instanceof AuthenticatorAssertionResponse)
  ) {
    throw malformedCredentialError();
  }

  if (
    !isBinarySource(response.authenticatorData) ||
    binaryByteLength(response.authenticatorData) === 0 ||
    !isBinarySource(response.clientDataJSON) ||
    binaryByteLength(response.clientDataJSON) === 0 ||
    !isBinarySource(response.signature) ||
    binaryByteLength(response.signature) === 0
  ) {
    throw malformedCredentialError();
  }

  if (
    response.userHandle !== undefined &&
    response.userHandle !== null &&
    !isBinarySource(response.userHandle)
  ) {
    throw malformedCredentialError();
  }

  const fallbackClientExtensions =
    typeof candidate.getClientExtensionResults === "function"
      ? candidate.getClientExtensionResults()
      : {};
  const fallbackAttachment =
    typeof candidate.authenticatorAttachment === "string"
      ? candidate.authenticatorAttachment
      : null;

  if (typeof candidate.toJSON === "function") {
    let rawJson: unknown;
    try {
      rawJson = candidate.toJSON();
    } catch {
      throw malformedCredentialError();
    }

    if (typeof rawJson === "object" && rawJson !== null) {
      const jsonObj = rawJson as Record<string, unknown>;
      const jsonResp =
        typeof jsonObj.response === "object" && jsonObj.response !== null
          ? (jsonObj.response as Record<string, unknown>)
          : null;

      if (
        typeof jsonObj.id === "string" &&
        jsonObj.id.length > 0 &&
        jsonObj.type === "public-key" &&
        isValidCredentialJSONString(jsonObj.rawId) &&
        jsonResp &&
        isValidCredentialJSONString(jsonResp.authenticatorData) &&
        isValidCredentialJSONString(jsonResp.clientDataJSON) &&
        isValidCredentialJSONString(jsonResp.signature)
      ) {
        let userHandle: string | undefined;
        if (jsonResp.userHandle !== undefined && jsonResp.userHandle !== null) {
          if (typeof jsonResp.userHandle !== "string") {
            throw malformedCredentialError();
          }
          if (jsonResp.userHandle.length > 0) {
            if (!isValidCredentialJSONString(jsonResp.userHandle)) {
              throw malformedCredentialError();
            }
            userHandle = jsonResp.userHandle;
          }
        }

        const clientExtensionResults = isPlainRecord(
          jsonObj.clientExtensionResults,
        )
          ? (jsonObj.clientExtensionResults as AuthenticationExtensionsClientOutputs)
          : fallbackClientExtensions;

        const authenticatorAttachment =
          typeof jsonObj.authenticatorAttachment === "string"
            ? jsonObj.authenticatorAttachment
            : fallbackAttachment;

        return {
          id: jsonObj.id,
          rawId: jsonObj.rawId,
          type: "public-key",
          authenticatorAttachment,
          response: {
            authenticatorData: jsonResp.authenticatorData,
            clientDataJSON: jsonResp.clientDataJSON,
            signature: jsonResp.signature,
            ...(userHandle !== undefined ? { userHandle } : {}),
          },
          clientExtensionResults,
        };
      }
    }

    throw malformedCredentialError();
  }

  const userHandle =
    response.userHandle && binaryByteLength(response.userHandle) > 0
      ? encodeBase64url(response.userHandle)
      : undefined;

  return {
    id: candidate.id,
    rawId: encodeBase64url(candidate.rawId),
    type: "public-key",
    authenticatorAttachment: fallbackAttachment,
    response: {
      authenticatorData: encodeBase64url(response.authenticatorData),
      clientDataJSON: encodeBase64url(response.clientDataJSON),
      signature: encodeBase64url(response.signature),
      ...(userHandle !== undefined ? { userHandle } : {}),
    },
    clientExtensionResults: fallbackClientExtensions,
  };
}

export function mapPasskeyError(
  error: unknown,
  abortedByController = false,
): {
  state: "cancelled" | "failed" | "unsupported" | "unavailable";
  code: PasskeyErrorCode;
  message: string;
} {
  if (abortedByController) {
    return {
      state: "cancelled",
      code: "ABORTED",
      message: "Passkey sign-in was cancelled. Try again or use your password.",
    };
  }

  if (error instanceof PasskeyProblem) {
    if (error.code === "INSECURE_CONTEXT" || error.code === "UNSUPPORTED") {
      return { state: "unsupported", code: error.code, message: error.message };
    }
    if (error.code === "UNAVAILABLE") {
      return { state: "unavailable", code: error.code, message: error.message };
    }
    if (error.code === "ABORTED" || error.code === "NOT_ALLOWED") {
      return { state: "cancelled", code: error.code, message: error.message };
    }
    return { state: "failed", code: error.code, message: error.message };
  }

  if (error instanceof AuthProblem) {
    return {
      state: "failed",
      code: "VERIFICATION_FAILED",
      message: error.message,
    };
  }

  const name =
    typeof error === "object" && error !== null && "name" in error
      ? String((error as { name: unknown }).name)
      : "";

  switch (name) {
    case "AbortError":
      return {
        state: "cancelled",
        code: "ABORTED",
        message: "Passkey sign-in was cancelled. Try again or use your password.",
      };
    case "NotAllowedError":
      return {
        state: "cancelled",
        code: "NOT_ALLOWED",
        message:
          "Passkey authentication was cancelled, timed out, or could not complete. Try again or use your password.",
      };
    case "SecurityError":
      return {
        state: "failed",
        code: "SECURITY_ERROR",
        message:
          "Passkey sign-in was blocked by origin or relying-party security rules. Use your password instead.",
      };
    case "InvalidStateError":
      return {
        state: "failed",
        code: "INVALID_STATE",
        message:
          "This passkey could not be used in its current state. Try again or use your password.",
      };
    case "NotSupportedError":
      return {
        state: "failed",
        code: "NOT_SUPPORTED",
        message:
          "This browser or device does not support the requested passkey options. Use your password instead.",
      };
    case "EncodingError":
      return {
        state: "failed",
        code: "MALFORMED_OPTIONS",
        message:
          "The passkey sign-in request from the server was invalid. Try again or use your password.",
      };
    default:
      if (error instanceof TypeError) {
        return {
          state: "failed",
          code: "NETWORK_ERROR",
          message:
            "Could not reach the authentication service. Check your connection and try again.",
        };
      }
      return {
        state: "failed",
        code: "VERIFICATION_FAILED",
        message:
          "We could not complete passkey sign-in. Try again or use your password.",
      };
  }
}

function sendBestEffortCancel(
  adapter: PasskeyAdapter,
  challengeId: string | undefined,
): void {
  if (!challengeId || typeof adapter.cancel !== "function") return;
  const cancelSignal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(5000)
      : new AbortController().signal;
  void adapter.cancel(challengeId, cancelSignal).catch(() => {});
}

function isBusyState(state: PasskeyAuthState): boolean {
  return (
    state === "requesting-options" ||
    state === "awaiting-native" ||
    state === "verifying-assertion" ||
    state === "checking-session"
  );
}

function unsupportedMessage(report: PasskeyCapabilityReport): string {
  return report.reason === "insecure-context"
    ? "Passkeys require a secure HTTPS connection. Use your password instead."
    : "Passkeys are not supported in this browser. Use your password instead.";
}

function defaultIdleMessage(): string {
  return "Use a compatible device or security key. Your browser controls the authentication prompt.";
}

function defaultUnavailableMessage(preview: boolean, serverDisabled: boolean): string {
  if (preview) {
    return "Development preview · no native WebAuthn request or server session is created.";
  }
  if (serverDisabled) {
    return "Passkey sign-in is currently unavailable. Use your password instead.";
  }
  return "Passkey sign-in is not available yet. The server integration is pending.";
}

export function createPasskeyController(
  deps: PasskeyControllerDeps = {},
): PasskeyController {
  const resolveAuthAdapter = deps.getAuthAdapter ?? (() => getAuthAdapter());
  const resolvePasskeyAdapter =
    deps.getPasskeyAdapter ?? (() => resolveAuthAdapter()?.passkey ?? null);
  const preview = Boolean(deps.preview);

  const listeners = new Set<(snapshot: PasskeySnapshot) => void>();
  let disposed = false;
  let serverDisabled = false;
  let conditionalMediationAvailable = false;
  let latestOpId = 0;
  let probeController: AbortController | null = null;
  let activeOp: {
    id: number;
    controller: AbortController;
    challengeId?: string;
    verified: boolean;
    cancelledSent: boolean;
    adapter: PasskeyAdapter;
  } | null = null;

  function cancelOpChallenge(
    op: {
      challengeId?: string;
      verified: boolean;
      cancelledSent: boolean;
      adapter: PasskeyAdapter;
    },
    explicitChallengeId?: string,
  ): void {
    const id = explicitChallengeId || op.challengeId;
    if (!id || op.verified || op.cancelledSent) return;
    op.cancelledSent = true;
    sendBestEffortCancel(op.adapter, id);
  }

  function computeBaseState(): Pick<
    PasskeySnapshot,
    "state" | "message" | "errorCode" | "capability" | "canStart"
  > {
    const authAdapter = resolveAuthAdapter();
    const passkeyAdapter = resolvePasskeyAdapter();
    const capability = inspectPasskeyEnvironment(passkeyAdapter);

    if (preview) {
      return {
        state: "unavailable",
        message: defaultUnavailableMessage(true, false),
        errorCode: "UNAVAILABLE",
        capability,
        canStart: false,
      };
    }

    if (capability.environmentKnown && !capability.supported) {
      const code =
        capability.reason === "insecure-context"
          ? "INSECURE_CONTEXT"
          : "UNSUPPORTED";
      return {
        state: "unsupported",
        message: unsupportedMessage(capability),
        errorCode: code,
        capability,
        canStart: false,
      };
    }

    if (!authAdapter || !passkeyAdapter || serverDisabled) {
      return {
        state: "unavailable",
        message: defaultUnavailableMessage(false, serverDisabled),
        errorCode: "UNAVAILABLE",
        capability,
        canStart: false,
      };
    }

    return {
      state: "idle",
      message: defaultIdleMessage(),
      errorCode: null,
      capability,
      canStart: capability.environmentKnown && capability.supported,
    };
  }

  const initial = computeBaseState();
  let snapshot: PasskeySnapshot = {
    ...initial,
    conditionalMediationAvailable: false,
    busy: false,
  };

  function emit(next: PasskeySnapshot): void {
    snapshot = next;
    for (const listener of listeners) {
      listener(snapshot);
    }
  }

  function setSnapshot(
    patch: Partial<PasskeySnapshot> & {
      state: PasskeyAuthState;
      message: string;
    },
  ): void {
    const busy = isBusyState(patch.state);
    const capability =
      patch.capability ?? inspectPasskeyEnvironment(resolvePasskeyAdapter());
    const authAdapter = resolveAuthAdapter();
    const passkeyAdapter = resolvePasskeyAdapter();
    const canStart =
      !preview &&
      !busy &&
      patch.state !== "unsupported" &&
      patch.state !== "unavailable" &&
      patch.state !== "authenticated" &&
      capability.supported &&
      Boolean(authAdapter) &&
      Boolean(passkeyAdapter) &&
      !serverDisabled;

    emit({
      ...snapshot,
      ...patch,
      capability,
      busy,
      canStart,
    });
  }

  function refreshAvailability(): PasskeySnapshot {
    if (disposed || activeOp !== null || snapshot.state === "authenticated") {
      return snapshot;
    }
    const base = computeBaseState();
    const keepCurrentOutcome =
      base.state === "idle" &&
      (snapshot.state === "cancelled" || snapshot.state === "failed");
    if (keepCurrentOutcome) {
      return snapshot;
    }
    setSnapshot(base);
    return snapshot;
  }

  async function probeCapabilities(): Promise<void> {
    if (disposed || preview) return;
    probeController?.abort();
    const currentProbe = new AbortController();
    probeController = currentProbe;

    const passkeyAdapter = resolvePasskeyAdapter();
    const env = inspectPasskeyEnvironment(passkeyAdapter);

    const conditionalPromise = env.conditionalMediationMethod
      ? isConditionalMediationSupported()
      : Promise.resolve(false);
    const serverPromise =
      env.supported && passkeyAdapter?.isAvailable
        ? passkeyAdapter.isAvailable(currentProbe.signal).catch(() => undefined)
        : Promise.resolve(undefined);

    const [conditional, serverResult] = await Promise.all([
      conditionalPromise,
      serverPromise,
    ]);

    if (disposed || currentProbe.signal.aborted || probeController !== currentProbe) {
      return;
    }

    conditionalMediationAvailable = conditional;
    if (serverResult === false) {
      serverDisabled = true;
    } else if (serverResult === true) {
      serverDisabled = false;
    }

    if (activeOp !== null || snapshot.state === "authenticated") {
      emit({
        ...snapshot,
        conditionalMediationAvailable,
      });
      return;
    }

    const base = computeBaseState();
    const preserveInteractiveOutcome =
      base.state === "idle" &&
      (snapshot.state === "cancelled" || snapshot.state === "failed");
    if (preserveInteractiveOutcome) {
      emit({
        ...snapshot,
        capability: base.capability,
        conditionalMediationAvailable,
      });
      return;
    }

    setSnapshot({
      ...base,
      conditionalMediationAvailable,
    });
  }

  async function start(options?: PasskeyStartOptions): Promise<boolean> {
    if (
      disposed ||
      activeOp !== null ||
      snapshot.state === "authenticated" ||
      preview
    ) {
      return false;
    }

    const authAdapter = resolveAuthAdapter();
    const passkeyAdapter = resolvePasskeyAdapter();
    const capability = inspectPasskeyEnvironment(passkeyAdapter);

    if (!capability.supported) {
      const code: PasskeyErrorCode =
        capability.reason === "insecure-context"
          ? "INSECURE_CONTEXT"
          : "UNSUPPORTED";
      setSnapshot({
        state: "unsupported",
        message: unsupportedMessage(capability),
        errorCode: code,
        capability,
      });
      return false;
    }

    if (!authAdapter || !passkeyAdapter || serverDisabled) {
      setSnapshot({
        state: "unavailable",
        message: defaultUnavailableMessage(false, serverDisabled),
        errorCode: "UNAVAILABLE",
        capability,
      });
      return false;
    }

    const nav = getNavigatorRef();
    if (!nav?.credentials?.get) {
      setSnapshot({
        state: "unsupported",
        message: unsupportedMessage({ ...capability, reason: "unsupported-browser", supported: false }),
        errorCode: "UNSUPPORTED",
        capability,
      });
      return false;
    }

    const opId = ++latestOpId;
    const opController = new AbortController();
    const op = {
      id: opId,
      controller: opController,
      challengeId: undefined as string | undefined,
      verified: false,
      cancelledSent: false,
      adapter: passkeyAdapter,
    };
    activeOp = op;

    const isCurrent = (): boolean =>
      !disposed && activeOp?.id === opId && !opController.signal.aborted;

    try {
      setSnapshot({
        state: "requesting-options",
        message: "Requesting sign-in options from SHIORI…",
        errorCode: null,
        capability,
      });

      if (typeof passkeyAdapter.isAvailable === "function") {
        const available = await passkeyAdapter.isAvailable(opController.signal);
        if (!isCurrent()) return false;
        if (!available) {
          serverDisabled = true;
          setSnapshot({
            state: "unavailable",
            message: defaultUnavailableMessage(false, true),
            errorCode: "UNAVAILABLE",
            capability,
          });
          return false;
        }
      }

      const rawEnvelope = await passkeyAdapter.requestOptions(opController.signal);
      if (!isCurrent()) {
        const rawChallengeId =
          isPlainRecord(rawEnvelope) && typeof rawEnvelope.challengeId === "string"
            ? rawEnvelope.challengeId.trim()
            : undefined;
        cancelOpChallenge(op, rawChallengeId);
        return false;
      }

      const envelope = normalizeRequestOptionsEnvelope(rawEnvelope);
      if (envelope.challengeId) {
        op.challengeId = envelope.challengeId;
      }

      const publicKey = parseRequestOptionsFromJSON(envelope.publicKey);
      if (!isCurrent()) {
        cancelOpChallenge(op);
        return false;
      }

      setSnapshot({
        state: "awaiting-native",
        message: "Complete the passkey prompt in your browser or device…",
        errorCode: null,
        capability,
      });

      const credentialRequestOptions: CredentialRequestOptions = {
        publicKey,
        signal: opController.signal,
      };
      if (options?.mediation === "conditional" && conditionalMediationAvailable) {
        credentialRequestOptions.mediation = "conditional";
      }

      const credential = await nav.credentials.get(credentialRequestOptions);
      if (!isCurrent()) {
        cancelOpChallenge(op);
        return false;
      }

      const assertion = serializeAuthenticationCredential(credential);
      if (!isCurrent()) {
        cancelOpChallenge(op);
        return false;
      }

      setSnapshot({
        state: "verifying-assertion",
        message: "Verifying your passkey with SHIORI…",
        errorCode: null,
        capability,
      });

      await passkeyAdapter.verify(assertion, opController.signal, op.challengeId);
      op.verified = true;

      if (!isCurrent()) {
        return false;
      }

      setSnapshot({
        state: "checking-session",
        message: "Confirming your server member session…",
        errorCode: null,
        capability,
      });

      let navigated = false;
      await completeConfirmedAuthentication(
        authAdapter,
        "member",
        opController.signal,
        (url) => {
          if (!isCurrent()) return;
          navigated = true;
          setSnapshot({
            state: "authenticated",
            message: "Sign-in confirmed. Redirecting to SHIORI…",
            errorCode: null,
            capability,
          });
          if (deps.onNavigate) {
            deps.onNavigate(url);
          } else {
            window.location.replace(url);
          }
        },
      );

      return navigated;
    } catch (error) {
      if (!isCurrent()) {
        cancelOpChallenge(op);
        return false;
      }

      cancelOpChallenge(op);

      const mapped = mapPasskeyError(error, opController.signal.aborted);
      setSnapshot({
        state: mapped.state,
        message: mapped.message,
        errorCode: mapped.code,
        capability,
      });
      return false;
    } finally {
      if (activeOp?.id === opId) {
        activeOp = null;
      }
    }
  }

  function cancel(): void {
    latestOpId++;
    probeController?.abort();
    probeController = null;

    if (activeOp) {
      const op = activeOp;
      activeOp = null;
      op.controller.abort();
      cancelOpChallenge(op);
      if (!disposed && snapshot.state !== "authenticated") {
        setSnapshot({
          state: "cancelled",
          message:
            "Passkey sign-in was cancelled. Try again or use your password.",
          errorCode: "ABORTED",
        });
      }
    }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    latestOpId++;
    probeController?.abort();
    probeController = null;
    if (activeOp) {
      const op = activeOp;
      activeOp = null;
      op.controller.abort();
      cancelOpChallenge(op);
    }
    listeners.clear();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      if (disposed) return () => {};
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refreshAvailability,
    probeCapabilities,
    start,
    cancel,
    dispose,
  };
}

/**
 * Convenience single-shot wrapper over the same verified controller pipeline.
 * No default transport exists: never invents endpoints or sessions.
 */
export async function authenticatePasskey(
  adapter: PasskeyAdapter | null,
  signal: AbortSignal,
  authAdapter: AuthAdapter | null = getAuthAdapter(),
  onNavigate?: (url: string) => void,
): Promise<void> {
  const capability = inspectPasskeyEnvironment(adapter);
  if (!capability.supported) {
    throw new PasskeyProblem(
      capability.reason === "insecure-context"
        ? "INSECURE_CONTEXT"
        : "UNSUPPORTED",
      "Passkeys require a supported browser and secure connection.",
    );
  }
  if (!adapter) {
    throw new PasskeyProblem(
      "UNAVAILABLE",
      "Passkey sign-in is not available yet. Use your password instead.",
    );
  }

  const effectiveAuthAdapter: AuthAdapter | null =
    authAdapter ??
    getAuthAdapter() ??
    null;

  if (!effectiveAuthAdapter) {
    throw new PasskeyProblem(
      "UNAVAILABLE",
      "Passkey sign-in is not available yet. Use your password instead.",
    );
  }

  let failure: unknown = null;
  const controller = createPasskeyController({
    getAuthAdapter: () => effectiveAuthAdapter,
    getPasskeyAdapter: () => adapter,
    ...(onNavigate ? { onNavigate } : {}),
  });

  const onAbort = () => controller.cancel();
  if (signal.aborted) {
    controller.dispose();
    throw new DOMException("Aborted", "AbortError");
  }
  signal.addEventListener("abort", onAbort, { once: true });

  try {
    const ok = await controller.start();
    if (signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    if (!ok) {
      const snap = controller.getSnapshot();
      throw new PasskeyProblem(snap.errorCode ?? "VERIFICATION_FAILED", snap.message);
    }
  } catch (err) {
    failure = err;
    throw err;
  } finally {
    signal.removeEventListener("abort", onAbort);
    controller.dispose();
    void failure;
  }
}
