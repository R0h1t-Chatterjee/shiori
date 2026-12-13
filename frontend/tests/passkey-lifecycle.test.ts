import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createPasskeyController } from "../src/features/auth/passkey";
import { advanceProgress, canvasGeometry, PARTICLES } from "../src/features/auth/passkeyParticles";

type Node = { type: unknown; props: Record<string, any>; children: any[] };
function harness(noCanvas = false, initialProps: Record<string, any> = {}, webauthn?: { navigator: any; PublicKeyCredential: any }) {
  const keys = ["window", "document", "navigator", "PublicKeyCredential", "ResizeObserver", "requestAnimationFrame", "cancelAnimationFrame"];
  const saved = new Map(keys.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const frames = new Map<number, (time: number) => void>(), listeners = new Map<string, () => void>();
  let frameId = 0, cursor = 0, dirty = true;
  const effects: Array<{ deps: unknown[]; cleanup?: () => void }> = [], scheduled: Array<() => void> = [];
  const refs: any[] = [], states: any[] = [], callbacks: string[] = [];
  const samples: number[][] = [];
  const context = { clearRect() {}, fillRect(...args: number[]) { samples.push(args); }, setTransform() {}, globalAlpha: 1, fillStyle: "" };
  const rect = { left: 100, top: 100, width: 240, height: 180 };
  const host = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 500, height: 600 }) };
  const art = { getBoundingClientRect: () => rect, closest: () => host, querySelectorAll: () => [] };
  const canvas = { style: {} as Record<string, string>, width: 0, height: 0, getContext: () => noCanvas ? null : context, closest: () => null };
  const svg = { style: { opacity: "" } };
  const doc = { hidden: false, addEventListener: (n: string, f: () => void) => listeners.set(n, f), removeEventListener: (n: string) => listeners.delete(n) };
  class Observer { observe() {} disconnect() { callbacks.push("disconnect"); } }
  const globals: Record<string, unknown> = { window: { devicePixelRatio: 2, isSecureContext: Boolean(webauthn), PublicKeyCredential: webauthn?.PublicKeyCredential, navigator: webauthn?.navigator, addEventListener: (n: string, f: () => void) => listeners.set(n, f), removeEventListener: (n: string) => listeners.delete(n) }, document: doc, ResizeObserver: Observer, requestAnimationFrame: (fn: (t: number) => void) => { const id = ++frameId; frames.set(id, fn); return id; }, cancelAnimationFrame: (id: number) => { frames.delete(id); } };
  if (webauthn) { globals.navigator = webauthn.navigator; globals.PublicKeyCredential = webauthn.PublicKeyCredential; }
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const useRef = (v: unknown) => { const i = cursor++; return refs[i] ?? (refs[i] = { current: v }); };
  const useState = (v: unknown) => { const i = cursor++; if (!(i in states)) states[i] = v; return [states[i], (value: unknown) => { states[i] = value; dirty = true; }]; };
  const useEffect = (fn: () => void | (() => void), next: unknown[]) => { const slot = cursor++, old = effects[slot]; if (!old || next.some((v, i) => !Object.is(v, old.deps[i]))) scheduled.push(() => { old?.cleanup?.(); const result = fn(); effects[slot] = { deps: next, ...(typeof result === "function" ? { cleanup: result } : {}) }; }); };
  const createElement = (type: any, props: any, ...children: any[]): Node => { props ??= {}; if (props.ref) props.ref.current = type === "canvas" ? canvas : type === "svg" ? svg : art; return { type, props, children: children.flat(Infinity).filter(Boolean) }; };
  const source = new Bun.Transpiler({ loader: "tsx", tsconfig: { compilerOptions: { jsx: "react" } } }).transformSync(readFileSync(new URL("../src/features/auth/PasskeyPanel.tsx", import.meta.url), "utf8")).replace(/^import[\s\S]*?from\s+["'][^"']+["'];?\s*/gm, "").replace("export function PasskeyPanel", "function PasskeyPanel");
  const component = new Function("React", "useEffect", "useLayoutEffect", "useRef", "useState", "createPortal", "createPasskeyController", "advanceProgress", "canvasGeometry", "PARTICLES", `${source}; return PasskeyPanel;`)({ createElement }, useEffect, useEffect, useRef, useState, (child: Node) => child, createPasskeyController, advanceProgress, canvasGeometry, PARTICLES);
  const anchor = { left: 20, top: 300, width: 100, height: 44 };
  const anchorElement = { getBoundingClientRect: () => anchor };
  const anchorRef = { current: anchorElement };
  let props = { onBack: () => callbacks.push("back"), reduced: false, active: true, source: anchor, anchorRef, ...initialProps }, tree: Node;
  const render = () => { let guard = 0; do { if (++guard > 20) throw Error("render loop"); dirty = false; cursor = 0; tree = component(props); scheduled.splice(0).forEach(fn => fn()); } while (dirty); };
  const nodes = (n: any = tree): Node[] => !n || typeof n !== "object" || !("type" in n) ? [] : [n, ...n.children.flatMap((c: any) => nodes(c))];
  const tick = (time: number) => { const work = [...frames.values()]; frames.clear(); work.forEach(fn => fn(time)); if (dirty) render(); };
  render();
  return { nodes, frames, listeners, callbacks, samples, anchor, canvas, doc, tick, render, async flush() { for (let i = 0; i < 15; i++) { await Promise.resolve(); if (dirty) render(); } }, update(next: Partial<typeof props>) { props = { ...props, ...next }; render(); }, close() { effects.forEach(effect => effect?.cleanup?.()); for (const [key, descriptor] of saved) descriptor ? Object.defineProperty(globalThis, key, descriptor) : Reflect.deleteProperty(globalThis, key); } };
}

