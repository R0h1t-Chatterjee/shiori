import { afterEach, describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { AppContext } from "../src/features/app/AppContext";
import { PasskeyManagementSection } from "../src/features/app/PasskeyManagementSection";
import {
  configureAppAccountAdapter,
  configurePasskeyManagementAdapter,
} from "../src/features/app/app.services";
import UtilityOverlay from "../src/features/app/UtilityOverlay";
import { configureAuthAdapter } from "../src/features/auth/auth.service";
import type { AuthAdapter, ServerSession } from "../src/features/auth/auth.types";
import { encodeBase64url, PasskeyProblem } from "../src/features/auth/passkey";
import {
  createPasskeyManagementController,
  inspectPasskeyRegistrationEnvironment,
  parseCreationOptionsFromJSON,
  PasskeyReauthRequiredError,
  serializeRegistrationCredential,
  type PasskeyCredentialSummary,
  type PasskeyEnrollmentState,
  type PasskeyManagementAdapter,
  type WebAuthnCreationOptionsJSON,
} from "../src/features/auth/passkeyManagement";

const VALID_CHALLENGE = encodeBase64url(
  new Uint8Array(32).map((_, index) => (index * 13 + 3) & 0xff),
);
const VALID_USER_HANDLE = encodeBase64url(
  new Uint8Array(16).map((_, index) => (index + 21) & 0xff),
);
const VALID_CRED_ID = encodeBase64url(new Uint8Array([9, 8, 7, 6, 5, 4, 3, 2]));
const VALID_RP_ID = "shiori.cinema-labs.workers.dev";

function defer<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

class FakeRegistrationCredential {
  readonly id: string;
  readonly rawId: ArrayBuffer;
  readonly type = "public-key" as const;
  readonly authenticatorAttachment: string | null;
  readonly response: {
    attestationObject: ArrayBuffer;
    clientDataJSON: ArrayBuffer;
    getTransports: () => string[];
  };
  private readonly extensions: AuthenticationExtensionsClientOutputs;

  constructor(options?: {
    id?: string;
    rawId?: ArrayBuffer;
    authenticatorAttachment?: string | null;
    transports?: string[];
    extensions?: AuthenticationExtensionsClientOutputs;
    withToJSON?: boolean;
  }) {
    this.id = options?.id ?? VALID_CRED_ID;
    this.rawId = options?.rawId ?? new Uint8Array([9, 8, 7, 6, 5, 4, 3, 2]).buffer;
    this.authenticatorAttachment = options?.authenticatorAttachment ?? "platform";
    const transports = options?.transports ?? ["internal", "hybrid"];
    this.response = {
      attestationObject: new Uint8Array([1, 2, 3, 4, 5, 6]).buffer,
      clientDataJSON: new TextEncoder().encode(
        '{"type":"webauthn.create","challenge":"test","origin":"https://shiori.cinema-labs.workers.dev"}',
      ).buffer,
      getTransports: () => transports,
    };
    this.extensions = options?.extensions ?? { credProps: { rk: true } } as AuthenticationExtensionsClientOutputs;

    if (options?.withToJSON !== false) {
      this.toJSON = () => ({
        id: this.id,
        rawId: encodeBase64url(this.rawId),
        type: this.type,
        authenticatorAttachment: this.authenticatorAttachment,
        response: {
          attestationObject: encodeBase64url(this.response.attestationObject),
          clientDataJSON: encodeBase64url(this.response.clientDataJSON),
          transports,
        },
        clientExtensionResults: this.extensions,
      });
    }
  }

  toJSON?: () => unknown;

  getClientExtensionResults(): AuthenticationExtensionsClientOutputs {
    return this.extensions;
  }
}

function validCreationOptions(
  overrides: Partial<WebAuthnCreationOptionsJSON> = {},
): WebAuthnCreationOptionsJSON {
  return {
    challenge: VALID_CHALLENGE,
    rp: { id: VALID_RP_ID, name: "SHIORI" },
    user: {
      id: VALID_USER_HANDLE,
      name: "member@example.com",
      displayName: "Cinema Member",
    },
    pubKeyCredParams: [
      { type: "public-key", alg: -7 },
      { type: "public-key", alg: -257 },
    ],
    excludeCredentials: [{ type: "public-key", id: VALID_CRED_ID, transports: ["internal"] }],
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "required",
    },
    attestation: "none",
    timeout: 300000,
    ...overrides,
  };
}

