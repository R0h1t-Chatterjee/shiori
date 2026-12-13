import { getAuthAdapter } from "./auth.service";
import type { AuthAdapter, ServerSession } from "./auth.types";
import {
  binaryByteLength,
  decodeBase64url,
  encodeBase64url,
  getNavigatorRef,
  getPublicKeyCredentialConstructor,
  inspectPasskeyEnvironment,
  isBinarySource,
  isPlainRecord,
  isValidCredentialJSONString,
  malformedCredentialError,
  malformedOptionsError,
  mapPasskeyError,
  MIN_CHALLENGE_BYTES,
  PasskeyProblem,
  RP_ID_RE,
  USER_VERIFICATION_VALUES,
  validateCredentialDescriptors,
  type PasskeyCapabilityReport,
  type PasskeyErrorCode,
  type WebAuthnCredentialDescriptorJSON,
} from "./passkey";

export type PasskeyEnrollmentState =
  | "idle"
  | "unsupported"
  | "unavailable"
  | "reauthentication-required"
  | "requesting-options"
  | "awaiting-native"
  | "verifying-registration"
  | "refreshing-credentials"
  | "completed"
  | "cancelled"
  | "failed";

export type PasskeyReauthMethod = "password" | "passkey" | "external";

export interface WebAuthnPublicKeyCredentialParamJSON {
  type: "public-key";
  alg: number;
}

export interface WebAuthnCreationRpEntityJSON {
  id?: string;
  name: string;
}

export interface WebAuthnCreationUserEntityJSON {
  id: string;
  name: string;
  displayName: string;
}

export interface WebAuthnAuthenticatorSelectionJSON {
  authenticatorAttachment?: AuthenticatorAttachment;
  residentKey?: ResidentKeyRequirement;
  requireResidentKey?: boolean;
  userVerification?: UserVerificationRequirement;
}

export interface WebAuthnCreationOptionsJSON {
  challenge: string;
  rp: WebAuthnCreationRpEntityJSON;
  user: WebAuthnCreationUserEntityJSON;
  pubKeyCredParams: WebAuthnPublicKeyCredentialParamJSON[];
  timeout?: number;
  excludeCredentials?: WebAuthnCredentialDescriptorJSON[];
  authenticatorSelection?: WebAuthnAuthenticatorSelectionJSON;
  attestation?: AttestationConveyancePreference;
  hints?: string[];
  extensions?: Record<string, unknown>;
}

export interface PasskeyCreationChallenge {
  /** Server-issued opaque ceremony handle used for binding verification and cancellation. */
  challengeId?: string;
  publicKey: WebAuthnCreationOptionsJSON;
}

export interface WebAuthnRegistrationResponseJSON {
  id: string;
  rawId: string;
  type: "public-key";
  authenticatorAttachment: string | null;
  response: {
    attestationObject: string;
    clientDataJSON: string;
    transports: string[];
  };
  clientExtensionResults: AuthenticationExtensionsClientOutputs;
}

export interface PasskeyCredentialSummary {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt?: string | null;
  backedUp?: boolean;
  transports?: readonly string[];
}

export interface PasskeyRecoveryPosture {
  hasPassword?: boolean;
  hasGoogle?: boolean;
  canRevokeLastPasskey?: boolean;
}

export interface PasskeyCredentialInventory {
  userId: string;
  credentials: PasskeyCredentialSummary[];
  reauthenticationRequired?: boolean;
  recoveryPosture?: PasskeyRecoveryPosture;
}

export interface PasskeyReauthChallenge {
  challengeId?: string;
  methods: readonly PasskeyReauthMethod[];
  message?: string;
}

export class PasskeyReauthRequiredError extends PasskeyProblem {
  readonly challengeId?: string;
  readonly methods: readonly PasskeyReauthMethod[];

  constructor(options?: PasskeyReauthChallenge) {
    super(
      "REAUTH_REQUIRED",
      options?.message?.trim() ||
        "Verify your identity again to continue managing passkeys.",
    );
    this.name = "PasskeyReauthRequiredError";
    if (options?.challengeId) {
      this.challengeId = options.challengeId;
    }
    this.methods =
      options?.methods && options.methods.length > 0
        ? [...options.methods]
        : ["password"];
  }
}

export interface PasskeyManagementAdapter {
  isAvailable?(signal: AbortSignal): Promise<boolean>;

  listCredentials(
    userId: string,
    signal: AbortSignal,
  ): Promise<PasskeyCredentialInventory>;

  startRegistration(
    input: { userId: string },
    signal: AbortSignal,
  ): Promise<WebAuthnCreationOptionsJSON | PasskeyCreationChallenge>;

  finishRegistration(
    input: {
      userId: string;
      credential: WebAuthnRegistrationResponseJSON;
      label?: string;
      challengeId?: string;
    },
    signal: AbortSignal,
  ): Promise<PasskeyCredentialSummary | void>;

  cancelRegistration?(
    challengeId: string,
    signal: AbortSignal,
  ): Promise<void>;

  renameCredential(
    input: { userId: string; credentialId: string; label: string },
    signal: AbortSignal,
  ): Promise<PasskeyCredentialSummary | void>;

  revokeCredential(
    input: { userId: string; credentialId: string },
    signal: AbortSignal,
  ): Promise<void>;

  reauthenticateWithPassword?(
    input: { userId: string; password: string; challengeId?: string },
    signal: AbortSignal,
  ): Promise<void>;

  reauthenticateWithPasskey?(
    input: { userId: string; challengeId?: string },
    signal: AbortSignal,
  ): Promise<void>;
}

export type PendingPrivilegedAction =
  | { kind: "enroll"; label?: string }
  | { kind: "rename"; credentialId: string; label: string }
  | { kind: "revoke"; credentialId: string }
  | { kind: "refresh" };

export interface PasskeyManagementSnapshot {
  userId: string | null;
  state: PasskeyEnrollmentState;
  message: string;
  errorCode: PasskeyErrorCode | null;
  capability: PasskeyCapabilityReport;
  credentials: readonly PasskeyCredentialSummary[];
  credentialsLoaded: boolean;
  recoveryPosture: PasskeyRecoveryPosture | null;
  pendingReauth: {
    challengeId?: string;
    methods: readonly PasskeyReauthMethod[];
    action: PendingPrivilegedAction;
  } | null;
  activeMutation: "load" | "enroll" | "rename" | "revoke" | "reauth" | null;
  busy: boolean;
  canEnroll: boolean;
  canManage: boolean;
}

