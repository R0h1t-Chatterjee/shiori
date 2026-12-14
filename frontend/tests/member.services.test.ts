/** Fixture-only adapters; never imported by the application. */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { configureAuthAdapter } from "../src/features/auth/auth.service";
import type {
  AuthAdapter,
  ServerSession,
} from "../src/features/auth/auth.types";
import {
  configureAppAccountAdapter,
  configurePersonalMovieAdapter,
  loadAccount,
  logoutMember,
  readPersonalMovie,
  SESSION_CHANGED_EVENT,
  setPersonalMovie,
} from "../src/features/app/app.services";
import { togglePersonalAction } from "../src/components/movies/movieActions.types";
const fresh = () => new AbortController().signal;
let session: ServerSession | null;
const originalWindow = globalThis.window;
beforeEach(() => {
  Object.assign(globalThis, {
    window: {
      location: { origin: "http://localhost" },
      dispatchEvent: () => true,
    },
  });
  session = {
    kind: "member",
    userId: "fixture-member",
    onboardingComplete: true,
  };
  configureAuthAdapter({
    termsUrl: "/terms",
    getServerSession: async () => session,
  } as AuthAdapter);
  configureAppAccountAdapter(null);
  configurePersonalMovieAdapter(null);
});
afterEach(() => {
  session = null;
  configureAppAccountAdapter(null);
  configurePersonalMovieAdapter(null);
  Object.assign(globalThis, { window: originalWindow });
});
describe("member authoritative account boundaries", () => {
  test("like/dislike are mutually exclusive personal actions and never ballots", () => {
    expect(
      togglePersonalAction({ like: true, wishlist: true }, "dislike"),
    ).toEqual({ like: false, dislike: true, wishlist: true });
    expect(togglePersonalAction({ dislike: true }, "like")).toEqual({
      dislike: false,
      like: true,
    });
    expect(togglePersonalAction({ wishlist: true }, "wishlist").wishlist).toBe(
      false,
    );
  });
  test.each([
    null,
    { kind: "admin", userId: "fixture-admin" },
    { kind: "member", userId: "fixture-member", onboardingComplete: false },
    { kind: "member", userId: "another-member", onboardingComplete: true },
  ])("rejects inappropriate account identity %j", async (value) => {
    session = value as ServerSession | null;
    await expect(loadAccount("fixture-member", fresh())).rejects.toThrow();
  });
  test("unconnected boundaries cannot invent a successful logout or personal save", async () => {
    expect(await loadAccount("fixture-member", fresh())).toBeNull();
    expect(await readPersonalMovie("fixture-member", 11, fresh())).toBeNull();
    await expect(logoutMember("fixture-member", fresh())).rejects.toThrow();
    await expect(
      setPersonalMovie("fixture-member", 11, "wishlist", true, fresh()),
    ).rejects.toThrow();
  });
  test("profile response must match the current member before it can render", async () => {
    configureAppAccountAdapter({
      profile: async () => ({
        userId: "another-member",
        displayName: "Other identity",
      }),
      logout: async () => undefined,
    });
    await expect(loadAccount("fixture-member", fresh())).rejects.toThrow();
  });
  test("identity switched during profile/personal reads rejects stale account data", async () => {
    configureAppAccountAdapter({
      profile: async () => {
        session = { kind: "member", userId: "other", onboardingComplete: true };
        return { userId: "fixture-member" };
      },
      logout: async () => undefined,
    });
    await expect(loadAccount("fixture-member", fresh())).rejects.toThrow();
    session = {
      kind: "member",
      userId: "fixture-member",
      onboardingComplete: true,
    };
    configurePersonalMovieAdapter({
      read: async () => {
        session = null;
        return { wishlist: true };
      },
      set: async () => ({}),
    });
    await expect(
      readPersonalMovie("fixture-member", 11, fresh()),
    ).rejects.toThrow();
  });
  test("a dispatched older write settles before newer mutations and reads despite UI cancellation", async () => {
    let settle: (() => void) | undefined,
      calls = 0,
      durable = false,
      dispatchedSignal: AbortSignal | null = null;
    configurePersonalMovieAdapter({
      read: async () => ({ wishlist: durable }),
      set: async (_u, _m, _a, enabled, signal) => {
        calls++;
        dispatchedSignal = signal;
        if (calls === 1)
          await new Promise<void>((resolve) => {
            settle = resolve;
          });
        durable = enabled;
        return { wishlist: durable };
      },
    });
    const ui = new AbortController(),
      older = setPersonalMovie(
        "fixture-member",
        11,
        "wishlist",
        true,
        ui.signal,
      );
    const oldOutcome = older.catch((error) => error);
    for (let index = 0; index < 10 && !settle; index++) await Promise.resolve();
    expect(calls).toBe(1);
    ui.abort();
    expect(dispatchedSignal!.aborted).toBe(false);
    const newer = setPersonalMovie(
      "fixture-member",
      11,
      "wishlist",
      false,
      fresh(),
    );
    let readSettled = false;
    const read = readPersonalMovie("fixture-member", 11, fresh()).then(
      (value) => {
        readSettled = true;
        return value;
      },
    );
    await Promise.resolve();
    expect(calls).toBe(1);
    expect(readSettled).toBe(false);
    settle!();
    expect(await oldOutcome).toBeInstanceOf(DOMException);
    expect(await newer).toEqual({ wishlist: false });
    expect(await read).toEqual({ wishlist: false });
    expect(durable).toBe(false);
  });
  test("UI cancellation after server logout still invalidates the shell", async () => {
    const previousWindow = globalThis.window,
      events: string[] = [],
      ui = new AbortController();
    Object.assign(globalThis, {
      window: {
        dispatchEvent: (event: Event) => {
          events.push(event.type);
          return true;
        },
      },
    });
    configureAppAccountAdapter({
      profile: async (userId) => ({ userId }),
      logout: async (expected, signal) => {
        expect(expected).toBe("fixture-member");
        ui.abort();
        expect(signal.aborted).toBe(false);
        session = null;
      },
    });
    try {
      await expect(
        logoutMember("fixture-member", ui.signal),
      ).rejects.toBeInstanceOf(DOMException);
      expect(events).toEqual([SESSION_CHANGED_EVENT]);
      expect(session).toBeNull();
    } finally {
      Object.assign(globalThis, { window: previousWindow });
    }
  });
  test("logout cannot claim success while server still reports any session", async () => {
    configureAppAccountAdapter({
      profile: async (userId) => ({ userId }),
      logout: async () => undefined,
    });
    await expect(logoutMember("fixture-member", fresh())).rejects.toThrow(
      "not confirmed",
    );
  });
  test("a detected member switch invalidates any previously verified shell", async () => {
    const previous = globalThis.window,
      events: string[] = [];
    Object.assign(globalThis, {
      window: {
        dispatchEvent: (event: Event) => {
          events.push(event.type);
          return true;
        },
      },
    });
    configurePersonalMovieAdapter({
      read: async () => {
        session = { kind: "member", userId: "other", onboardingComplete: true };
        return { wishlist: true };
      },
      set: async () => ({}),
    });
    try {
      await expect(
        readPersonalMovie("fixture-member", 11, fresh()),
      ).rejects.toThrow();
      expect(events).toEqual([SESSION_CHANGED_EVENT]);
    } finally {
      Object.assign(globalThis, { window: previous });
    }
  });
});