function makeAuthAdapter(
  getSession: (signal: AbortSignal) => Promise<ServerSession | null>,
): AuthAdapter {
  return {
    getServerSession: getSession,
    memberSignIn: async () => {},
    register: async () => {},
    requestPasswordReset: async () => {},
    readResetContext: () => null,
    resetPassword: async () => {},
    beginGoogle: async () => {},
    adminSignIn: async () => ({ next: "session" }),
    destinations: {
      memberOnboarding: "/onboarding",
      memberDashboard: "/app/home",
      adminDashboard: "/admin/control-room",
    },
    termsUrl: "/terms",
  };
}

const savedGlobals = new Map<string, PropertyDescriptor | undefined>();
function setGlobal(name: string, value: unknown) {
  if (!savedGlobals.has(name)) {
    savedGlobals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  }
  if (value === undefined) {
    Reflect.deleteProperty(globalThis, name);
  } else {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      writable: true,
      value,
    });
  }
}

function createRegCredential(
  options?: ConstructorParameters<typeof FakeRegistrationCredential>[0],
) {
  const Ctor =
    typeof window !== "undefined" && typeof window.PublicKeyCredential === "function"
      ? (window.PublicKeyCredential as unknown as typeof FakeRegistrationCredential)
      : FakeRegistrationCredential;
  return new Ctor(options);
}

function setupBrowserEnv(options?: {
  isSecureContext?: boolean;
  hasPublicKeyCredential?: boolean;
  hasCredentialsCreate?: boolean;
  createCredential?: (req?: CredentialCreationOptions) => Promise<unknown>;
  parseCreationOptionsFromJSON?: (
    json: PublicKeyCredentialCreationOptionsJSON,
  ) => PublicKeyCredentialCreationOptions;
  isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean>;
}) {
  let pkc: any = undefined;
  if (options?.hasPublicKeyCredential !== false) {
    pkc = class extends FakeRegistrationCredential {};
    if (options?.parseCreationOptionsFromJSON) {
      pkc.parseCreationOptionsFromJSON = options.parseCreationOptionsFromJSON;
    }
    if (options?.isUserVerifyingPlatformAuthenticatorAvailable) {
      pkc.isUserVerifyingPlatformAuthenticatorAvailable =
        options.isUserVerifyingPlatformAuthenticatorAvailable;
    }
  }

  const nav =
    options?.hasCredentialsCreate === false
      ? { credentials: { get: async () => null } }
      : {
          credentials: {
            get: async () => null,
            create:
              options?.createCredential ??
              (async () => createRegCredential()),
          },
        };

  setGlobal("PublicKeyCredential", pkc);
  setGlobal("navigator", nav);
  setGlobal("window", {
    isSecureContext: options?.isSecureContext ?? true,
    PublicKeyCredential: pkc,
    navigator: nav,
    location: {
      origin: "https://shiori.cinema-labs.workers.dev",
      href: "https://shiori.cinema-labs.workers.dev/app/home",
    },
  });
}

afterEach(() => {
  configureAuthAdapter(null);
  configureAppAccountAdapter(null);
  configurePasskeyManagementAdapter(null);
  for (const [name, descriptor] of savedGlobals.entries()) {
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor);
    } else {
      Reflect.deleteProperty(globalThis, name);
    }
  }
  savedGlobals.clear();
});