export interface PasskeyManagementController {
  getSnapshot(): PasskeyManagementSnapshot;
  subscribe(listener: (snapshot: PasskeyManagementSnapshot) => void): () => void;
  setUserId(userId: string | null): void;
  loadCredentials(): Promise<boolean>;
  enroll(label?: string): Promise<boolean>;
  renameCredential(credentialId: string, label: string): Promise<boolean>;
  revokeCredential(credentialId: string): Promise<boolean>;
  submitPasswordReauth(password: string): Promise<boolean>;
  submitPasskeyReauth(): Promise<boolean>;
  cancelReauth(): void;
  cancel(): void;
  dispose(): void;
}

export interface PasskeyManagementControllerDeps {
  userId: string | null;
  preview?: boolean;
  getAuthAdapter?: () => AuthAdapter | null;
  getManagementAdapter?: () => PasskeyManagementAdapter | null;
  onSessionInvalidated?: () => void;
}

const MAX_USER_HANDLE_BYTES = 64;
export const MAX_CREDENTIAL_LABEL_LENGTH = 64;

const ATTESTATION_VALUES = new Set<AttestationConveyancePreference>([
  "none",
  "indirect",
  "direct",
  "enterprise",
]);
const RESIDENT_KEY_VALUES = new Set<ResidentKeyRequirement>([
  "discouraged",
  "preferred",
  "required",
]);
const ATTACHMENT_VALUES = new Set<AuthenticatorAttachment>([
  "platform",
  "cross-platform",
]);

function malformedCreationOptionsError(): PasskeyProblem {
  return malformedOptionsError(
    "The passkey registration request from the server was invalid. Please try again.",
  );
}

function malformedRegistrationCredentialError(): PasskeyProblem {
  return malformedCredentialError(
    "The created passkey response could not be processed. Please try again.",
  );
}

export function validateCredentialLabel(
  label: unknown,
  required: boolean,
): string | undefined {
  if (label === undefined || label === null) {
    if (required) {
      throw new PasskeyProblem(
        "INVALID_LABEL",
        "Enter a passkey name before saving.",
      );
    }
    return undefined;
  }
  if (typeof label !== "string") {
    throw new PasskeyProblem(
      "INVALID_LABEL",
      "Enter a valid text name for this passkey.",
    );
  }
  const trimmed = label.trim();
  if (!trimmed) {
    if (required) {
      throw new PasskeyProblem(
        "INVALID_LABEL",
        "Enter a passkey name before saving.",
      );
    }
    return undefined;
  }
  if (Array.from(trimmed).length > MAX_CREDENTIAL_LABEL_LENGTH) {
    throw new PasskeyProblem(
      "INVALID_LABEL",
      `Use no more than ${MAX_CREDENTIAL_LABEL_LENGTH} characters for a passkey name.`,
    );
  }
  return trimmed;
}

function validateAndSanitizeCreationOptions(
  raw: unknown,
): WebAuthnCreationOptionsJSON {
  if (!isPlainRecord(raw)) {
    throw malformedCreationOptionsError();
  }

  if (typeof raw.challenge !== "string") {
    throw malformedCreationOptionsError();
  }
  const challengeBytes = decodeBase64url(raw.challenge);
  if (challengeBytes.byteLength < MIN_CHALLENGE_BYTES) {
    throw malformedCreationOptionsError();
  }

  if (!isPlainRecord(raw.rp) || typeof raw.rp.name !== "string" || !raw.rp.name.trim()) {
    throw malformedCreationOptionsError();
  }
  const rp: WebAuthnCreationRpEntityJSON = { name: raw.rp.name.trim() };
  if (raw.rp.id !== undefined) {
    if (typeof raw.rp.id !== "string") throw malformedCreationOptionsError();
    const trimmedRpId = raw.rp.id.trim();
    if (!trimmedRpId || !RP_ID_RE.test(trimmedRpId)) {
      throw malformedCreationOptionsError();
    }
    rp.id = trimmedRpId;
  }

  if (
    !isPlainRecord(raw.user) ||
    typeof raw.user.id !== "string" ||
    typeof raw.user.name !== "string" ||
    !raw.user.name.trim() ||
    typeof raw.user.displayName !== "string" ||
    !raw.user.displayName.trim()
  ) {
    throw malformedCreationOptionsError();
  }
  const userHandleBytes = decodeBase64url(raw.user.id);
  if (
    userHandleBytes.byteLength === 0 ||
    userHandleBytes.byteLength > MAX_USER_HANDLE_BYTES
  ) {
    throw malformedCreationOptionsError();
  }
  const user: WebAuthnCreationUserEntityJSON = {
    id: raw.user.id,
    name: raw.user.name.trim(),
    displayName: raw.user.displayName.trim(),
  };

  if (!Array.isArray(raw.pubKeyCredParams) || raw.pubKeyCredParams.length === 0) {
    throw malformedCreationOptionsError();
  }
  const pubKeyCredParams: WebAuthnPublicKeyCredentialParamJSON[] = [];
  for (const param of raw.pubKeyCredParams) {
    if (
      !isPlainRecord(param) ||
      param.type !== "public-key" ||
      typeof param.alg !== "number" ||
      !Number.isInteger(param.alg)
    ) {
      throw malformedCreationOptionsError();
    }
    pubKeyCredParams.push({ type: "public-key", alg: param.alg });
  }

  const sanitized: WebAuthnCreationOptionsJSON = {
    challenge: raw.challenge,
    rp,
    user,
    pubKeyCredParams,
  };

  if (raw.timeout !== undefined) {
    if (
      typeof raw.timeout !== "number" ||
      !Number.isFinite(raw.timeout) ||
      raw.timeout <= 0
    ) {
      throw malformedCreationOptionsError();
    }
    sanitized.timeout = raw.timeout;
  }

  if (raw.excludeCredentials !== undefined) {
    sanitized.excludeCredentials = validateCredentialDescriptors(
      raw.excludeCredentials,
    );
  }

  if (raw.authenticatorSelection !== undefined) {
    if (!isPlainRecord(raw.authenticatorSelection)) {
      throw malformedCreationOptionsError();
    }
    const selection: WebAuthnAuthenticatorSelectionJSON = {};
    const rawSel = raw.authenticatorSelection;
    if (rawSel.authenticatorAttachment !== undefined) {
      if (
        typeof rawSel.authenticatorAttachment !== "string" ||
        !ATTACHMENT_VALUES.has(
          rawSel.authenticatorAttachment as AuthenticatorAttachment,
        )
      ) {
        throw malformedCreationOptionsError();
      }
      selection.authenticatorAttachment =
        rawSel.authenticatorAttachment as AuthenticatorAttachment;
    }
    if (rawSel.residentKey !== undefined) {
      if (
        typeof rawSel.residentKey !== "string" ||
        !RESIDENT_KEY_VALUES.has(rawSel.residentKey as ResidentKeyRequirement)
      ) {
        throw malformedCreationOptionsError();
      }
      selection.residentKey = rawSel.residentKey as ResidentKeyRequirement;
    }
    if (rawSel.requireResidentKey !== undefined) {
      if (typeof rawSel.requireResidentKey !== "boolean") {
        throw malformedCreationOptionsError();
      }
      selection.requireResidentKey = rawSel.requireResidentKey;
    }
    if (rawSel.userVerification !== undefined) {
      if (
        typeof rawSel.userVerification !== "string" ||
        !USER_VERIFICATION_VALUES.has(
          rawSel.userVerification as UserVerificationRequirement,
        )
      ) {
        throw malformedCreationOptionsError();
      }
      selection.userVerification =
        rawSel.userVerification as UserVerificationRequirement;
    }
    sanitized.authenticatorSelection = selection;
  }

  if (raw.attestation !== undefined) {
    if (
      typeof raw.attestation !== "string" ||
      !ATTESTATION_VALUES.has(raw.attestation as AttestationConveyancePreference)
    ) {
      throw malformedCreationOptionsError();
    }
    sanitized.attestation = raw.attestation as AttestationConveyancePreference;
  }

  if (raw.hints !== undefined) {
    if (
      !Array.isArray(raw.hints) ||
      !raw.hints.every((hint) => typeof hint === "string" && hint.length > 0)
    ) {
      throw malformedCreationOptionsError();
    }
    sanitized.hints = [...raw.hints];
  }

  if (raw.extensions !== undefined) {
    if (!isPlainRecord(raw.extensions)) {
      throw malformedCreationOptionsError();
    }
    sanitized.extensions = { ...raw.extensions };
  }

  return sanitized;
}

