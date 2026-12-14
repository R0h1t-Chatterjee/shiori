/** Isolated service fixtures only. Never imported into browser application code. */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import {
  configureAuthAdapter,
  finishAuthentication,
} from "../src/features/auth/auth.service";
import type {
  AuthAdapter,
  ServerSession,
} from "../src/features/auth/auth.types";
import { createPreferences } from "../src/features/onboarding/onboarding.model";
import {
  completeMemberPreferences,
  configureOnboardingPreferences,
  loadMemberPreferences,
  publicPreferenceError,
  saveMemberPreferences,
} from "../src/features/onboarding/onboarding.service";
import type { OnboardingPreferenceAdapter } from "../src/features/onboarding/onboarding.types";

const originalWindow = globalThis.window;
let session: ServerSession | null = null,
  redirected = "",
  writes = 0,
  checks = 0;
const auth: AuthAdapter = {
  getServerSession: async () => {
    checks++;
    return session;
  },
  memberSignIn: async () => {},
  register: async () => {},
  requestPasswordReset: async () => {},
  readResetContext: () => null,
  resetPassword: async () => {},
  beginGoogle: async () => {},
  adminSignIn: async () => ({ next: "session" }),
  qr: {
    create: async () => {
      throw Error("fixture not implemented");
    },
    read: async () => {
      throw Error("fixture not implemented");
    },
  },
  destinations: {
    memberOnboarding: "/legacy-onboarding",
    memberDashboard: "/legacy-home",
    adminDashboard: "/admin/dashboard",
  },
  termsUrl: "/terms",
};
const persistence = (): OnboardingPreferenceAdapter => ({
  load: async (userId) => ({
    userId,
    preferences: {
      ...createPreferences(),
      genreIds: [28],
      progress: { stage: "habits" },
    },
  }),
  saveDraft: async (userId, draft) => {
    writes++;
    return { userId, preferences: draft };
  },
  complete: async (userId, draft) => {
    writes++;
    return { userId, preferences: { ...draft, onboardingComplete: true } };
  },
});
beforeEach(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: {
        origin: "http://localhost",
        href: "http://localhost/onboarding",
        replace: (url: string) => {
          redirected = url;
        },
      },
    },
  });
  session = {
    kind: "member",
    userId: "fixture-member",
    onboardingComplete: false,
  };
  redirected = "";
  writes = 0;
  checks = 0;
  configureAuthAdapter(auth);
  configureOnboardingPreferences(null);
});
afterAll(() => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: originalWindow,
  });
});