describe("R04 registration capability, options validation, and serialization", () => {
  test("capability detection honors secure context, native create, and platform-authenticator independence", () => {
    setupBrowserEnv({ isSecureContext: false });
    expect(inspectPasskeyRegistrationEnvironment(null)).toMatchObject({
      supported: false,
      reason: "insecure-context",
    });

    setupBrowserEnv({ isSecureContext: true, hasCredentialsCreate: false });
    expect(inspectPasskeyRegistrationEnvironment(null)).toMatchObject({
      supported: false,
      credentialsCreate: false,
      reason: "unsupported-browser",
    });

    setupBrowserEnv({
      isSecureContext: true,
      isUserVerifyingPlatformAuthenticatorAvailable: async () => false,
    });
    expect(inspectPasskeyRegistrationEnvironment(null)).toMatchObject({
      supported: true,
      credentialsCreate: true,
      reason: "available",
    });
  });

  test("rejects malformed registration options safely before native create", () => {
    setupBrowserEnv();
    const invalid: unknown[] = [
      null,
      [],
      {},
      validCreationOptions({ challenge: "" }),
      validCreationOptions({ challenge: `${VALID_CHALLENGE}=` }), // padded base64url
      validCreationOptions({ challenge: encodeBase64url(new Uint8Array(8)) }), // < 16 bytes
      validCreationOptions({ rp: { name: "" } }),
      validCreationOptions({ rp: { name: "SHIORI", id: "https://shiori.cinema-labs.workers.dev" } }),
      validCreationOptions({ user: { id: "", name: "a", displayName: "A" } }),
      validCreationOptions({
        user: {
          id: encodeBase64url(new Uint8Array(65)), // > 64 bytes
          name: "a",
          displayName: "A",
        },
      }),
      validCreationOptions({ user: { id: VALID_USER_HANDLE, name: "", displayName: "A" } }),
      validCreationOptions({ pubKeyCredParams: [] }),
      validCreationOptions({ pubKeyCredParams: [{ type: "public-key", alg: 1.5 }] }),
      validCreationOptions({ excludeCredentials: [{ type: "password" as any, id: VALID_CRED_ID }] }),
      validCreationOptions({ attestation: "invalid" as any }),
      validCreationOptions({
        authenticatorSelection: { residentKey: "mandatory" as any },
      }),
      validCreationOptions({ timeout: 0 }),
    ];

    for (const candidate of invalid) {
      expect(() => parseCreationOptionsFromJSON(candidate)).toThrow(PasskeyProblem);
    }
  });

  test("feature-detects native parseCreationOptionsFromJSON and falls back to base64url decoding", () => {
    let nativeCalls = 0;
    setupBrowserEnv({
      parseCreationOptionsFromJSON: (json) => {
        nativeCalls++;
        return {
          challenge: new Uint8Array(32).buffer,
          rp: json.rp,
          user: {
            id: new Uint8Array(16).buffer,
            name: json.user.name,
            displayName: json.user.displayName,
          },
          pubKeyCredParams: json.pubKeyCredParams,
        };
      },
    });
    const nativeParsed = parseCreationOptionsFromJSON(validCreationOptions());
    expect(nativeCalls).toBe(1);
    expect(nativeParsed.rp.name).toBe("SHIORI");

    // Fallback path when native parseCreationOptionsFromJSON is absent
    setupBrowserEnv();
    const fallback = parseCreationOptionsFromJSON(validCreationOptions());
    expect((fallback.challenge as ArrayBuffer).byteLength).toBe(32);
    expect((fallback.user.id as ArrayBuffer).byteLength).toBe(16);
    expect(fallback.excludeCredentials).toHaveLength(1);
    expect(fallback.authenticatorSelection).toEqual({
      residentKey: "required",
      userVerification: "required",
    });
    expect(fallback.attestation).toBe("none");
  });

  test("serializes registration credentials via native toJSON and manual fallback, rejecting assertions/null", () => {
    setupBrowserEnv();
    const nativeCred = createRegCredential({
      withToJSON: true,
      transports: ["internal", "hybrid"],
    });
    const serializedNative = serializeRegistrationCredential(nativeCred);
    expect(serializedNative.type).toBe("public-key");
    expect(serializedNative.response.transports).toEqual(["internal", "hybrid"]);
    expect(serializedNative.response.attestationObject).not.toContain("=");
    expect(serializedNative.response.clientDataJSON).not.toContain("=");

    const fallbackCred = createRegCredential({
      withToJSON: false,
      transports: ["usb"],
      authenticatorAttachment: "cross-platform",
    });
    const serializedFallback = serializeRegistrationCredential(fallbackCred);
    expect(serializedFallback.authenticatorAttachment).toBe("cross-platform");
    expect(serializedFallback.response.transports).toEqual(["usb"]);
    expect(serializedFallback.response.attestationObject).toBe(
      encodeBase64url(fallbackCred.response.attestationObject),
    );

    const assertionLike = createRegCredential({ withToJSON: false });
    (assertionLike.response as any).signature = new Uint8Array([1, 2]).buffer;
    expect(() => serializeRegistrationCredential(assertionLike)).toThrow(
      PasskeyProblem,
    );
    expect(() => serializeRegistrationCredential(null)).toThrow(PasskeyProblem);
  });
});