export function normalizeCreationOptionsEnvelope(
  raw: unknown,
): PasskeyCreationChallenge {
  if (!isPlainRecord(raw)) {
    throw malformedCreationOptionsError();
  }

  if ("publicKey" in raw) {
    let challengeId: string | undefined;
    if (raw.challengeId !== undefined) {
      if (typeof raw.challengeId !== "string" || !raw.challengeId.trim()) {
        throw malformedCreationOptionsError();
      }
      challengeId = raw.challengeId.trim();
    }
    const publicKey = validateAndSanitizeCreationOptions(raw.publicKey);
    return challengeId !== undefined ? { challengeId, publicKey } : { publicKey };
  }

  return { publicKey: validateAndSanitizeCreationOptions(raw) };
}

export function parseCreationOptionsFromJSON(
  raw: unknown,
): PublicKeyCredentialCreationOptions {
  const sanitized = validateAndSanitizeCreationOptions(raw);
  const pkc = getPublicKeyCredentialConstructor();

  if (pkc && typeof pkc.parseCreationOptionsFromJSON === "function") {
    let parsed: PublicKeyCredentialCreationOptions;
    try {
      parsed = pkc.parseCreationOptionsFromJSON(
        sanitized as PublicKeyCredentialCreationOptionsJSON,
      );
    } catch {
      throw malformedCreationOptionsError();
    }
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !isBinarySource(parsed.challenge) ||
      binaryByteLength(parsed.challenge) < MIN_CHALLENGE_BYTES ||
      !parsed.user ||
      !isBinarySource(parsed.user.id) ||
      binaryByteLength(parsed.user.id) === 0 ||
      binaryByteLength(parsed.user.id) > MAX_USER_HANDLE_BYTES
    ) {
      throw malformedCreationOptionsError();
    }
    return parsed;
  }

  const options: PublicKeyCredentialCreationOptions = {
    challenge: decodeBase64url(sanitized.challenge),
    rp: {
      name: sanitized.rp.name,
      ...(sanitized.rp.id !== undefined ? { id: sanitized.rp.id } : {}),
    },
    user: {
      id: decodeBase64url(sanitized.user.id),
      name: sanitized.user.name,
      displayName: sanitized.user.displayName,
    },
    pubKeyCredParams: sanitized.pubKeyCredParams.map((item) => ({
      type: "public-key",
      alg: item.alg,
    })),
  };

  if (sanitized.timeout !== undefined) {
    options.timeout = sanitized.timeout;
  }
  if (sanitized.excludeCredentials !== undefined) {
    options.excludeCredentials = sanitized.excludeCredentials.map((item) => ({
      type: "public-key",
      id: decodeBase64url(item.id),
      ...(item.transports !== undefined
        ? { transports: item.transports as AuthenticatorTransport[] }
        : {}),
    }));
  }
  if (sanitized.authenticatorSelection !== undefined) {
    options.authenticatorSelection = { ...sanitized.authenticatorSelection };
  }
  if (sanitized.attestation !== undefined) {
    options.attestation = sanitized.attestation;
  }
  if (sanitized.extensions !== undefined) {
    options.extensions =
      sanitized.extensions as AuthenticationExtensionsClientInputs;
  }
  if (sanitized.hints !== undefined) {
    (options as PublicKeyCredentialCreationOptions & { hints?: string[] }).hints =
      [...sanitized.hints];
  }

  return options;
}

interface AttestationResponseShape {
  attestationObject: BufferSource;
  clientDataJSON: BufferSource;
  getTransports?: () => string[];
}

function normalizeTransports(rawTransports: unknown): string[] {
  if (!Array.isArray(rawTransports)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawTransports) {
    if (typeof item === "string" && item.trim() && !seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }
  return result;
}

export function serializeRegistrationCredential(
  credential: unknown,
): WebAuthnRegistrationResponseJSON {
  if (credential === null || credential === undefined) {
    throw new PasskeyProblem(
      "EMPTY_CREDENTIAL",
      "No passkey was created. Try again when ready.",
    );
  }

  if (typeof credential !== "object") {
    throw malformedRegistrationCredentialError();
  }

  const pkc = getPublicKeyCredentialConstructor();
  if (pkc && !(credential instanceof pkc)) {
    throw new PasskeyProblem(
      "EMPTY_CREDENTIAL",
      "No passkey was created. Try again when ready.",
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
    throw malformedRegistrationCredentialError();
  }

  const response = candidate.response as
    | (Partial<AttestationResponseShape> & { signature?: unknown })
    | undefined;
  if (!response || typeof response !== "object" || "signature" in response) {
    throw malformedRegistrationCredentialError();
  }

  if (
    typeof AuthenticatorAttestationResponse === "function" &&
    typeof AuthenticatorResponse === "function" &&
    response instanceof AuthenticatorResponse &&
    !(response instanceof AuthenticatorAttestationResponse)
  ) {
    throw malformedRegistrationCredentialError();
  }

  if (
    !isBinarySource(response.attestationObject) ||
    binaryByteLength(response.attestationObject) === 0 ||
    !isBinarySource(response.clientDataJSON) ||
    binaryByteLength(response.clientDataJSON) === 0
  ) {
    throw malformedRegistrationCredentialError();
  }

  const fallbackTransports =
    typeof response.getTransports === "function"
      ? normalizeTransports(response.getTransports())
      : [];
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
      throw malformedRegistrationCredentialError();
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
        isValidCredentialJSONString(jsonResp.attestationObject) &&
        isValidCredentialJSONString(jsonResp.clientDataJSON)
      ) {
        const transports =
          Array.isArray(jsonResp.transports)
            ? normalizeTransports(jsonResp.transports)
            : fallbackTransports;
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
            attestationObject: jsonResp.attestationObject,
            clientDataJSON: jsonResp.clientDataJSON,
            transports,
          },
          clientExtensionResults,
        };
      }
    }

    throw malformedRegistrationCredentialError();
  }

  return {
    id: candidate.id,
    rawId: encodeBase64url(candidate.rawId),
    type: "public-key",
    authenticatorAttachment: fallbackAttachment,
    response: {
      attestationObject: encodeBase64url(response.attestationObject),
      clientDataJSON: encodeBase64url(response.clientDataJSON),
      transports: fallbackTransports,
    },
    clientExtensionResults: fallbackClientExtensions,
  };
}

