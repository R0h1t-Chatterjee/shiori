import { afterEach, describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { PasskeyPanel } from "../src/features/auth/PasskeyPanel";
import { configureAuthAdapter } from "../src/features/auth/auth.service";
import type { AuthAdapter, ServerSession } from "../src/features/auth/auth.types";
import {
  authenticatePasskey,
  createPasskeyController,
  decodeBase64url,
  encodeBase64url,
  inspectPasskeyEnvironment,
  isConditionalMediationSupported,
  parseRequestOptionsFromJSON,
  passkeyCapability,
  PasskeyProblem,
  serializeAuthenticationCredential,
  type PasskeyAdapter,
  type PasskeyAuthState,
  type WebAuthnRequestOptionsJSON,
} from "../src/features/auth/passkey";

const VALID_CHALLENGE = encodeBase64url(
  new Uint8Array(32).map((_, index) => (index * 7 + 11) & 0xff),
);
const VALID_CRED_ID = encodeBase64url(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));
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

class FakePublicKeyCredential {
  readonly id: string;
  readonly rawId: ArrayBuffer;
  readonly type = "public-key" as const;
  readonly authenticatorAttachment: string | null;
  readonly response: {
    authenticatorData: ArrayBuffer;
    clientDataJSON: ArrayBuffer;
    signature: ArrayBuffer;
    userHandle: ArrayBuffer | null | undefined;
  };
  private readonly extensions: AuthenticationExtensionsClientOutputs;