describe("R04 enrollment and credential-management controller lifecycle", () => {
  test("rejects unauthenticated, administrative, unconfigured, and unsupported environments", async () => {
    let startCalls = 0;
    let createCalls = 0;
    setupBrowserEnv({
      createCredential: async () => {
        createCalls++;
        return createRegCredential();
      },
    });

    const adapter: PasskeyManagementAdapter = {
      listCredentials: async () => ({ userId: "m1", credentials: [] }),
      startRegistration: async () => {
        startCalls++;
        return validCreationOptions();
      },
      finishRegistration: async () => {},
      renameCredential: async () => {},
      revokeCredential: async () => {},
    };

    // 1. Unconfigured adapter
    const unconfigured = createPasskeyManagementController({
      userId: "m1",
      getAuthAdapter: () => makeAuthAdapter(async () => ({ kind: "member", userId: "m1", onboardingComplete: true })),
      getManagementAdapter: () => null,
    });
    expect(unconfigured.getSnapshot().state).toBe("unavailable");
    expect(await unconfigured.enroll("Laptop")).toBe(false);
    expect(createCalls).toBe(0);
    unconfigured.dispose();

    // 2. Unauthenticated session (getServerSession -> null)
    let invalidated = 0;
    const unauth = createPasskeyManagementController({
      userId: "m1",
      getAuthAdapter: () => makeAuthAdapter(async () => null),
      getManagementAdapter: () => adapter,
      onSessionInvalidated: () => invalidated++,
    });
    expect(await unauth.enroll("Laptop")).toBe(false);
    expect(unauth.getSnapshot().state).toBe("failed");
    expect(invalidated).toBe(1);
    expect(startCalls).toBe(0);
    expect(createCalls).toBe(0);
    unauth.dispose();

    // 3. Administrative session rejected
    const adminRejected = createPasskeyManagementController({
      userId: "m1",
      getAuthAdapter: () => makeAuthAdapter(async () => ({ kind: "admin", userId: "SA@Admin1" })),
      getManagementAdapter: () => adapter,
      onSessionInvalidated: () => invalidated++,
    });
    expect(await adminRejected.enroll("Laptop")).toBe(false);
    expect(adminRejected.getSnapshot().errorCode).toBe("ADMIN_SESSION_REJECTED");
    expect(startCalls).toBe(0);
    expect(createCalls).toBe(0);
    adminRejected.dispose();

    // 4. Unsupported browser
    setupBrowserEnv({ hasCredentialsCreate: false });
    const unsupported = createPasskeyManagementController({
      userId: "m1",
      getAuthAdapter: () => makeAuthAdapter(async () => ({ kind: "member", userId: "m1", onboardingComplete: true })),
      getManagementAdapter: () => adapter,
    });
    expect(unsupported.getSnapshot().state).toBe("unsupported");
    expect(await unsupported.enroll("Laptop")).toBe(false);
    expect(startCalls).toBe(0);
    expect(createCalls).toBe(0);
    unsupported.dispose();
  });

  test("successful enrollment runs full sequence and refreshes authoritative list", async () => {
    setupBrowserEnv();
    const states: PasskeyEnrollmentState[] = [];
    let credentials: PasskeyCredentialSummary[] = [];
    let finishPayload: unknown = null;

    const adapter: PasskeyManagementAdapter = {
      listCredentials: async (userId) => ({
        userId,
        credentials,
        recoveryPosture: { hasPassword: true, canRevokeLastPasskey: true },
      }),
      startRegistration: async () => ({
        challengeId: "reg-ch-1",
        publicKey: validCreationOptions(),
      }),
      finishRegistration: async (input) => {
        finishPayload = input;
        const created: PasskeyCredentialSummary = {
          id: input.credential.id,
          label: input.label || "Passkey",
          createdAt: "2026-12-13T08:00:00Z",
          lastUsedAt: null,
          backedUp: true,
        };
        credentials = [created];
        return created;
      },
      renameCredential: async () => {},
      revokeCredential: async () => {},
    };

    const controller = createPasskeyManagementController({
      userId: "member-1",
      getAuthAdapter: () => makeAuthAdapter(async () => ({ kind: "member", userId: "member-1", onboardingComplete: true })),
      getManagementAdapter: () => adapter,
    });
    controller.subscribe((s) => states.push(s.state));

    expect(await controller.enroll("Work Laptop")).toBe(true);
    expect(states).toEqual([
      "requesting-options",
      "awaiting-native",
      "verifying-registration",
      "refreshing-credentials",
      "completed",
    ]);
    expect((finishPayload as any).challengeId).toBe("reg-ch-1");
    expect((finishPayload as any).label).toBe("Work Laptop");
    expect(controller.getSnapshot().credentials).toEqual([
      {
        id: VALID_CRED_ID,
        label: "Work Laptop",
        createdAt: "2026-12-13T08:00:00Z",
        lastUsedAt: null,
        backedUp: true,
      },
    ]);
    controller.dispose();
  });

  test("handles native cancellation and server verification failure after native creation honestly", async () => {
    const cancelledChallenges: string[] = [];
    let finishCalls = 0;

    setupBrowserEnv({
      createCredential: async () => {
        throw new DOMException("User cancelled", "NotAllowedError");
      },
    });
    const cancelAdapter: PasskeyManagementAdapter = {
      listCredentials: async (userId) => ({ userId, credentials: [] }),
      startRegistration: async () => ({
        challengeId: "ch-cancel-1",
        publicKey: validCreationOptions(),
      }),
      finishRegistration: async () => {
        finishCalls++;
      },
      cancelRegistration: async (id) => {
        cancelledChallenges.push(id);
      },
      renameCredential: async () => {},
      revokeCredential: async () => {},
    };

    const cancelController = createPasskeyManagementController({
      userId: "m1",
      getAuthAdapter: () => makeAuthAdapter(async () => ({ kind: "member", userId: "m1", onboardingComplete: true })),
      getManagementAdapter: () => cancelAdapter,
    });
    expect(await cancelController.enroll()).toBe(false);
    expect(cancelController.getSnapshot().state).toBe("cancelled");
    expect(cancelController.getSnapshot().message).toContain("timed out");
    expect(finishCalls).toBe(0);
    expect(cancelledChallenges).toEqual(["ch-cancel-1"]);
    cancelController.dispose();

    // Server verification fails AFTER native credential creation succeeds
    setupBrowserEnv();
    const failAfterCreateAdapter: PasskeyManagementAdapter = {
      listCredentials: async (userId) => ({ userId, credentials: [] }),
      startRegistration: async () => validCreationOptions(),
      finishRegistration: async () => {
        throw new PasskeyProblem("VERIFICATION_FAILED", "Attestation could not be verified.");
      },
      renameCredential: async () => {},
      revokeCredential: async () => {},
    };

    const failController = createPasskeyManagementController({
      userId: "m1",
      getAuthAdapter: () => makeAuthAdapter(async () => ({ kind: "member", userId: "m1", onboardingComplete: true })),
      getManagementAdapter: () => failAfterCreateAdapter,
    });
    expect(await failController.enroll("Laptop")).toBe(false);
    expect(failController.getSnapshot().state).toBe("failed");
    expect(failController.getSnapshot().credentials).toEqual([]);
    expect(failController.getSnapshot().message).toContain("not automatically removed");
    failController.dispose();
  });

  test("prevents duplicate enrollment, rejects stale responses, and isolates accounts on switch", async () => {
    const createDeferred = defer<FakeRegistrationCredential>();
    const startCalled = defer<void>();
    const lateStartDeferred = defer<{ challengeId: string; publicKey: WebAuthnCreationOptionsJSON }>();
    let startCalls = 0;
    let finishCalls = 0;
    const cancelledIds: string[] = [];

    setupBrowserEnv({
      createCredential: () => createDeferred.promise,
    });

    let currentSessionUser = "member-A";
    const inventories: Record<string, PasskeyCredentialSummary[]> = {
      "member-A": [
        { id: "cred-A", label: "Member A Key", createdAt: "2026-12-10T00:00:00Z" },
      ],
      "member-B": [
        { id: "cred-B", label: "Member B Key", createdAt: "2026-12-11T00:00:00Z" },
      ],
    };

    const adapter: PasskeyManagementAdapter = {
      listCredentials: async (userId) => ({
        userId,
        credentials: inventories[userId] ?? [],
      }),
      startRegistration: async () => {
        startCalls++;
        startCalled.resolve();
        if (startCalls === 2) {
          return lateStartDeferred.promise;
        }
        return {
          challengeId: `ch-${startCalls}`,
          publicKey: validCreationOptions(),
        };
      },
      finishRegistration: async () => {
        finishCalls++;
      },
      cancelRegistration: async (id) => {
        cancelledIds.push(id);
      },
      renameCredential: async () => {},
      revokeCredential: async () => {},
    };

    const controller = createPasskeyManagementController({
      userId: "member-A",
      getAuthAdapter: () =>
        makeAuthAdapter(async () => ({
          kind: "member",
          userId: currentSessionUser,
          onboardingComplete: true,
        })),
      getManagementAdapter: () => adapter,
    });

    expect(await controller.loadCredentials()).toBe(true);
    expect(controller.getSnapshot().credentials[0]!.id).toBe("cred-A");

    // Duplicate concurrent enrollment blocked immediately (even before startRegistration resolves)
    const firstEnroll = controller.enroll("First");
    const secondEnroll = controller.enroll("Second");
    expect(await secondEnroll).toBe(false);
    await startCalled.promise;
    while (controller.getSnapshot().state !== "awaiting-native") {
      await Promise.resolve();
    }
    expect(startCalls).toBe(1);

    // Switch account mid-enrollment -> immediately aborts, cancels ch-1 once, clears member-A cache
    currentSessionUser = "member-B";
    controller.setUserId("member-B");
    expect(controller.getSnapshot().credentials).toEqual([]);

    // Late resolution from member-A's native create must not call finishRegistration
    createDeferred.resolve(createRegCredential());
    expect(await firstEnroll).toBe(false);
    expect(finishCalls).toBe(0);
    expect(cancelledIds).toEqual(["ch-1"]);

    // Late startRegistration response after account switch must be cancelled and never reach native create
    const staleEnroll = controller.enroll("Late Start Key");
    while (startCalls < 2) {
      await Promise.resolve();
    }
    controller.setUserId("member-A");
    currentSessionUser = "member-A";
    lateStartDeferred.resolve({
      challengeId: "late-ch-2",
      publicKey: validCreationOptions(),
    });
    expect(await staleEnroll).toBe(false);
    expect(cancelledIds).toEqual(["ch-1", "late-ch-2"]);

    controller.setUserId("member-B");
    currentSessionUser = "member-B";
    expect(await controller.loadCredentials()).toBe(true);
    expect(controller.getSnapshot().credentials.map((c) => c.id)).toEqual(["cred-B"]);
    controller.dispose();
  });

  test("rejects mismatched inventory account, handles expired sessions, and clears cache", async () => {
    setupBrowserEnv();
    let allowSession = true;
    const adapter: PasskeyManagementAdapter = {
      listCredentials: async () => ({
        userId: "member-OTHER",
        credentials: [
          { id: "stolen", label: "Other Account Key", createdAt: "2026-12-10T00:00:00Z" },
        ],
      }),
      startRegistration: async () => validCreationOptions(),
      finishRegistration: async () => {},
      renameCredential: async () => {},
      revokeCredential: async () => {},
    };

    const controller = createPasskeyManagementController({
      userId: "member-A",
      getAuthAdapter: () =>
        makeAuthAdapter(async () =>
          allowSession
            ? { kind: "member", userId: "member-A", onboardingComplete: true }
            : null,
        ),
      getManagementAdapter: () => adapter,
    });

    expect(await controller.loadCredentials()).toBe(false);
    expect(controller.getSnapshot().errorCode).toBe("ACCOUNT_CHANGED");
    expect(controller.getSnapshot().credentials).toEqual([]);

    // Expired session during enroll fails without calling finishRegistration
    allowSession = false;
    expect(await controller.enroll("Key")).toBe(false);
    expect(controller.getSnapshot().errorCode).toBe("SESSION_UNCONFIRMED");
    controller.dispose();
  });

  test("allows removing last passkey on Google-linked account and supports passkey step-up without logging secrets", async () => {
    setupBrowserEnv();
    let reauthStepCompleted = false;
    let list: PasskeyCredentialSummary[] = [
      { id: "c-only", label: "Phone Key", createdAt: "2026-12-10T00:00:00Z" },
    ];

    const storageWrites: string[] = [];
    const loggedMessages: unknown[][] = [];
    const origLog = console.log;
    const origWarn = console.warn;
    const origError = console.error;
    console.log = (...args) => loggedMessages.push(args);
    console.warn = (...args) => loggedMessages.push(args);
    console.error = (...args) => loggedMessages.push(args);

    (globalThis as any).localStorage = {
      setItem: (k: string) => storageWrites.push(k),
      getItem: () => null,
      removeItem: () => {},
    };
    (globalThis as any).sessionStorage = {
      setItem: (k: string) => storageWrites.push(k),
      getItem: () => null,
      removeItem: () => {},
    };

    try {
      const adapter: PasskeyManagementAdapter = {
        listCredentials: async (userId) => ({
          userId,
          credentials: list,
          recoveryPosture: {
            hasPassword: false,
            hasGoogle: true,
            canRevokeLastPasskey: true,
          },
        }),
        startRegistration: async () => validCreationOptions(),
        finishRegistration: async () => {},
        renameCredential: async () => {},
        revokeCredential: async ({ credentialId }) => {
          if (!reauthStepCompleted) {
            throw new PasskeyReauthRequiredError({
              challengeId: "reauth-passkey-1",
              methods: ["passkey"],
            });
          }
          list = list.filter((c) => c.id !== credentialId);
        },
        reauthenticateWithPasskey: async (input, signal) => {
          expect(input.userId).toBe("member-google");
          expect(input.challengeId).toBe("reauth-passkey-1");
          expect(signal.aborted).toBe(false);
          reauthStepCompleted = true;
        },
      };

      const controller = createPasskeyManagementController({
        userId: "member-google",
        getAuthAdapter: () =>
          makeAuthAdapter(async () => ({
            kind: "member",
            userId: "member-google",
            onboardingComplete: true,
          })),
        getManagementAdapter: () => adapter,
      });

      expect(await controller.loadCredentials()).toBe(true);
      expect(await controller.revokeCredential("c-only")).toBe(false);
      expect(controller.getSnapshot().state).toBe("reauthentication-required");
      expect(await controller.submitPasskeyReauth()).toBe(true);
      expect(controller.getSnapshot().state).toBe("completed");
      expect(controller.getSnapshot().credentials).toEqual([]);
      expect(storageWrites).toEqual([]);
      expect(loggedMessages).toEqual([]);
      controller.dispose();
    } finally {
      console.log = origLog;
      console.warn = origWarn;
      console.error = origError;
    }
  });

  test("rejects session change detected via server session lookup during enrollment", async () => {
    setupBrowserEnv();
    let sessionUser = "member-A";
    let invalidated = 0;

    const adapter: PasskeyManagementAdapter = {
      listCredentials: async (userId) => ({
        userId,
        credentials: [{ id: "cred-A", label: "Key A", createdAt: "2026-12-10T00:00:00Z" }],
      }),
      startRegistration: async () => {
        // Session silently switched in another tab before finishRegistration runs
        sessionUser = "member-B";
        return validCreationOptions();
      },
      finishRegistration: async () => {},
      renameCredential: async () => {},
      revokeCredential: async () => {},
    };

    const controller = createPasskeyManagementController({
      userId: "member-A",
      getAuthAdapter: () =>
        makeAuthAdapter(async () => ({
          kind: "member",
          userId: sessionUser,
          onboardingComplete: true,
        })),
      getManagementAdapter: () => adapter,
      onSessionInvalidated: () => invalidated++,
    });

    expect(await controller.enroll("Key")).toBe(false);
    expect(controller.getSnapshot().errorCode).toBe("ACCOUNT_CHANGED");
    expect(controller.getSnapshot().credentials).toEqual([]);
    expect(invalidated).toBe(1);
    controller.dispose();
  });

  test("rename, revoke, last-credential protection, and recent-authentication step-up", async () => {
    setupBrowserEnv();
    let reauthSatisfied = false;
    let list: PasskeyCredentialSummary[] = [
      { id: "c1", label: "Primary Key", createdAt: "2026-12-10T00:00:00Z" },
      { id: "c2", label: "Backup Key", createdAt: "2026-12-11T00:00:00Z" },
    ];
    let reauthPasswords: string[] = [];

    const adapter: PasskeyManagementAdapter = {
      listCredentials: async (userId) => ({
        userId,
        credentials: list,
        recoveryPosture: {
          hasPassword: false,
          hasGoogle: false,
          canRevokeLastPasskey: false,
        },
      }),
      startRegistration: async () => validCreationOptions(),
      finishRegistration: async () => {},
      renameCredential: async ({ credentialId, label }) => {
        if (label === "Forbidden") {
          throw new PasskeyProblem("VERIFICATION_FAILED", "Name rejected by server.");
        }
        list = list.map((item) =>
          item.id === credentialId ? { ...item, label } : item,
        );
      },
      revokeCredential: async ({ credentialId }) => {
        if (!reauthSatisfied) {
          throw new PasskeyReauthRequiredError({
            challengeId: "reauth-1",
            methods: ["password"],
          });
        }
        if (list.length <= 1) {
          throw new PasskeyProblem(
            "LAST_CREDENTIAL_PROTECTED",
            "Cannot remove your last passkey without another verified sign-in method.",
          );
        }
        list = list.filter((item) => item.id !== credentialId);
      },
      reauthenticateWithPassword: async ({ password }) => {
        reauthPasswords.push(password);
        if (password !== "correct-passphrase") {
          throw new PasskeyProblem("VERIFICATION_FAILED", "Incorrect password.");
        }
        reauthSatisfied = true;
      },
    };

    const controller = createPasskeyManagementController({
      userId: "member-1",
      getAuthAdapter: () => makeAuthAdapter(async () => ({ kind: "member", userId: "member-1", onboardingComplete: true })),
      getManagementAdapter: () => adapter,
    });

    await controller.loadCredentials();

    // Rename validation & failure/success
    expect(await controller.renameCredential("c1", "   ")).toBe(false);
    expect(controller.getSnapshot().errorCode).toBe("INVALID_LABEL");
    expect(await controller.renameCredential("c1", "Forbidden")).toBe(false);
    expect(controller.getSnapshot().credentials[0]!.label).toBe("Primary Key");
    expect(await controller.renameCredential("c1", "Desk Key")).toBe(true);
    expect(controller.getSnapshot().credentials[0]!.label).toBe("Desk Key");

    // Revoke triggers recent-auth step-up, retries wrong password, then succeeds after correct password
    expect(await controller.revokeCredential("c2")).toBe(false);
    expect(controller.getSnapshot().state).toBe("reauthentication-required");
    expect(await controller.submitPasswordReauth("wrong")).toBe(false);
    expect(controller.getSnapshot().state).toBe("reauthentication-required");
    expect(controller.getSnapshot().credentials).toHaveLength(2);

    expect(await controller.submitPasswordReauth("correct-passphrase")).toBe(true);
    expect(controller.getSnapshot().state).toBe("completed");
    expect(controller.getSnapshot().credentials.map((c) => c.id)).toEqual(["c1"]);
    expect(reauthPasswords).toEqual(["wrong", "correct-passphrase"]);

    // Attempting to remove the final remaining passkey is blocked by server lockout protection
    expect(await controller.revokeCredential("c1")).toBe(false);
    expect(controller.getSnapshot().errorCode).toBe("LAST_CREDENTIAL_PROTECTED");
    expect(controller.getSnapshot().credentials.map((c) => c.id)).toEqual(["c1"]);
    controller.dispose();
  });
});