function sanitizeCredentialSummary(raw: unknown): PasskeyCredentialSummary {
  if (!isPlainRecord(raw)) {
    throw new PasskeyProblem(
      "VERIFICATION_FAILED",
      "Your passkey list could not be confirmed by the server.",
    );
  }
  if (
    typeof raw.id !== "string" ||
    !raw.id.trim() ||
    typeof raw.label !== "string" ||
    !raw.label.trim() ||
    typeof raw.createdAt !== "string" ||
    !raw.createdAt.trim()
  ) {
    throw new PasskeyProblem(
      "VERIFICATION_FAILED",
      "Your passkey list could not be confirmed by the server.",
    );
  }

  const summary: PasskeyCredentialSummary = {
    id: raw.id.trim(),
    label: raw.label.trim(),
    createdAt: raw.createdAt.trim(),
  };

  if (raw.lastUsedAt === null) {
    summary.lastUsedAt = null;
  } else if (typeof raw.lastUsedAt === "string" && raw.lastUsedAt.trim()) {
    summary.lastUsedAt = raw.lastUsedAt.trim();
  }

  if (typeof raw.backedUp === "boolean") {
    summary.backedUp = raw.backedUp;
  }

  if (Array.isArray(raw.transports)) {
    summary.transports = normalizeTransports(raw.transports);
  }

  return summary;
}

function sanitizeInventory(
  raw: unknown,
  expectedUserId: string,
): PasskeyCredentialInventory {
  if (
    !isPlainRecord(raw) ||
    typeof raw.userId !== "string" ||
    raw.userId !== expectedUserId ||
    !Array.isArray(raw.credentials)
  ) {
    throw new PasskeyProblem(
      "ACCOUNT_CHANGED",
      "Your passkey list did not match the signed-in member account.",
    );
  }

  const credentials = raw.credentials.map(sanitizeCredentialSummary);
  const recoveryPosture: PasskeyRecoveryPosture | undefined = isPlainRecord(
    raw.recoveryPosture,
  )
    ? {
        ...(typeof raw.recoveryPosture.hasPassword === "boolean"
          ? { hasPassword: raw.recoveryPosture.hasPassword }
          : {}),
        ...(typeof raw.recoveryPosture.hasGoogle === "boolean"
          ? { hasGoogle: raw.recoveryPosture.hasGoogle }
          : {}),
        ...(typeof raw.recoveryPosture.canRevokeLastPasskey === "boolean"
          ? { canRevokeLastPasskey: raw.recoveryPosture.canRevokeLastPasskey }
          : {}),
      }
    : undefined;

  return {
    userId: raw.userId,
    credentials,
    ...(typeof raw.reauthenticationRequired === "boolean"
      ? { reauthenticationRequired: raw.reauthenticationRequired }
      : {}),
    ...(recoveryPosture ? { recoveryPosture } : {}),
  };
}

function sendBestEffortCancelRegistration(
  adapter: PasskeyManagementAdapter,
  challengeId: string | undefined,
): void {
  if (!challengeId || typeof adapter.cancelRegistration !== "function") return;
  const cancelSignal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(5000)
      : new AbortController().signal;
  void adapter.cancelRegistration(challengeId, cancelSignal).catch(() => {});
}

function isBusyState(state: PasskeyEnrollmentState): boolean {
  return (
    state === "requesting-options" ||
    state === "awaiting-native" ||
    state === "verifying-registration" ||
    state === "refreshing-credentials"
  );
}

export function inspectPasskeyRegistrationEnvironment(
  adapter: PasskeyManagementAdapter | null = null,
): PasskeyCapabilityReport {
  const base = inspectPasskeyEnvironment(adapter);
  if (!base.environmentKnown) return base;
  const nav = getNavigatorRef();
  const credentialsCreate = typeof nav?.credentials?.create === "function";
  if (!base.supported || !credentialsCreate) {
    return {
      ...base,
      credentialsCreate,
      supported: false,
      reason:
        base.reason === "insecure-context"
          ? "insecure-context"
          : "unsupported-browser",
    };
  }
  return {
    ...base,
    credentialsCreate: true,
    supported: true,
    reason: "available",
  };
}

function unsupportedMessage(report: PasskeyCapabilityReport): string {
  return report.reason === "insecure-context"
    ? "Passkey enrollment requires a secure HTTPS connection."
    : "Passkey enrollment is not supported in this browser.";
}