describe("passkey component lifecycle", () => {
  test("one RAF, reverse, reopen, visibility, resize and cleanup", () => {
    const h = harness();
    try {
      expect(h.frames.size).toBe(1); h.tick(100); h.tick(400);
      h.nodes().find(n => n.type === "button" && n.children.includes("← Use password instead"))!.props.onClick(); h.render();
      expect(h.frames.size).toBe(1); expect(h.nodes()[0].props["data-reveal-state"]).toBe("reversing");
      h.listeners.get("resize")!(); expect(h.frames.size).toBe(1);
      h.nodes().find(n => n.type === "button" && n.children.includes("Keep passkey panel"))!.props.onClick(); h.render(); expect(h.frames.size).toBe(1);
      h.doc.hidden = true; h.listeners.get("visibilitychange")!(); expect(h.frames.size).toBe(0);
      h.doc.hidden = false; h.listeners.get("visibilitychange")!(); expect(h.frames.size).toBe(1);
      h.listeners.get("resize")!(); expect(h.frames.size).toBe(1);
      h.tick(500); h.tick(2500); expect(h.frames.size).toBe(0); expect(h.nodes()[0].props["data-reveal-state"]).toBe("revealed");
      h.update({ active: false }); expect(h.frames.size).toBe(0); expect(h.listeners.size).toBe(0);
    } finally { h.close(); }
  });
  test("runtime reduced motion and unavailable canvas return safely", () => {
    const h = harness();
    try { h.tick(100); h.update({ reduced: true }); expect(h.frames.size).toBe(0); expect(h.nodes()[0].props["data-reveal-state"]).toBe("revealed"); } finally { h.close(); }
    const fallback = harness(true);
    try { expect(fallback.nodes()[0].props["data-reveal-state"]).toBe("revealed"); fallback.nodes().find(n => n.type === "button" && n.children.includes("← Use password instead"))!.props.onClick(); expect(fallback.callbacks).toContain("back"); } finally { fallback.close(); }
  });
  test("unmount cancels an unsettled animation and removes listeners", () => {
    const h = harness();
    expect(h.frames.size).toBe(1);
    h.close();
    expect(h.frames.size).toBe(0);
    expect(h.listeners.size).toBe(0);
    expect(h.callbacks).toContain("disconnect");
  });
  test("retained anchor is remeasured on resize and scroll without a second RAF", () => {
    const h = harness();
    try {
      const initialLeft = h.canvas.style.left;
      h.anchor.left = 260;
      h.listeners.get("resize")!();
      expect(h.canvas.style.left).not.toBe(initialLeft);
      expect(h.frames.size).toBe(1);
      h.anchor.top = 180;
      h.listeners.get("scroll")!();
      expect(h.frames.size).toBe(1);
    } finally { h.close(); }
  });
  test("PasskeyPanel starts WebAuthn immediately without waiting for reveal and aborts on password fallback or closure", async () => {
    class MockCredential {
      id = "AQIDBAUGBwg";
      rawId = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer;
      type = "public-key";
      authenticatorAttachment = "platform";
      response = {
        authenticatorData: new Uint8Array([1, 2, 3]).buffer,
        clientDataJSON: new Uint8Array([4, 5, 6]).buffer,
        signature: new Uint8Array([7, 8, 9]).buffer,
        userHandle: null,
      };
      getClientExtensionResults() { return {}; }
    }
    let resolveNative!: (value: unknown) => void;
    let nativeSignal!: AbortSignal;
    let verifyCalls = 0;
    let navs = 0;
    const challenge = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
    const passkeyAdapter = {
      requestOptions: async () => ({ challenge }),
      verify: async () => { verifyCalls++; },
    };
    const authAdapter = {
      getServerSession: async () => ({ kind: "member" as const, userId: "m1", onboardingComplete: true }),
      destinations: { memberOnboarding: "/onboarding", memberDashboard: "/app/home", adminDashboard: "/admin/control-room" },
      termsUrl: "/terms",
    } as any;
    const h = harness(
      false,
      { authAdapter, passkeyAdapter, onNavigate: () => { navs++; } },
      {
        PublicKeyCredential: MockCredential,
        navigator: {
          credentials: {
            get: (req: CredentialRequestOptions) => {
              nativeSignal = req.signal!;
              return new Promise((r) => { resolveNative = r; });
            },
          },
        },
      },
    );
    try {
      await h.flush();
      expect(h.nodes()[0].props["data-reveal-state"]).toBe("revealing");
      const cta = h.nodes().find(n => n.type === "button" && n.props.className === "prism-secondary")!;
      expect(cta.props.disabled).toBe(false);
      cta.props.onClick();
      await h.flush();
      expect(h.nodes()[0].props["data-auth-state"]).toBe("awaiting-native");
      expect(nativeSignal.aborted).toBe(false);

      // Clicking password fallback cancels active WebAuthn ceremony immediately.
      h.nodes().find(n => n.type === "button" && n.children.includes("← Use password instead"))!.props.onClick();
      await h.flush();
      expect(nativeSignal.aborted).toBe(true);
      resolveNative(new MockCredential());
      await h.flush();
      expect(verifyCalls).toBe(0);
      expect(navs).toBe(0);
    } finally { h.close(); }

    // Deactivating panel (dialog close) also aborts in-flight ceremony immediately.
    let closedSignal!: AbortSignal;
    const h2 = harness(
      false,
      { authAdapter, passkeyAdapter, onNavigate: () => { navs++; } },
      {
        PublicKeyCredential: MockCredential,
        navigator: {
          credentials: {
            get: (req: CredentialRequestOptions) => {
              closedSignal = req.signal!;
              return new Promise(() => {});
            },
          },
        },
      },
    );
    try {
      await h2.flush();
      h2.nodes().find(n => n.type === "button" && n.props.className === "prism-secondary")!.props.onClick();
      await h2.flush();
      expect(closedSignal.aborted).toBe(false);
      h2.update({ active: false });
      await h2.flush();
      expect(closedSignal.aborted).toBe(true);
    } finally { h2.close(); }
  });
});