  constructor(options?: {
    id?: string;
    rawId?: ArrayBuffer;
    authenticatorAttachment?: string | null;
    userHandle?: ArrayBuffer | null | undefined;
    extensions?: AuthenticationExtensionsClientOutputs;
    withToJSON?: boolean;
  }) {
    this.id = options?.id ?? VALID_CRED_ID;
    this.rawId = options?.rawId ?? new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer;
    this.authenticatorAttachment = options?.authenticatorAttachment ?? "platform";
    this.response = {
      authenticatorData: new Uint8Array([10, 20, 30, 40]).buffer,
      clientDataJSON: new TextEncoder().encode(
        '{"type":"webauthn.get","challenge":"test","origin":"https://shiori.cinema-labs.workers.dev"}',
      ).buffer,
      signature: new Uint8Array([99, 100, 101, 102]).buffer,
      userHandle:
        options && "userHandle" in options
          ? options.userHandle
          : new Uint8Array([42, 43, 44, 45]).buffer,
    };
    this.extensions = options?.extensions ?? {};

    if (options?.withToJSON !== false) {
      this.toJSON = () => ({
        id: this.id,
        rawId: encodeBase64url(this.rawId),
        type: this.type,
        authenticatorAttachment: this.authenticatorAttachment,
        response: {
          authenticatorData: encodeBase64url(this.response.authenticatorData),
          clientDataJSON: encodeBase64url(this.response.clientDataJSON),
          signature: encodeBase64url(this.response.signature),
          ...(this.response.userHandle && this.response.userHandle.byteLength > 0
            ? { userHandle: encodeBase64url(this.response.userHandle) }
            : {}),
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

function makeAuthAdapter(
  session: ServerSession | null,
  passkey?: PasskeyAdapter,
  getServerSessionOverride?: (signal: AbortSignal) => Promise<ServerSession | null>,
): AuthAdapter {
  return {
    getServerSession: getServerSessionOverride ?? (async () => session),
    memberSignIn: async () => {},
    register: async () => {},
    requestPasswordReset: async () => {},
    readResetContext: () => null,
    resetPassword: async () => {},
    beginGoogle: async () => {},
    adminSignIn: async () => ({ next: "session" }),
    ...(passkey ? { passkey } : {}),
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

function createCredential(options?: ConstructorParameters<typeof FakePublicKeyCredential>[0]) {
  const Ctor =
    typeof window !== "undefined" && typeof window.PublicKeyCredential === "function"
      ? (window.PublicKeyCredential as unknown as typeof FakePublicKeyCredential)
      : FakePublicKeyCredential;
  return new Ctor(options);
}

function setupBrowserEnv(options?: {
  isSecureContext?: boolean;
  hasPublicKeyCredential?: boolean;
  hasCredentialsGet?: boolean;
  getCredential?: (req?: CredentialRequestOptions) => Promise<unknown>;
  parseRequestOptionsFromJSON?: (json: PublicKeyCredentialRequestOptionsJSON) => PublicKeyCredentialRequestOptions;
  isConditionalMediationAvailable?: () => Promise<boolean>;
  isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean>;
  onReplace?: (url: string) => void;
}) {
  const replace = options?.onReplace ?? (() => {});
  let pkc: any = undefined;
  if (options?.hasPublicKeyCredential !== false) {
    pkc = class extends FakePublicKeyCredential {};
    if (options?.parseRequestOptionsFromJSON) {
      pkc.parseRequestOptionsFromJSON = options.parseRequestOptionsFromJSON;
    }
    if (options?.isConditionalMediationAvailable) {
      pkc.isConditionalMediationAvailable = options.isConditionalMediationAvailable;
    }
    if (options?.isUserVerifyingPlatformAuthenticatorAvailable) {
      pkc.isUserVerifyingPlatformAuthenticatorAvailable =
        options.isUserVerifyingPlatformAuthenticatorAvailable;
    }
  }

  const nav =
    options?.hasCredentialsGet === false
      ? { credentials: {} }
      : {
          credentials: {
            get: options?.getCredential ?? (async () => (pkc ? new pkc() : new FakePublicKeyCredential())),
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
      href: "https://shiori.cinema-labs.workers.dev/login",
      replace,
    },
  });
}

afterEach(() => {
  configureAuthAdapter(null);
  for (const [name, descriptor] of savedGlobals.entries()) {
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor);
    } else {
      Reflect.deleteProperty(globalThis, name);
    }
  }
  savedGlobals.clear();
});

describe("passkey capability detection and environment safety", () => {
  test("secure-context, unsupported browser, and platform-authenticator independence", async () => {
    setupBrowserEnv({ isSecureContext: false });
    expect(passkeyCapability()).toBe("insecure");
    expect(inspectPasskeyEnvironment(null)).toMatchObject({
      supported: false,
      reason: "insecure-context",
    });

    setupBrowserEnv({ isSecureContext: true, hasPublicKeyCredential: false });
    expect(passkeyCapability()).toBe("unsupported");
    expect(inspectPasskeyEnvironment(null)).toMatchObject({
      supported: false,
      reason: "unsupported-browser",
    });

    setupBrowserEnv({ isSecureContext: true, hasCredentialsGet: false });
    expect(passkeyCapability()).toBe("unsupported");

    // Platform authenticator unavailability must NOT disable passkey support.
    setupBrowserEnv({
      isSecureContext: true,
      isUserVerifyingPlatformAuthenticatorAvailable: async () => false,
      isConditionalMediationAvailable: async () => true,
    });
    expect(passkeyCapability()).toBe("available");
    expect(inspectPasskeyEnvironment(null).supported).toBe(true);
    expect(await isConditionalMediationSupported()).toBe(true);
  });

  test("unconfigured adapter remains unavailable and never invokes native credentials", async () => {
    let nativeCalls = 0;
    setupBrowserEnv({
      getCredential: async () => {
        nativeCalls++;
        return new FakePublicKeyCredential();
      },
    });

    expect(passkeyCapability()).toBe("available");
    await expect(
      authenticatePasskey(null, new AbortController().signal),
    ).rejects.toThrow("not available yet");

    const controller = createPasskeyController({
      getAuthAdapter: () => null,
      getPasskeyAdapter: () => null,
    });
    expect(controller.getSnapshot().state).toBe("unavailable");
    expect(controller.getSnapshot().canStart).toBe(false);
    expect(await controller.start()).toBe(false);
    expect(nativeCalls).toBe(0);
    controller.dispose();

    const html = renderToStaticMarkup(
      createElement(PasskeyPanel, { reduced: true, onBack() {} }),
    );
    expect(html).toContain("Continue with passkey · unavailable");
    expect(html).toContain("disabled");
    expect(html).toContain("Use password instead");
  });

  test("unsupported browser enters unsupported state and blocks start", async () => {
    let optionCalls = 0;
    let nativeCalls = 0;
    setupBrowserEnv({
      isSecureContext: true,
      hasPublicKeyCredential: false,
      getCredential: async () => {
        nativeCalls++;
        return null;
      },
    });

    const adapter: PasskeyAdapter = {
      requestOptions: async () => {
        optionCalls++;
        return { challenge: VALID_CHALLENGE };
      },
      verify: async () => {},
    };
    const controller = createPasskeyController({
      getAuthAdapter: () => makeAuthAdapter(null, adapter),
      getPasskeyAdapter: () => adapter,
    });

    expect(controller.getSnapshot().state).toBe("unsupported");
    expect(await controller.start()).toBe(false);
    expect(optionCalls).toBe(0);
    expect(nativeCalls).toBe(0);
    controller.dispose();
  });
});

describe("native WebAuthn options parsing and assertion serialization", () => {
  test("base64url round-trips subviews and multi-kilobyte buffers without stack overflow", () => {
    const raw = new Uint8Array(70_000).map((_, i) => i & 0xff);
    const encoded = encodeBase64url(raw);
    expect(encoded).not.toMatch(/[+/=]/);
    expect(new Uint8Array(decodeBase64url(encoded))).toEqual(raw);

    const backing = new Uint8Array([99, 98, 10, 20, 30, 97]);
    const subview = backing.subarray(2, 5);
    expect(new Uint8Array(decodeBase64url(encodeBase64url(subview)))).toEqual(
      new Uint8Array([10, 20, 30]),
    );
  });

  test("rejects malformed WebAuthn request options safely", () => {
    setupBrowserEnv();
    const invalidCases: unknown[] = [
      null,
      [],
      {},
      { challenge: "" },
      { challenge: "not+base64/url=" },
      { challenge: encodeBase64url(new Uint8Array(8)) }, // < 16 bytes
      { challenge: VALID_CHALLENGE, rpId: "https://shiori.cinema-labs.workers.dev" },
      { challenge: VALID_CHALLENGE, rpId: "bad host" },
      { challenge: VALID_CHALLENGE, timeout: -5 },
      { challenge: VALID_CHALLENGE, timeout: Number.NaN },
      { challenge: VALID_CHALLENGE, userVerification: "always" },
      { challenge: VALID_CHALLENGE, allowCredentials: "bad" },
      {
        challenge: VALID_CHALLENGE,
        allowCredentials: [{ type: "password", id: VALID_CRED_ID }],
      },
      {
        challenge: VALID_CHALLENGE,
        allowCredentials: [{ type: "public-key", id: "invalid*id" }],
      },
    ];

    for (const candidate of invalidCases) {
      expect(() => parseRequestOptionsFromJSON(candidate)).toThrow(PasskeyProblem);
    }
  });

  test("feature-detects native parseRequestOptionsFromJSON and uses fallback when absent", () => {
    let nativeParseCalls = 0;
    setupBrowserEnv({
      parseRequestOptionsFromJSON: (json) => {
        nativeParseCalls++;
        return {
          challenge: decodeBase64url(json.challenge),
          ...(json.rpId ? { rpId: json.rpId } : {}),
          ...(json.allowCredentials
            ? {
                allowCredentials: json.allowCredentials.map((c) => ({
                  type: "public-key" as const,
                  id: decodeBase64url(c.id),
                })),
              }
            : {}),
        };
      },
    });

    const nativeParsed = parseRequestOptionsFromJSON({
      challenge: VALID_CHALLENGE,
      rpId: VALID_RP_ID,
      allowCredentials: [{ type: "public-key", id: VALID_CRED_ID }],
    });
    expect(nativeParseCalls).toBe(1);
    expect(new Uint8Array(nativeParsed.challenge as ArrayBuffer)).toEqual(
      new Uint8Array(decodeBase64url(VALID_CHALLENGE)),
    );

    // Without native parseRequestOptionsFromJSON helper, fallback decodes base64url fields.
    setupBrowserEnv();
    const fallbackParsed = parseRequestOptionsFromJSON({
      challenge: VALID_CHALLENGE,
      rpId: VALID_RP_ID,
      timeout: 60000,
      userVerification: "required",
      allowCredentials: [
        { type: "public-key", id: VALID_CRED_ID, transports: ["hybrid", "internal"] },
      ],
      extensions: { appid: "https://example.com" },
    });
    expect(new Uint8Array(fallbackParsed.challenge as ArrayBuffer)).toEqual(
      new Uint8Array(decodeBase64url(VALID_CHALLENGE)),
    );
    expect(fallbackParsed.allowCredentials).toHaveLength(1);
    expect(
      new Uint8Array(fallbackParsed.allowCredentials![0]!.id as ArrayBuffer),
    ).toEqual(new Uint8Array(decodeBase64url(VALID_CRED_ID)));
    expect(fallbackParsed.rpId).toBe(VALID_RP_ID);
  });

  test("serializes assertions with native toJSON and fallback, including optional userHandle", () => {
    setupBrowserEnv();

    // 1. Native toJSON with userHandle present
    const withUserHandle = createCredential({
      userHandle: new Uint8Array([7, 8, 9]).buffer,
      extensions: { credProps: { rk: true } } as AuthenticationExtensionsClientOutputs,
      withToJSON: true,
    });
    const jsonWithHandle = serializeAuthenticationCredential(withUserHandle);
    expect(jsonWithHandle.type).toBe("public-key");
    expect(jsonWithHandle.response.userHandle).toBe(
      encodeBase64url(new Uint8Array([7, 8, 9])),
    );
    expect(jsonWithHandle.clientExtensionResults).toEqual({
      credProps: { rk: true },
    } as AuthenticationExtensionsClientOutputs);

    // 2. Fallback serialization without toJSON, userHandle null / undefined / empty omitted
    for (const absent of [null, undefined, new ArrayBuffer(0)]) {
      const cred = createCredential({
        userHandle: absent,
        withToJSON: false,
      });
      const serialized = serializeAuthenticationCredential(cred);
      expect(serialized.id).toBe(VALID_CRED_ID);
      expect(serialized.rawId).toBe(encodeBase64url(cred.rawId));
      expect(serialized.response.authenticatorData).toBe(
        encodeBase64url(cred.response.authenticatorData),
      );
      expect(serialized.response.clientDataJSON).toBe(
        encodeBase64url(cred.response.clientDataJSON),
      );
      expect(serialized.response.signature).toBe(
        encodeBase64url(cred.response.signature),
      );
      expect("userHandle" in serialized.response).toBe(false);
    }

    // 3. Rejects attestation credentials and non-credentials
    const attestationCred = createCredential({ withToJSON: false });
    (attestationCred.response as any).attestationObject = new Uint8Array([1, 2]).buffer;
    expect(() => serializeAuthenticationCredential(attestationCred)).toThrow(
      PasskeyProblem,
    );
    expect(() => serializeAuthenticationCredential(null)).toThrow(PasskeyProblem);
  });
});

describe("passkey authentication controller lifecycle and security invariants", () => {
  test("full discoverable credential flow navigates to /onboarding and /app/home after session check", async () => {
    for (const onboardingComplete of [false, true]) {
      const navigations: string[] = [];
      let receivedOptions: CredentialRequestOptions | undefined;
      let verifiedPayload: unknown;
      const states: PasskeyAuthState[] = [];

      setupBrowserEnv({
        getCredential: async (req) => {
          receivedOptions = req;
          return createCredential();
        },
      });

      const passkey: PasskeyAdapter = {
        requestOptions: async () => ({
          challenge: VALID_CHALLENGE,
          rpId: VALID_RP_ID,
          allowCredentials: [],
          userVerification: "preferred",
        }),
        verify: async (assertion) => {
          verifiedPayload = assertion;
        },
      };
      const auth = makeAuthAdapter(
        {
          kind: "member",
          userId: "member-123",
          onboardingComplete,
        },
        passkey,
      );

      const controller = createPasskeyController({
        getAuthAdapter: () => auth,
        getPasskeyAdapter: () => passkey,
        onNavigate: (url) => navigations.push(url),
      });
      controller.subscribe((s) => states.push(s.state));

      const ok = await controller.start();
      expect(ok).toBe(true);
      expect(states).toEqual([
        "requesting-options",
        "awaiting-native",
        "verifying-assertion",
        "checking-session",
        "authenticated",
      ]);
      expect(receivedOptions?.publicKey?.allowCredentials).toEqual([]);
      expect((verifiedPayload as any).type).toBe("public-key");
      expect(navigations).toEqual([
        onboardingComplete
          ? "https://shiori.cinema-labs.workers.dev/app/home"
          : "https://shiori.cinema-labs.workers.dev/onboarding",
      ]);
      controller.dispose();
    }
  });

  test("rejects administrative sessions and missing sessions after assertion verification", async () => {
    for (const session of [
      null,
      { kind: "admin", userId: "SA@Abcdef123!xyz" } as ServerSession,
      { kind: "member", userId: "  ", onboardingComplete: true } as ServerSession,
    ]) {
      const navigations: string[] = [];
      setupBrowserEnv();
      const passkey: PasskeyAdapter = {
        requestOptions: async () => ({ challenge: VALID_CHALLENGE }),
        verify: async () => {},
      };
      const auth = makeAuthAdapter(session, passkey);
      const controller = createPasskeyController({
        getAuthAdapter: () => auth,
        getPasskeyAdapter: () => passkey,
        onNavigate: (url) => navigations.push(url),
      });

      const ok = await controller.start();
      expect(ok).toBe(false);
      expect(controller.getSnapshot().state).toBe("failed");
      expect(navigations).toEqual([]);
      if (session?.kind === "admin") {
        expect(controller.getSnapshot().message).toContain("Administrator");
      }
      controller.dispose();
    }
  });

  test("handles NotAllowedError, AbortError, SecurityError, InvalidStateError, NotSupportedError, and null credential safely", async () => {
    const cases: Array<{
      thrown?: unknown;
      cred?: unknown;
      expectedState: PasskeyAuthState;
      mustNotClaimUserCancelled?: boolean;
    }> = [
      {
        thrown: new DOMException("Not allowed", "NotAllowedError"),
        expectedState: "cancelled",
        mustNotClaimUserCancelled: true,
      },
      {
        thrown: new DOMException("Aborted", "AbortError"),
        expectedState: "cancelled",
      },
      {
        thrown: new DOMException("Bad origin", "SecurityError"),
        expectedState: "failed",
      },
      {
        thrown: new DOMException("Invalid state", "InvalidStateError"),
        expectedState: "failed",
      },
      {
        thrown: new DOMException("Unsupported", "NotSupportedError"),
        expectedState: "failed",
      },
      {
        cred: null,
        expectedState: "failed",
      },
    ];

    for (const entry of cases) {
      let verifyCalls = 0;
      let sessionCalls = 0;
      const cancelledChallenges: string[] = [];
      setupBrowserEnv({
        getCredential: async () => {
          if (entry.thrown) throw entry.thrown;
          return entry.cred;
        },
      });
      const passkey: PasskeyAdapter = {
        requestOptions: async () => ({
          challengeId: "ch-1",
          publicKey: { challenge: VALID_CHALLENGE },
        }),
        verify: async () => {
          verifyCalls++;
        },
        cancel: async (id) => {
          cancelledChallenges.push(id);
        },
      };
      const auth = makeAuthAdapter(
        { kind: "member", userId: "m-1", onboardingComplete: true },
        passkey,
        async () => {
          sessionCalls++;
          return null;
        },
      );
      const controller = createPasskeyController({
        getAuthAdapter: () => auth,
        getPasskeyAdapter: () => passkey,
      });

      const ok = await controller.start();
      expect(ok).toBe(false);
      expect(controller.getSnapshot().state).toBe(entry.expectedState);
      expect(verifyCalls).toBe(0);
      expect(sessionCalls).toBe(0);
      expect(cancelledChallenges).toEqual(["ch-1"]);
      if (entry.mustNotClaimUserCancelled) {
        expect(controller.getSnapshot().message.toLowerCase()).toContain("timed out");
      }
      controller.dispose();
    }
  });

  test("suppresses duplicate concurrent authentication requests", async () => {
    const pendingCred = defer<FakePublicKeyCredential>();
    let optionCalls = 0;
    let credCalls = 0;
    setupBrowserEnv({
      getCredential: () => {
        credCalls++;
        return pendingCred.promise;
      },
    });
    const passkey: PasskeyAdapter = {
      requestOptions: async () => {
        optionCalls++;
        return { challenge: VALID_CHALLENGE };
      },
      verify: async () => {},
    };
    const auth = makeAuthAdapter(
      { kind: "member", userId: "m-1", onboardingComplete: true },
      passkey,
    );
    const controller = createPasskeyController({
      getAuthAdapter: () => auth,
      getPasskeyAdapter: () => passkey,
      onNavigate: () => {},
    });

    const first = controller.start();
    const second = controller.start();
    expect(await second).toBe(false);
    pendingCred.resolve(createCredential());
    expect(await first).toBe(true);
    expect(optionCalls).toBe(1);
    expect(credCalls).toBe(1);
    controller.dispose();
  });

  test("cancellation during option loading aborts signal, ignores late options, and never invokes native credentials", async () => {
    const optionsDeferred = defer<{ challengeId: string; publicKey: WebAuthnRequestOptionsJSON }>();
    const cancelledIds: string[] = [];
    let optionSignal!: AbortSignal;
    let nativeCalls = 0;
    let navigations = 0;

    setupBrowserEnv({
      getCredential: async () => {
        nativeCalls++;
        return new FakePublicKeyCredential();
      },
    });
    const passkey: PasskeyAdapter = {
      requestOptions: (signal) => {
        optionSignal = signal;
        return optionsDeferred.promise;
      },
      verify: async () => {},
      cancel: async (id) => {
        cancelledIds.push(id);
      },
    };
    const auth = makeAuthAdapter(
      { kind: "member", userId: "m-1", onboardingComplete: true },
      passkey,
    );
    const controller = createPasskeyController({
      getAuthAdapter: () => auth,
      getPasskeyAdapter: () => passkey,
      onNavigate: () => {
        navigations++;
      },
    });

    const attempt = controller.start();
    await Promise.resolve();
    controller.cancel();
    expect(optionSignal.aborted).toBe(true);
    optionsDeferred.resolve({
      challengeId: "late-challenge",
      publicKey: { challenge: VALID_CHALLENGE },
    });
    expect(await attempt).toBe(false);
    expect(nativeCalls).toBe(0);
    expect(navigations).toBe(0);
    expect(cancelledIds).toEqual(["late-challenge"]);
    expect(controller.getSnapshot().state).toBe("cancelled");
    controller.dispose();
  });

  test("cancellation during native authentication ignores stale assertion response and never verifies or navigates", async () => {
    const credDeferred = defer<FakePublicKeyCredential>();
    let nativeSignal!: AbortSignal;
    let verifyCalls = 0;
    let sessionCalls = 0;
    let navigations = 0;
    const cancelledIds: string[] = [];

    setupBrowserEnv({
      getCredential: (req) => {
        nativeSignal = req!.signal!;
        return credDeferred.promise;
      },
    });
    const passkey: PasskeyAdapter = {
      requestOptions: async () => ({
        challengeId: "ch-native",
        publicKey: { challenge: VALID_CHALLENGE },
      }),
      verify: async () => {
        verifyCalls++;
      },
      cancel: async (id) => {
        cancelledIds.push(id);
      },
    };
    const auth = makeAuthAdapter(
      { kind: "member", userId: "m-1", onboardingComplete: true },
      passkey,
      async () => {
        sessionCalls++;
        return { kind: "member", userId: "m-1", onboardingComplete: true };
      },
    );
    const controller = createPasskeyController({
      getAuthAdapter: () => auth,
      getPasskeyAdapter: () => passkey,
      onNavigate: () => {
        navigations++;
      },
    });

    const attempt = controller.start();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(controller.getSnapshot().state).toBe("awaiting-native");

    controller.cancel();
    expect(nativeSignal.aborted).toBe(true);

    // Simulate browser returning a stale assertion after cancel.
    credDeferred.resolve(createCredential());
    expect(await attempt).toBe(false);
    expect(verifyCalls).toBe(0);
    expect(sessionCalls).toBe(0);
    expect(navigations).toBe(0);
    expect(cancelledIds).toEqual(["ch-native"]);
    expect(controller.getSnapshot().state).toBe("cancelled");
    controller.dispose();
  });

  test("server verification rejection, network failure, and late session response never authenticate", async () => {
    // 1. Server verification rejection
    let sessionCalls = 0;
    let navigations = 0;
    setupBrowserEnv();
    const rejectedPasskey: PasskeyAdapter = {
      requestOptions: async () => ({ challenge: VALID_CHALLENGE }),
      verify: async () => {
        throw new PasskeyProblem(
          "CHALLENGE_EXPIRED",
          "Your passkey challenge expired before verification completed. Try again.",
        );
      },
    };
    const rejectedController = createPasskeyController({
      getAuthAdapter: () =>
        makeAuthAdapter(
          { kind: "member", userId: "m-1", onboardingComplete: true },
          rejectedPasskey,
          async () => {
            sessionCalls++;
            return null;
          },
        ),
      getPasskeyAdapter: () => rejectedPasskey,
      onNavigate: () => {
        navigations++;
      },
    });
    expect(await rejectedController.start()).toBe(false);
    expect(rejectedController.getSnapshot().state).toBe("failed");
    expect(rejectedController.getSnapshot().message).toContain("expired");
    expect(sessionCalls).toBe(0);
    expect(navigations).toBe(0);
    rejectedController.dispose();

    // 2. Network failure
    const netPasskey: PasskeyAdapter = {
      requestOptions: async () => {
        throw new TypeError("Failed to fetch");
      },
      verify: async () => {},
    };
    const netController = createPasskeyController({
      getAuthAdapter: () => makeAuthAdapter(null, netPasskey),
      getPasskeyAdapter: () => netPasskey,
    });
    expect(await netController.start()).toBe(false);
    expect(netController.getSnapshot().state).toBe("failed");
    expect(netController.getSnapshot().message).toContain("Could not reach");
    netController.dispose();

    // 3. Stale session response after cancel
    const sessionDeferred = defer<ServerSession | null>();
    const slowSessionPasskey: PasskeyAdapter = {
      requestOptions: async () => ({ challenge: VALID_CHALLENGE }),
      verify: async () => {},
    };
    const staleController = createPasskeyController({
      getAuthAdapter: () =>
        makeAuthAdapter(null, slowSessionPasskey, () => sessionDeferred.promise),
      getPasskeyAdapter: () => slowSessionPasskey,
      onNavigate: () => {
        navigations++;
      },
    });
    const run = staleController.start();
    for (let i = 0; i < 8; i++) await Promise.resolve();
    expect(staleController.getSnapshot().state).toBe("checking-session");
    staleController.cancel();
    sessionDeferred.resolve({ kind: "member", userId: "m-1", onboardingComplete: true });
    expect(await run).toBe(false);
    expect(navigations).toBe(0);
    expect(staleController.getSnapshot().state).toBe("cancelled");
    staleController.dispose();

    // 4. Stale verify response after cancel never calls getServerSession
    const verifyDeferred = defer<void>();
    let postCancelSessionCalls = 0;
    const slowVerifyPasskey: PasskeyAdapter = {
      requestOptions: async () => ({ challenge: VALID_CHALLENGE }),
      verify: () => verifyDeferred.promise,
    };
    const verifyCancelController = createPasskeyController({
      getAuthAdapter: () =>
        makeAuthAdapter(null, slowVerifyPasskey, async () => {
          postCancelSessionCalls++;
          return { kind: "member", userId: "m-1", onboardingComplete: true };
        }),
      getPasskeyAdapter: () => slowVerifyPasskey,
      onNavigate: () => {
        navigations++;
      },
    });
    const verifyRun = verifyCancelController.start();
    for (let i = 0; i < 8; i++) await Promise.resolve();
    expect(verifyCancelController.getSnapshot().state).toBe("verifying-assertion");
    verifyCancelController.cancel();
    verifyDeferred.resolve();
    expect(await verifyRun).toBe(false);
    expect(postCancelSessionCalls).toBe(0);
    expect(navigations).toBe(0);
    verifyCancelController.dispose();
  });

  test("server isAvailable=false and DEV preview block native WebAuthn, while single-shot authenticatePasskey works", async () => {
    let requestCalls = 0;
    let nativeCalls = 0;
    setupBrowserEnv({
      getCredential: async () => {
        nativeCalls++;
        return createCredential();
      },
    });

    const disabledPasskey: PasskeyAdapter = {
      isAvailable: async () => false,
      requestOptions: async () => {
        requestCalls++;
        return { challenge: VALID_CHALLENGE };
      },
      verify: async () => {},
    };
    const disabledAuth = makeAuthAdapter(
      { kind: "member", userId: "m-1", onboardingComplete: true },
      disabledPasskey,
    );

    const disabledController = createPasskeyController({
      getAuthAdapter: () => disabledAuth,
      getPasskeyAdapter: () => disabledPasskey,
    });
    await disabledController.probeCapabilities();
    expect(disabledController.getSnapshot().state).toBe("unavailable");
    expect(await disabledController.start()).toBe(false);
    expect(requestCalls).toBe(0);
    expect(nativeCalls).toBe(0);
    disabledController.dispose();

    const activePasskey: PasskeyAdapter = {
      requestOptions: async () => {
        requestCalls++;
        return { challenge: VALID_CHALLENGE };
      },
      verify: async () => {},
    };
    const activeAuth = makeAuthAdapter(
      { kind: "member", userId: "m-1", onboardingComplete: false },
      activePasskey,
    );
    const previewController = createPasskeyController({
      preview: true,
      getAuthAdapter: () => activeAuth,
      getPasskeyAdapter: () => activePasskey,
    });
    expect(previewController.getSnapshot().state).toBe("unavailable");
    expect(await previewController.start()).toBe(false);
    expect(requestCalls).toBe(0);
    expect(nativeCalls).toBe(0);
    previewController.dispose();

    const navigations: string[] = [];
    await authenticatePasskey(
      activePasskey,
      new AbortController().signal,
      activeAuth,
      (url) => navigations.push(url),
    );
    expect(navigations).toEqual(["https://shiori.cinema-labs.workers.dev/onboarding"]);
  });

  test("never logs sensitive credentials or persists challenges in browser storage", async () => {
    const logs: string[] = [];
    const origLog = console.log;
    const origWarn = console.warn;
    const origErr = console.error;
    console.log = (...args: unknown[]) => logs.push(JSON.stringify(args));
    console.warn = (...args: unknown[]) => logs.push(JSON.stringify(args));
    console.error = (...args: unknown[]) => logs.push(JSON.stringify(args));

    let storageWrites = 0;
    const storageStub = {
      setItem: () => {
        storageWrites++;
      },
    };
    setupBrowserEnv();
    setGlobal("localStorage", storageStub);
    setGlobal("sessionStorage", storageStub);

    try {
      const passkey: PasskeyAdapter = {
        requestOptions: async () => ({ challenge: VALID_CHALLENGE }),
        verify: async () => {},
      };
      const auth = makeAuthAdapter(
        { kind: "member", userId: "member-secret-id", onboardingComplete: true },
        passkey,
      );
      const controller = createPasskeyController({
        getAuthAdapter: () => auth,
        getPasskeyAdapter: () => passkey,
        onNavigate: () => {},
      });
      await controller.start();
      controller.dispose();

      expect(storageWrites).toBe(0);
      const allLogs = logs.join("\n");
      expect(allLogs).not.toContain(VALID_CHALLENGE);
      expect(allLogs).not.toContain(VALID_CRED_ID);
      expect(allLogs).not.toContain("member-secret-id");
    } finally {
      console.log = origLog;
      console.warn = origWarn;
      console.error = origErr;
    }
  });
});