describe("authoritative preference service boundaries", () => {
  test("an unavailable adapter never invents a successful load/save/complete", async () => {
    await expect(
      loadMemberPreferences("fixture-member", new AbortController().signal),
    ).rejects.toThrow("not connected");
    await expect(
      saveMemberPreferences(
        "fixture-member",
        createPreferences(),
        new AbortController().signal,
      ),
    ).rejects.toThrow("not connected");
    await expect(
      completeMemberPreferences(
        "fixture-member",
        createPreferences(),
        new AbortController().signal,
      ),
    ).rejects.toThrow("not available");
  });
  test("saved member drafts resume their actual progress and selections", async () => {
    configureOnboardingPreferences(persistence());
    const p = await loadMemberPreferences(
      "fixture-member",
      new AbortController().signal,
    );
    expect(p.genreIds).toEqual([28]);
    expect(p.progress.stage).toBe("habits");
    expect(checks).toBeGreaterThan(0);
  });
  test("a new member without saved preferences receives an empty draft", async () => {
    configureOnboardingPreferences({
      ...persistence(),
      load: async () => null,
    });
    expect(
      await loadMemberPreferences(
        "fixture-member",
        new AbortController().signal,
      ),
    ).toEqual(createPreferences());
  });
  test("another member's snapshot is rejected", async () => {
    configureOnboardingPreferences({
      ...persistence(),
      load: async () => ({
        userId: "someone-else",
        preferences: createPreferences(),
      }),
    });
    await expect(
      loadMemberPreferences("fixture-member", new AbortController().signal),
    ).rejects.toThrow("could not be confirmed");
  });
  test("a session switch while loading cannot release the prior member's data", async () => {
    configureOnboardingPreferences({
      ...persistence(),
      load: async (userId) => {
        session = {
          kind: "member",
          userId: "another-member",
          onboardingComplete: false,
        };
        return {
          userId,
          preferences: { ...createPreferences(), genreIds: [28] },
        };
      },
    });
    await expect(
      loadMemberPreferences("fixture-member", new AbortController().signal),
    ).rejects.toThrow("session has changed");
  });
  test("a session switch during a save cannot acknowledge success in the next account", async () => {
    configureOnboardingPreferences({
      ...persistence(),
      saveDraft: async (userId, draft) => {
        session = {
          kind: "member",
          userId: "another-member",
          onboardingComplete: false,
        };
        return { userId, preferences: draft };
      },
    });
    await expect(
      saveMemberPreferences(
        "fixture-member",
        createPreferences(),
        new AbortController().signal,
      ),
    ).rejects.toThrow("session has changed");
  });
  test("session changes reject saving before touching the writer", async () => {
    configureOnboardingPreferences(persistence());
    session = {
      kind: "member",
      userId: "someone-else",
      onboardingComplete: false,
    };
    await expect(
      saveMemberPreferences(
        "fixture-member",
        createPreferences(),
        new AbortController().signal,
      ),
    ).rejects.toThrow("session has changed");
    expect(writes).toBe(0);
  });
  test("admin sessions cannot save member preferences", async () => {
    configureOnboardingPreferences(persistence());
    session = { kind: "admin", userId: "fixture-member" };
    await expect(
      saveMemberPreferences(
        "fixture-member",
        createPreferences(),
        new AbortController().signal,
      ),
    ).rejects.toThrow("session has changed");
    expect(writes).toBe(0);
  });
  test("draft saving cannot mark onboarding complete", async () => {
    configureOnboardingPreferences(persistence());
    const saved = await saveMemberPreferences(
      "fixture-member",
      { ...createPreferences(), onboardingComplete: true },
      new AbortController().signal,
    );
    expect(saved.onboardingComplete).toBe(false);
  });
  test("a transport failure remains a failure, with a sanitized public message", async () => {
    configureOnboardingPreferences({
      ...persistence(),
      complete: async () => {
        throw Error("private upstream failure text");
      },
    });
    try {
      await completeMemberPreferences(
        "fixture-member",
        createPreferences(),
        new AbortController().signal,
      );
      throw Error("expected rejection");
    } catch (error) {
      expect(publicPreferenceError(error)).not.toContain("private upstream");
      expect(publicPreferenceError(error)).toContain("not been confirmed");
    }
  });
  test("preference acknowledgement alone cannot establish completion", async () => {
    configureOnboardingPreferences(persistence());
    await expect(
      completeMemberPreferences(
        "fixture-member",
        createPreferences(),
        new AbortController().signal,
      ),
    ).rejects.toThrow("server has not confirmed");
    expect(checks).toBe(2);
  });
  test("completion requires both saved preferences and a fresh completed server session", async () => {
    configureOnboardingPreferences({
      ...persistence(),
      complete: async (userId, draft) => {
        session = { kind: "member", userId, onboardingComplete: true };
        return { userId, preferences: { ...draft, onboardingComplete: true } };
      },
    });
    const result = await completeMemberPreferences(
      "fixture-member",
      createPreferences(),
      new AbortController().signal,
    );
    expect(result.onboardingComplete).toBe(true);
    expect(checks).toBe(2);
  });
  test("cancellation never confirms a result", async () => {
    const controller = new AbortController();
    configureOnboardingPreferences({
      ...persistence(),
      saveDraft: async (userId, draft) => {
        controller.abort();
        return { userId, preferences: draft };
      },
    });
    await expect(
      saveMemberPreferences(
        "fixture-member",
        createPreferences(),
        controller.signal,
      ),
    ).rejects.toBeInstanceOf(DOMException);
  });
  test("completion waits for a dispatched older save even if its UI interest was cancelled", async () => {
    let releaseSave: (() => void) | undefined;
    let beganSave: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      beganSave = resolve;
    });
    const held = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    const events: string[] = [];
    let storedComplete = false;
    configureOnboardingPreferences({
      ...persistence(),
      saveDraft: async (userId, draft) => {
        events.push("save-start");
        beganSave?.();
        await held;
        storedComplete = false;
        events.push("save-settled");
        return { userId, preferences: draft };
      },
      complete: async (userId, draft) => {
        events.push("complete");
        storedComplete = true;
        session = { kind: "member", userId, onboardingComplete: true };
        return { userId, preferences: { ...draft, onboardingComplete: true } };
      },
    });
    const oldUi = new AbortController();
    const save = saveMemberPreferences(
      "fixture-member",
      createPreferences(),
      oldUi.signal,
    ).catch(() => undefined);
    await started;
    oldUi.abort();
    const completion = completeMemberPreferences(
      "fixture-member",
      createPreferences(),
      new AbortController().signal,
    );
    await Promise.resolve();
    expect(events).toEqual(["save-start"]);
    releaseSave?.();
    await save;
    await completion;
    expect(events).toEqual(["save-start", "save-settled", "complete"]);
    expect(storedComplete).toBe(true);
  });
});
describe("existing auth completion routing", () => {
  test("server-confirmed incomplete members enter /onboarding", async () => {
    await finishAuthentication("member", new AbortController().signal);
    expect(redirected).toBe("http://localhost/onboarding");
  });
  test("server-confirmed returning members enter /app/home", async () => {
    session = {
      kind: "member",
      userId: "fixture-member",
      onboardingComplete: true,
    };
    await finishAuthentication("member", new AbortController().signal);
    expect(redirected).toBe("http://localhost/app/home");
  });
  test("administrator destinations stay separate", async () => {
    session = { kind: "admin", userId: "fixture-admin" };
    await finishAuthentication("admin", new AbortController().signal);
    expect(redirected).toBe("http://localhost/admin/dashboard");
  });
  test("no server session means no authenticated navigation", async () => {
    session = null;
    await expect(
      finishAuthentication("member", new AbortController().signal),
    ).rejects.toThrow("could not be confirmed");
    expect(redirected).toBe("");
  });
});