export function createPasskeyManagementController(
  deps: PasskeyManagementControllerDeps,
): PasskeyManagementController {
  const resolveAuthAdapter = deps.getAuthAdapter ?? (() => getAuthAdapter());
  const resolveManagementAdapter =
    deps.getManagementAdapter ??
    (() => resolveAuthAdapter()?.passkeyManagement ?? null);
  const preview = Boolean(deps.preview);
  const onSessionInvalidated = deps.onSessionInvalidated ?? (() => {});

  const listeners = new Set<(snapshot: PasskeyManagementSnapshot) => void>();
  let currentUserId = deps.userId?.trim() ? deps.userId.trim() : null;
  let disposed = false;
  let serverDisabled = false;
  let latestOpId = 0;
  let activeOp: {
    id: number;
    controller: AbortController;
    challengeId?: string;
    verified: boolean;
    cancelledSent: boolean;
    adapter: PasskeyManagementAdapter;
  } | null = null;

  function cancelOpChallenge(
    op: {
      challengeId?: string;
      verified: boolean;
      cancelledSent: boolean;
      adapter: PasskeyManagementAdapter;
    },
    explicitChallengeId?: string,
  ): void {
    const id = explicitChallengeId || op.challengeId;
    if (!id || op.verified || op.cancelledSent) return;
    op.cancelledSent = true;
    sendBestEffortCancelRegistration(op.adapter, id);
  }

  function computeBaseSnapshot(
    prevCredentials: readonly PasskeyCredentialSummary[] = [],
    prevLoaded = false,
    prevPosture: PasskeyRecoveryPosture | null = null,
  ): PasskeyManagementSnapshot {
    const authAdapter = resolveAuthAdapter();
    const managementAdapter = resolveManagementAdapter();
    const capability = inspectPasskeyRegistrationEnvironment(managementAdapter);

    if (preview) {
      return {
        userId: null,
        state: "unavailable",
        message:
          "Development preview · passkey enrollment and credential management require an authenticated member session.",
        errorCode: "UNAVAILABLE",
        capability,
        credentials: [],
        credentialsLoaded: false,
        recoveryPosture: null,
        pendingReauth: null,
        activeMutation: null,
        busy: false,
        canEnroll: false,
        canManage: false,
      };
    }

    if (!currentUserId || !authAdapter || !managementAdapter || serverDisabled) {
      return {
        userId: currentUserId,
        state: "unavailable",
        message: !currentUserId
          ? "Sign in as a member to manage passkeys."
          : serverDisabled
            ? "Passkey management is currently unavailable on the server."
            : "Passkey enrollment and management are not available yet. Server integration is pending.",
        errorCode: "UNAVAILABLE",
        capability,
        credentials: [],
        credentialsLoaded: false,
        recoveryPosture: null,
        pendingReauth: null,
        activeMutation: null,
        busy: false,
        canEnroll: false,
        canManage: false,
      };
    }

    if (capability.environmentKnown && !capability.supported) {
      return {
        userId: currentUserId,
        state: "unsupported",
        message: unsupportedMessage(capability),
        errorCode:
          capability.reason === "insecure-context"
            ? "INSECURE_CONTEXT"
            : "UNSUPPORTED",
        capability,
        credentials: prevCredentials,
        credentialsLoaded: prevLoaded,
        recoveryPosture: prevPosture,
        pendingReauth: null,
        activeMutation: null,
        busy: false,
        canEnroll: false,
        canManage: true,
      };
    }

    return {
      userId: currentUserId,
      state: "idle",
      message: "Manage passkeys connected to your SHIORI account.",
      errorCode: null,
      capability,
      credentials: prevCredentials,
      credentialsLoaded: prevLoaded,
      recoveryPosture: prevPosture,
      pendingReauth: null,
      activeMutation: null,
      busy: false,
      canEnroll: capability.environmentKnown && capability.supported,
      canManage: true,
    };
  }

  let snapshot: PasskeyManagementSnapshot = computeBaseSnapshot();

  function emit(next: PasskeyManagementSnapshot): void {
    snapshot = next;
    for (const listener of listeners) {
      listener(snapshot);
    }
  }

  function updateSnapshot(
    patch: Partial<PasskeyManagementSnapshot> & {
      state: PasskeyEnrollmentState;
      message: string;
    },
  ): void {
    const authAdapter = resolveAuthAdapter();
    const managementAdapter = resolveManagementAdapter();
    const capability =
      patch.capability ??
      inspectPasskeyRegistrationEnvironment(managementAdapter);
    const busy = isBusyState(patch.state);
    const canManage =
      !preview &&
      Boolean(currentUserId) &&
      Boolean(authAdapter) &&
      Boolean(managementAdapter) &&
      !serverDisabled;
    const canEnroll =
      canManage &&
      !busy &&
      capability.supported &&
      patch.state !== "unsupported" &&
      patch.state !== "unavailable";

    emit({
      ...snapshot,
      ...patch,
      userId: currentUserId,
      capability,
      busy,
      canManage,
      canEnroll,
    });
  }

  async function assertMemberSession(
    authAdapter: AuthAdapter,
    expectedUserId: string,
    signal: AbortSignal,
  ): Promise<ServerSession & { kind: "member" }> {
    const session = await authAdapter.getServerSession(signal);
    if (signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    if (!session) {
      onSessionInvalidated();
      throw new PasskeyProblem(
        "SESSION_UNCONFIRMED",
        "Your member session expired or could not be confirmed. Sign in again.",
      );
    }

    if (session.kind === "admin") {
      onSessionInvalidated();
      throw new PasskeyProblem(
        "ADMIN_SESSION_REJECTED",
        "Administrator sessions cannot manage member passkeys. Use SENTINEL.",
      );
    }

    if (
      session.kind !== "member" ||
      typeof session.userId !== "string" ||
      !session.userId.trim()
    ) {
      onSessionInvalidated();
      throw new PasskeyProblem(
        "SESSION_UNCONFIRMED",
        "Your member session could not be confirmed. Sign in again.",
      );
    }

    if (session.userId !== expectedUserId) {
      onSessionInvalidated();
      throw new PasskeyProblem(
        "ACCOUNT_CHANGED",
        "Your signed-in account changed. Reloading your account state.",
      );
    }

    return session;
  }

  function startOperation(
    managementAdapter: PasskeyManagementAdapter,
  ): {
    opId: number;
    controller: AbortController;
    isCurrent: () => boolean;
    op: NonNullable<typeof activeOp>;
  } {
    const opId = ++latestOpId;
    const controller = new AbortController();
    const op = {
      id: opId,
      controller,
      challengeId: undefined as string | undefined,
      verified: false,
      cancelledSent: false,
      adapter: managementAdapter,
    };
    activeOp = op;
    return {
      opId,
      controller,
      op,
      isCurrent: () =>
        !disposed &&
        activeOp?.id === opId &&
        !controller.signal.aborted,
    };
  }

  function clearActiveOp(opId: number): void {
    if (activeOp?.id === opId) {
      activeOp = null;
    }
  }

  function handleSessionOrAccountFailure(
    error: unknown,
    isCurrent: () => boolean,
    nativeCreated = false,
  ): boolean {
    if (!isCurrent()) return false;

    if (error instanceof PasskeyReauthRequiredError) {
      return false;
    }

    if (
      error instanceof PasskeyProblem &&
      (error.code === "SESSION_UNCONFIRMED" ||
        error.code === "ADMIN_SESSION_REJECTED" ||
        error.code === "ACCOUNT_CHANGED")
    ) {
      updateSnapshot({
        state: "failed",
        message: error.message,
        errorCode: error.code,
        credentials: [],
        credentialsLoaded: false,
        recoveryPosture: null,
        pendingReauth: null,
        activeMutation: null,
      });
      return true;
    }

    const mapped = mapPasskeyError(error, false);
    const message =
      nativeCreated && mapped.state === "failed"
        ? error instanceof PasskeyProblem
          ? `${mapped.message} Enrollment was not completed, and the credential on your device was not automatically removed.`
          : "Your browser created a passkey, but SHIORI could not confirm registration on your account. Enrollment was not completed, and the credential on your device was not automatically removed."
        : mapped.message;

    updateSnapshot({
      state: mapped.state,
      message,
      errorCode: mapped.code,
      activeMutation: null,
    });
    return true;
  }

  async function refreshInventoryInternal(
    authAdapter: AuthAdapter,
    managementAdapter: PasskeyManagementAdapter,
    expectedUserId: string,
    signal: AbortSignal,
    isCurrent: () => boolean,
  ): Promise<PasskeyCredentialInventory | null> {
    await assertMemberSession(authAdapter, expectedUserId, signal);
    if (!isCurrent()) return null;

    const rawInventory = await managementAdapter.listCredentials(
      expectedUserId,
      signal,
    );
    if (!isCurrent()) return null;

    const inventory = sanitizeInventory(rawInventory, expectedUserId);
    await assertMemberSession(authAdapter, expectedUserId, signal);
    if (!isCurrent()) return null;

    return inventory;
  }

  async function loadCredentials(): Promise<boolean> {
    if (disposed || activeOp !== null || preview) return false;

    const authAdapter = resolveAuthAdapter();
    const managementAdapter = resolveManagementAdapter();
    const capability = inspectPasskeyRegistrationEnvironment(managementAdapter);

    if (!currentUserId || !authAdapter || !managementAdapter) {
      emit(computeBaseSnapshot());
      return false;
    }

    const expectedUserId = currentUserId;
    const { opId, controller, isCurrent } = startOperation(managementAdapter);

    try {
      updateSnapshot({
        state: "refreshing-credentials",
        message: "Loading your registered passkeys…",
        errorCode: null,
        capability,
        activeMutation: "load",
      });

      await assertMemberSession(authAdapter, expectedUserId, controller.signal);
      if (!isCurrent()) return false;

      if (typeof managementAdapter.isAvailable === "function") {
        const available = await managementAdapter.isAvailable(controller.signal);
        if (!isCurrent()) return false;
        if (!available) {
          serverDisabled = true;
          emit(computeBaseSnapshot());
          return false;
        }
      }

      const inventory = await refreshInventoryInternal(
        authAdapter,
        managementAdapter,
        expectedUserId,
        controller.signal,
        isCurrent,
      );
      if (!inventory || !isCurrent()) return false;

      if (inventory.reauthenticationRequired) {
        updateSnapshot({
          state: "reauthentication-required",
          message:
            "Verify your identity again to continue managing passkeys.",
          errorCode: "REAUTH_REQUIRED",
          credentials: inventory.credentials,
          credentialsLoaded: true,
          recoveryPosture: inventory.recoveryPosture ?? null,
          pendingReauth: {
            methods: ["password"],
            action: { kind: "refresh" },
          },
          activeMutation: null,
        });
        return true;
      }

      const nextState: PasskeyEnrollmentState =
        capability.environmentKnown && !capability.supported
          ? "unsupported"
          : "idle";
      updateSnapshot({
        state: nextState,
        message:
          nextState === "unsupported"
            ? unsupportedMessage(capability)
            : "Manage passkeys connected to your SHIORI account.",
        errorCode:
          nextState === "unsupported"
            ? capability.reason === "insecure-context"
              ? "INSECURE_CONTEXT"
              : "UNSUPPORTED"
            : null,
        credentials: inventory.credentials,
        credentialsLoaded: true,
        recoveryPosture: inventory.recoveryPosture ?? null,
        pendingReauth: null,
        activeMutation: null,
      });
      return true;
    } catch (error) {
      if (!isCurrent()) return false;
      if (error instanceof PasskeyReauthRequiredError) {
        updateSnapshot({
          state: "reauthentication-required",
          message: error.message,
          errorCode: "REAUTH_REQUIRED",
          pendingReauth: {
            ...(error.challengeId ? { challengeId: error.challengeId } : {}),
            methods: error.methods,
            action: { kind: "refresh" },
          },
          activeMutation: null,
        });
        return false;
      }
      handleSessionOrAccountFailure(error, isCurrent);
      return false;
    } finally {
      clearActiveOp(opId);
    }
  }

  async function enroll(labelInput?: string): Promise<boolean> {
    if (disposed || activeOp !== null || preview) return false;

    const authAdapter = resolveAuthAdapter();
    const managementAdapter = resolveManagementAdapter();
    const capability = inspectPasskeyRegistrationEnvironment(managementAdapter);

    if (!capability.supported) {
      updateSnapshot({
        state: "unsupported",
        message: unsupportedMessage(capability),
        errorCode:
          capability.reason === "insecure-context"
            ? "INSECURE_CONTEXT"
            : "UNSUPPORTED",
        capability,
      });
      return false;
    }

    if (!currentUserId || !authAdapter || !managementAdapter || serverDisabled) {
      emit(computeBaseSnapshot());
      return false;
    }

    let sanitizedLabel: string | undefined;
    try {
      sanitizedLabel = validateCredentialLabel(labelInput, false);
    } catch (err) {
      const mapped = mapPasskeyError(err, false);
      updateSnapshot({
        state: "failed",
        message: mapped.message,
        errorCode: mapped.code,
      });
      return false;
    }

    const nav = getNavigatorRef();
    if (!nav?.credentials?.create) {
      updateSnapshot({
        state: "unsupported",
        message: unsupportedMessage({
          ...capability,
          credentialsCreate: false,
          supported: false,
          reason: "unsupported-browser",
        }),
        errorCode: "UNSUPPORTED",
      });
      return false;
    }

    const expectedUserId = currentUserId;
    const { opId, controller, op, isCurrent } = startOperation(managementAdapter);
    let nativeCreated = false;

    try {
      updateSnapshot({
        state: "requesting-options",
        message: "Confirming your session and preparing passkey registration…",
        errorCode: null,
        pendingReauth: null,
        activeMutation: "enroll",
      });

      await assertMemberSession(authAdapter, expectedUserId, controller.signal);
      if (!isCurrent()) return false;

      if (typeof managementAdapter.isAvailable === "function") {
        const available = await managementAdapter.isAvailable(controller.signal);
        if (!isCurrent()) return false;
        if (!available) {
          serverDisabled = true;
          emit(computeBaseSnapshot());
          return false;
        }
      }

      const rawEnvelope = await managementAdapter.startRegistration(
        { userId: expectedUserId },
        controller.signal,
      );
      if (!isCurrent()) {
        const lateId =
          isPlainRecord(rawEnvelope) && typeof rawEnvelope.challengeId === "string"
            ? rawEnvelope.challengeId.trim()
            : undefined;
        cancelOpChallenge(op, lateId);
        return false;
      }

      const envelope = normalizeCreationOptionsEnvelope(rawEnvelope);
      if (envelope.challengeId) {
        op.challengeId = envelope.challengeId;
      }

      const publicKey = parseCreationOptionsFromJSON(envelope.publicKey);
      if (!isCurrent()) {
        cancelOpChallenge(op);
        return false;
      }

      updateSnapshot({
        state: "awaiting-native",
        message: "Follow your browser or device prompt to create a passkey…",
        errorCode: null,
        activeMutation: "enroll",
      });

      const created = await nav.credentials.create({
        publicKey,
        signal: controller.signal,
      });
      if (!isCurrent()) {
        cancelOpChallenge(op);
        return false;
      }

      const serialized = serializeRegistrationCredential(created);
      nativeCreated = true;
      if (!isCurrent()) {
        cancelOpChallenge(op);
        return false;
      }

      updateSnapshot({
        state: "verifying-registration",
        message: "Verifying and saving your passkey with SHIORI…",
        errorCode: null,
        activeMutation: "enroll",
      });

      await assertMemberSession(authAdapter, expectedUserId, controller.signal);
      if (!isCurrent()) {
        cancelOpChallenge(op);
        return false;
      }

      await managementAdapter.finishRegistration(
        {
          userId: expectedUserId,
          credential: serialized,
          ...(sanitizedLabel !== undefined ? { label: sanitizedLabel } : {}),
          ...(op.challengeId !== undefined ? { challengeId: op.challengeId } : {}),
        },
        controller.signal,
      );
      op.verified = true;

      if (!isCurrent()) return false;

      updateSnapshot({
        state: "refreshing-credentials",
        message: "Refreshing your registered passkeys…",
        errorCode: null,
        activeMutation: "enroll",
      });

      const inventory = await refreshInventoryInternal(
        authAdapter,
        managementAdapter,
        expectedUserId,
        controller.signal,
        isCurrent,
      );
      if (!inventory || !isCurrent()) return false;

      updateSnapshot({
        state: "completed",
        message: "Passkey added to your SHIORI account.",
        errorCode: null,
        credentials: inventory.credentials,
        credentialsLoaded: true,
        recoveryPosture: inventory.recoveryPosture ?? null,
        pendingReauth: null,
        activeMutation: null,
      });
      return true;
    } catch (error) {
      if (!isCurrent()) {
        cancelOpChallenge(op);
        return false;
      }

      cancelOpChallenge(op);

      if (error instanceof PasskeyReauthRequiredError) {
        updateSnapshot({
          state: "reauthentication-required",
          message: error.message,
          errorCode: "REAUTH_REQUIRED",
          pendingReauth: {
            ...(error.challengeId ? { challengeId: error.challengeId } : {}),
            methods: error.methods,
            action: {
              kind: "enroll",
              ...(sanitizedLabel !== undefined ? { label: sanitizedLabel } : {}),
            },
          },
          activeMutation: null,
        });
        return false;
      }

      handleSessionOrAccountFailure(error, isCurrent, nativeCreated);
      return false;
    } finally {
      clearActiveOp(opId);
    }
  }

  async function renameCredential(
    credentialId: string,
    labelInput: string,
  ): Promise<boolean> {
    if (disposed || activeOp !== null || preview) return false;

    const authAdapter = resolveAuthAdapter();
    const managementAdapter = resolveManagementAdapter();
    if (!currentUserId || !authAdapter || !managementAdapter || serverDisabled) {
      emit(computeBaseSnapshot());
      return false;
    }

    let label: string;
    try {
      const checked = validateCredentialLabel(labelInput, true);
      if (!checked) {
        throw new PasskeyProblem(
          "INVALID_LABEL",
          "Enter a passkey name before saving.",
        );
      }
      label = checked;
    } catch (err) {
      const mapped = mapPasskeyError(err, false);
      updateSnapshot({
        state: "failed",
        message: mapped.message,
        errorCode: mapped.code,
      });
      return false;
    }

    const expectedUserId = currentUserId;
    const { opId, controller, isCurrent } = startOperation(managementAdapter);

    try {
      updateSnapshot({
        state: "verifying-registration",
        message: "Updating passkey name…",
        errorCode: null,
        pendingReauth: null,
        activeMutation: "rename",
      });

      await assertMemberSession(authAdapter, expectedUserId, controller.signal);
      if (!isCurrent()) return false;

      await managementAdapter.renameCredential(
        { userId: expectedUserId, credentialId, label },
        controller.signal,
      );
      if (!isCurrent()) return false;

      updateSnapshot({
        state: "refreshing-credentials",
        message: "Refreshing your registered passkeys…",
        errorCode: null,
        activeMutation: "rename",
      });

      const inventory = await refreshInventoryInternal(
        authAdapter,
        managementAdapter,
        expectedUserId,
        controller.signal,
        isCurrent,
      );
      if (!inventory || !isCurrent()) return false;

      updateSnapshot({
        state: "completed",
        message: "Passkey name updated.",
        errorCode: null,
        credentials: inventory.credentials,
        credentialsLoaded: true,
        recoveryPosture: inventory.recoveryPosture ?? null,
        pendingReauth: null,
        activeMutation: null,
      });
      return true;
    } catch (error) {
      if (!isCurrent()) return false;
      if (error instanceof PasskeyReauthRequiredError) {
        updateSnapshot({
          state: "reauthentication-required",
          message: error.message,
          errorCode: "REAUTH_REQUIRED",
          pendingReauth: {
            ...(error.challengeId ? { challengeId: error.challengeId } : {}),
            methods: error.methods,
            action: { kind: "rename", credentialId, label },
          },
          activeMutation: null,
        });
        return false;
      }
      handleSessionOrAccountFailure(error, isCurrent);
      return false;
    } finally {
      clearActiveOp(opId);
    }
  }

  async function revokeCredential(credentialId: string): Promise<boolean> {
    if (disposed || activeOp !== null || preview) return false;

    const authAdapter = resolveAuthAdapter();
    const managementAdapter = resolveManagementAdapter();
    if (!currentUserId || !authAdapter || !managementAdapter || serverDisabled) {
      emit(computeBaseSnapshot());
      return false;
    }

    const expectedUserId = currentUserId;
    const { opId, controller, isCurrent } = startOperation(managementAdapter);

    try {
      updateSnapshot({
        state: "verifying-registration",
        message: "Removing passkey from your SHIORI account…",
        errorCode: null,
        pendingReauth: null,
        activeMutation: "revoke",
      });

      await assertMemberSession(authAdapter, expectedUserId, controller.signal);
      if (!isCurrent()) return false;

      await managementAdapter.revokeCredential(
        { userId: expectedUserId, credentialId },
        controller.signal,
      );
      if (!isCurrent()) return false;

      updateSnapshot({
        state: "refreshing-credentials",
        message: "Refreshing your registered passkeys…",
        errorCode: null,
        activeMutation: "revoke",
      });

      const inventory = await refreshInventoryInternal(
        authAdapter,
        managementAdapter,
        expectedUserId,
        controller.signal,
        isCurrent,
      );
      if (!inventory || !isCurrent()) return false;

      updateSnapshot({
        state: "completed",
        message:
          "Passkey removed from your SHIORI account. It may still exist on your device or password manager.",
        errorCode: null,
        credentials: inventory.credentials,
        credentialsLoaded: true,
        recoveryPosture: inventory.recoveryPosture ?? null,
        pendingReauth: null,
        activeMutation: null,
      });
      return true;
    } catch (error) {
      if (!isCurrent()) return false;
      if (error instanceof PasskeyReauthRequiredError) {
        updateSnapshot({
          state: "reauthentication-required",
          message: error.message,
          errorCode: "REAUTH_REQUIRED",
          pendingReauth: {
            ...(error.challengeId ? { challengeId: error.challengeId } : {}),
            methods: error.methods,
            action: { kind: "revoke", credentialId },
          },
          activeMutation: null,
        });
        return false;
      }
      handleSessionOrAccountFailure(error, isCurrent);
      return false;
    } finally {
      clearActiveOp(opId);
    }
  }

  async function resumePendingAction(
    pending: PendingPrivilegedAction,
  ): Promise<boolean> {
    switch (pending.kind) {
      case "enroll":
        return enroll(pending.label);
      case "rename":
        return renameCredential(pending.credentialId, pending.label);
      case "revoke":
        return revokeCredential(pending.credentialId);
      case "refresh":
        return loadCredentials();
    }
  }

  async function submitReauth(
    kind: "password" | "passkey",
    password?: string,
  ): Promise<boolean> {
    if (disposed || activeOp !== null || preview || !snapshot.pendingReauth) {
      return false;
    }

    const authAdapter = resolveAuthAdapter();
    const managementAdapter = resolveManagementAdapter();
    if (!currentUserId || !authAdapter || !managementAdapter || serverDisabled) {
      emit(computeBaseSnapshot());
      return false;
    }

    if (kind === "password") {
      if (typeof password !== "string" || !password) {
        updateSnapshot({
          state: "reauthentication-required",
          message: "Enter your password to verify your identity.",
          errorCode: "REAUTH_REQUIRED",
        });
        return false;
      }
      if (typeof managementAdapter.reauthenticateWithPassword !== "function") {
        updateSnapshot({
          state: "failed",
          message:
            "Password step-up verification is unavailable. Sign in again to continue.",
          errorCode: "UNAVAILABLE",
          pendingReauth: null,
        });
        return false;
      }
    } else if (
      typeof managementAdapter.reauthenticateWithPasskey !== "function"
    ) {
      updateSnapshot({
        state: "failed",
        message:
          "Passkey step-up verification is unavailable. Sign in again to continue.",
        errorCode: "UNAVAILABLE",
        pendingReauth: null,
      });
      return false;
    }

    const expectedUserId = currentUserId;
    const pending = snapshot.pendingReauth;
    const { opId, controller, isCurrent } = startOperation(managementAdapter);

    try {
      updateSnapshot({
        state: "verifying-registration",
        message: "Confirming your recent authentication…",
        errorCode: null,
        activeMutation: "reauth",
      });

      await assertMemberSession(authAdapter, expectedUserId, controller.signal);
      if (!isCurrent()) return false;

      if (kind === "password") {
        await managementAdapter.reauthenticateWithPassword!(
          {
            userId: expectedUserId,
            password: password!,
            ...(pending.challengeId ? { challengeId: pending.challengeId } : {}),
          },
          controller.signal,
        );
      } else {
        await managementAdapter.reauthenticateWithPasskey!(
          {
            userId: expectedUserId,
            ...(pending.challengeId ? { challengeId: pending.challengeId } : {}),
          },
          controller.signal,
        );
      }

      if (!isCurrent()) return false;

      await assertMemberSession(authAdapter, expectedUserId, controller.signal);
      if (!isCurrent()) return false;

      activeOp = null;
      return await resumePendingAction(pending.action);
    } catch (error) {
      if (!isCurrent()) return false;
      if (error instanceof PasskeyReauthRequiredError) {
        updateSnapshot({
          state: "reauthentication-required",
          message: error.message,
          errorCode: "REAUTH_REQUIRED",
          pendingReauth: {
            ...(error.challengeId ? { challengeId: error.challengeId } : {}),
            methods: error.methods,
            action: pending.action,
          },
          activeMutation: null,
        });
        return false;
      }
      if (
        error instanceof PasskeyProblem &&
        (error.code === "SESSION_UNCONFIRMED" ||
          error.code === "ADMIN_SESSION_REJECTED" ||
          error.code === "ACCOUNT_CHANGED")
      ) {
        handleSessionOrAccountFailure(error, isCurrent);
        return false;
      }
      const mapped = mapPasskeyError(error, false);
      updateSnapshot({
        state: "reauthentication-required",
        message: mapped.message,
        errorCode: mapped.code,
        pendingReauth: {
          ...(pending.challengeId ? { challengeId: pending.challengeId } : {}),
          methods: pending.methods,
          action: pending.action,
        },
        activeMutation: null,
      });
      return false;
    } finally {
      clearActiveOp(opId);
    }
  }

  function cancelReauth(): void {
    latestOpId++;
    if (activeOp) {
      const op = activeOp;
      activeOp = null;
      op.controller.abort();
      cancelOpChallenge(op);
    }
    if (disposed) return;
    const capability = inspectPasskeyRegistrationEnvironment(
      resolveManagementAdapter(),
    );
    updateSnapshot({
      state: capability.supported ? "idle" : "unsupported",
      message: "Verification cancelled. Your passkeys were not changed.",
      errorCode: null,
      pendingReauth: null,
      activeMutation: null,
    });
  }

  function cancel(): void {
    latestOpId++;
    if (activeOp) {
      const op = activeOp;
      activeOp = null;
      op.controller.abort();
      cancelOpChallenge(op);
      if (!disposed) {
        updateSnapshot({
          state: "cancelled",
          message: "Passkey operation cancelled.",
          errorCode: "ABORTED",
          activeMutation: null,
        });
      }
    }
  }

  function setUserId(nextUserId: string | null): void {
    const normalized = nextUserId?.trim() ? nextUserId.trim() : null;
    if (normalized === currentUserId) return;
    latestOpId++;
    if (activeOp) {
      const op = activeOp;
      activeOp = null;
      op.controller.abort();
      cancelOpChallenge(op);
    }
    currentUserId = normalized;
    serverDisabled = false;
    if (!disposed) {
      emit(computeBaseSnapshot());
    }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    latestOpId++;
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
    setUserId,
    loadCredentials,
    enroll,
    renameCredential,
    revokeCredential,
    submitPasswordReauth: (password) => submitReauth("password", password),
    submitPasskeyReauth: () => submitReauth("passkey"),
    cancelReauth,
    cancel,
    dispose,
  };
}