describe("R04 AURA UtilityOverlay & PasskeyManagementSection rendering", () => {
  test("renders honest unavailable states in unconfigured and preview modes without fabricating credentials", () => {
    const prodUnconfigured = renderToStaticMarkup(
      <MemoryRouter>
        <AppContext.Provider
          value={{
            preview: false,
            userId: "member-1",
            profile: { userId: "member-1", displayName: "A Member" },
            preferences: null,
            preferenceError: "",
            openDetails: () => {},
            openUtility: () => {},
          }}
        >
          <UtilityOverlay kind="profile" onDismiss={() => {}} />
        </AppContext.Provider>
      </MemoryRouter>,
    );
    expect(prodUnconfigured).toContain("Passkeys &amp; account security");
    expect(prodUnconfigured).toContain("Server integration is pending");
    expect(prodUnconfigured).toContain("Add passkey · unavailable");
    expect(prodUnconfigured).not.toContain("MacBook");
    expect(prodUnconfigured).not.toContain("Windows Hello");

    const devPreview = renderToStaticMarkup(
      <PasskeyManagementSection userId={null} preview />,
    );
    expect(devPreview).toContain("Development preview");
    expect(devPreview).toContain("Add passkey · unavailable");
    expect(devPreview).toContain("disabled");
  });
});
