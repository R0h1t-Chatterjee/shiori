import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { DEFAULT_PASSWORD_POLICY, hasErrors, passwordIssue, validateForm } from "../src/features/auth/auth.validation";

function registration(overrides: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ fullName: "A Member", email: "a@example.com", password: "abcdefgh", confirmation: "abcdefgh", terms: "on", ...overrides })) form.set(key, value);
  return form;
}

describe("PRISM member validation", () => {
  test("minimum, Unicode and UTF-8 boundaries", () => {
    expect(passwordIssue("1234567", DEFAULT_PASSWORD_POLICY)).toBeDefined();
    expect(passwordIssue("12345678", DEFAULT_PASSWORD_POLICY)).toBeUndefined();
    expect(passwordIssue("🎬".repeat(18), DEFAULT_PASSWORD_POLICY)).toBeUndefined();
    expect(passwordIssue("🎬".repeat(18) + "a", DEFAULT_PASSWORD_POLICY)).toBeDefined();
    expect(passwordIssue("é".repeat(7), DEFAULT_PASSWORD_POLICY)).toBeDefined();
  });
  test("registration needs name, email, matching passwords and terms, never phone", () => {
    const validate = (f: FormData) => validateForm(f, "signup", "IN", DEFAULT_PASSWORD_POLICY);
    expect(hasErrors(validate(registration()))).toBe(false);
    expect(validate(registration({ fullName: " " })).fullName).toBeDefined();
    expect(validate(registration({ email: "bad" })).email).toBeDefined();
    expect(validate(registration({ confirmation: "different" })).confirmation).toBeDefined();
    const noTerms = registration(); noTerms.delete("terms"); expect(validate(noTerms).terms).toBeDefined();
  });
  test("existing member login does not apply registration password length", () => {
    const f = new FormData(); f.set("identifier", "a@example.com"); f.set("password", "x");
    expect(hasErrors(validateForm(f, "signin", "IN", DEFAULT_PASSWORD_POLICY))).toBe(false);
    f.set("identifier", "9876543210"); expect(validateForm(f, "signin", "IN", DEFAULT_PASSWORD_POLICY).identifier).toBeDefined();
  });
  test("unconfigured adapter is explicitly unavailable", async () => {
    const fresh = await import("../src/features/auth/auth.service?prism-unconfigured");
    expect(() => fresh.requireAuthAdapter()).toThrow("Authentication is temporarily unavailable");
  });
});

describe("PRISM request lifecycle", () => {
  test("a cancelled server-session response cannot navigate", async () => {
    const fresh = await import("../src/features/auth/auth.service?prism-stale-session");
    const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
    let redirected = false, resolve!: (value: any) => void;
    const reply = new Promise<any>(r => { resolve = r; });
    Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { origin: "https://example.test", replace: () => { redirected = true; } } } });
    try {
      fresh.configureAuthAdapter({ termsUrl: "/terms", getServerSession: () => reply } as any);
      const controller = new AbortController();
      const attempt = fresh.finishAuthentication("member", controller.signal);
      controller.abort(); resolve({ kind: "member", userId: "a", onboardingComplete: true });
      await attempt; expect(redirected).toBe(false);
    } finally {
      if (previous) Object.defineProperty(globalThis, "window", previous); else Reflect.deleteProperty(globalThis, "window");
    }
  });
  test("duplicate requests are suppressed and cancellation rejects stale results", async () => {
    const source = readFileSync(new URL("../src/features/auth/auth.hooks.ts", import.meta.url), "utf8").match(/export function useAuthAction[\s\S]*$/)![0];
    const js = new Bun.Transpiler({ loader: "ts" }).transformSync(source).replace("export function", "function");
    const refs: any[] = [], states: any[] = [], effects: Array<() => void> = [];
    let cursor = 0, stateCursor = 0, active = true;
    const ref = (initial: unknown) => { const i = cursor++; return refs[i] ?? (refs[i] = { current: initial }); };
    const useState = (initial: unknown) => { const i = stateCursor++; if (!(i in states)) states[i] = initial; return [states[i], (value: unknown) => { states[i] = value; }]; };
    const hook = new Function("useRef", "useState", "useLayoutEffect", "useEffect", "publicAuthError", `${js}; return useAuthAction;`)(ref, useState, (fn: () => void) => effects.push(fn), () => {}, (e: Error) => e.message);
    const render = () => { cursor = 0; stateCursor = 0; effects.length = 0; const result = hook(active); effects.forEach(fn => fn()); return result; };
    let resolve!: (value: string) => void, calls = 0, signal!: AbortSignal;
    const pending = new Promise<string>(r => { resolve = r; });
    let action = render();
    const first = action.run((s: AbortSignal) => { calls++; signal = s; return pending; });
    await action.run(async () => { calls++; return "duplicate"; });
    expect(calls).toBe(1);
    active = false; action = render(); expect(signal.aborted).toBe(true);
    resolve("stale success"); await first; action = render(); expect(action.notice).toBeNull();
  });
});
