/** Deterministic controller/markup evidence, not browser layout or animation acceptance. */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { needsPhoneRegion, observeAuthSize } from "../src/features/auth/auth.motion";
import { AuthForm } from "../src/features/auth/AuthForm";
import { createPosterCaption } from "../src/features/landing/poster-gallery/posterCaption";

function geometryHarness() {
  const saved = new Map(["ResizeObserver", "requestAnimationFrame", "cancelAnimationFrame", "document", "getComputedStyle"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const frames = new Map<number, () => void>();
  let id = 0;
  const observers: { notify: () => void; disconnected: boolean }[] = [];
  class Box {
    offsetHeight = 0;
    offsetWidth = 180;
    textContent = "";
    className = "";
    hidden = false;
    scrollTop = 100;
    dataset: Record<string, string> = {};
    style: Record<string, string> = {};
    attributes = new Map<string, string>();
    children: Box[] = [];
    removed = false;
    events = new Map<string, () => void>();
    animations: { keyframes: any; options: any; cancelled: boolean; onfinish?: () => void; cancel: () => void }[] = [];
    append(node: Box) { this.children.push(node); }
    setAttribute(key: string, value: string) { this.attributes.set(key, value); }
    addEventListener(key: string, fn: () => void) { this.events.set(key, fn); }
    removeEventListener(key: string) { this.events.delete(key); }
    remove() { this.removed = true; }
    animate(keyframes: any, options: any) {
      const animation = { keyframes, options, cancelled: false, cancel() { this.cancelled = true; } };
      this.animations.push(animation);
      return animation;
    }
  }
  const globals = {
    ResizeObserver: class {
      entry: typeof observers[number];
      constructor(notify: () => void) { this.entry = { notify, disconnected: false }; observers.push(this.entry); }
      observe() {}
      disconnect() { this.entry.disconnected = true; }
    },
    requestAnimationFrame: (fn: () => void) => { const key = ++id; frames.set(key, fn); return key; },
    cancelAnimationFrame: (key: number) => frames.delete(key),
    document: { createElement: () => new Box() },
    getComputedStyle: () => ({ lineHeight: "17px", paddingTop: "0px", paddingBottom: "10px" }),
  };
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
  return {
    Box, observers, frames,
    notify() { observers.filter(o => !o.disconnected).forEach(o => o.notify()); },
    flush() { const batch = [...frames.values()]; frames.clear(); batch.forEach(fn => fn()); },
    restore() { for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); } },
  };
}

describe("R03 auth sizing and phone disclosure", () => {
  test("actual reduced-motion hook listens to runtime changes and removes its listener", () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, "window");
    const listeners = new Set<() => void>();
    const query = {
      matches: false,
      addEventListener(_: string, callback: () => void) { listeners.add(callback); },
      removeEventListener(_: string, callback: () => void) { listeners.delete(callback); },
    };
    Object.defineProperty(globalThis, "window", { value: { matchMedia: () => query }, configurable: true, writable: true });
    try {
      let value: boolean | undefined;
      let cleanup: (() => void) | undefined;
      const useState = (initial: () => boolean) => {
        value ??= initial();
        return [value, (next: boolean) => { value = next; }];
      };
      const useEffect = (effect: () => () => void) => { cleanup ??= effect(); };
      const source = readFileSync(new URL("../src/features/auth/auth.hooks.ts", import.meta.url), "utf8").match(/export function useReducedMotion\(\): boolean \{[\s\S]*?\n\}/)![0];
      const js = new Bun.Transpiler({ loader: "ts" }).transformSync(source).replace("export function", "function");
      const hook = new Function("useState", "useEffect", `${js}; return useReducedMotion;`)(useState, useEffect);
      expect(hook()).toBe(false);
      expect(listeners.size).toBe(1);
      query.matches = true; listeners.forEach(fn => fn());
      expect(hook()).toBe(true);
      query.matches = false; listeners.forEach(fn => fn());
      expect(hook()).toBe(false);
      cleanup!();
      expect(listeners.size).toBe(0);
    } finally {
      if (saved) Object.defineProperty(globalThis, "window", saved);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });
  test("email/empty remain compact; international and local phone inputs reveal context", () => {
    for (const value of ["", " person@example.com", "a", "123@example.com"]) expect(needsPhoneRegion(value)).toBe(false);
    for (const value of ["+44", "9876543210", " (212) 555-1212"]) expect(needsPhoneRegion(value)).toBe(true);
    const props = { mode: "signin" as const, active: true, onDraftChange() {}, onForgot() {}, onQr() {} };
    const draft = { fullName: "", email: "", identifier: "person@example.com", phone: "", country: "IN" as const };
    const email = renderToStaticMarkup(<AuthForm {...props} draft={draft} />);
    const phone = renderToStaticMarkup(<AuthForm {...props} draft={{ ...draft, identifier: "9876543210" }} />);
    expect(email).toMatch(/<details class="auth-phone-region">/);
    expect(phone).toMatch(/<details class="auth-phone-region" open="">/);
    expect(email).toContain("<summary>");
    expect(email).toContain('value="IN" selected=""');
    expect(email).toContain('name="identifier"');
  });
  test("resize starts at previous natural height, coalesces, restores auto sizing and cancels on interruption", () => {
    const h = geometryHarness();
    try {
      const card = new h.Box(), content = new h.Box();
      card.offsetHeight = content.offsetHeight = 400;
      const stop = observeAuthSize(card as any, content as any, false);
      expect(card.animations).toHaveLength(0);
      card.offsetHeight = content.offsetHeight = 520;
      h.notify(); h.notify();
      expect(h.frames.size).toBe(1);
      h.flush();
      expect(card.animations[0]!.keyframes).toEqual([{ height: "400px" }, { height: "520px" }]);
      expect(card.animations[0]!.options.duration).toBe(300);
      card.offsetHeight = 450; content.offsetHeight = 600;
      h.notify(); h.flush();
      expect(card.animations[0]!.cancelled).toBe(true);
      expect(card.animations[1]!.keyframes[0].height).toBe("450px");
      expect(card.style.height).toBeUndefined();
      stop();
      expect(card.animations[1]!.cancelled).toBe(true);
      expect(h.observers[0]!.disconnected).toBe(true);
      expect(h.frames.size).toBe(0);
      const stopReduced = observeAuthSize(card as any, content as any, true);
      content.offsetHeight = 700;
      h.notify(); h.flush();
      expect(card.animations).toHaveLength(2);
      stopReduced();
    } finally { h.restore(); }
  });
});

describe("R03 focused caption expansion", () => {
  test("actual wrapped heights control expansion; short text stays natural and title width is measured", () => {
    const h = geometryHarness();
    try {
      const caption = new h.Box(), box = new h.Box(), text = new h.Box(), toggle = new h.Box(), title = new h.Box();
      let completed = 0;
      text.offsetHeight = 17;
      const controller = createPosterCaption({ caption, box, text, toggle, title } as any, "Full real description", false, () => completed++, "A real title");
      const full = box.children[0]!, fullTitle = caption.children[0]!;
      full.offsetHeight = 34; fullTitle.offsetHeight = 17;
      h.notify(); h.flush();
      expect(toggle.hidden).toBe(true);
      expect(fullTitle.style.width).toBe("180px");
      fullTitle.offsetHeight = 51; // Three wrapped title lines even for fewer than 60 characters.
      h.notify(); h.flush();
      expect(toggle.hidden).toBe(false);
      fullTitle.offsetHeight = 17; full.offsetHeight = 170;
      h.notify(); h.flush();
      expect(toggle.hidden).toBe(false);
      text.offsetHeight = 34;
      h.notify(); h.flush();
      const animation = box.animations.at(-1)!;
      expect(animation.options.duration).toBe(160);
      expect(animation.keyframes[1].height).toBe("44px");
      animation.onfinish!();
      text.offsetHeight = 51; box.offsetHeight = 61;
      h.notify(); h.flush();
      expect(box.animations.at(-1)!.keyframes).toEqual([{ height: "44px" }, { height: "61px" }]);
      const count = box.animations.length;
      h.notify(); h.flush(); // More characters on the same line do not animate again.
      expect(box.animations).toHaveLength(count);
      toggle.events.get("click")!(); h.flush();
      expect(completed).toBe(1);
      expect(caption.dataset.expanded).toBe("true");
      expect(toggle.attributes.get("aria-expanded")).toBe("true");
      expect(caption.scrollTop).toBe(0);
      toggle.events.get("click")!(); h.flush();
      expect(caption.dataset.expanded).toBe("false");
      controller.destroy();
      expect(full.removed && fullTitle.removed).toBe(true);
      expect(toggle.events.size).toBe(0);
      expect(h.frames.size).toBe(0);
      expect(h.observers.every(o => o.disconnected)).toBe(true);
    } finally { h.restore(); }
  });
  test("reduced motion still exposes full long metadata without line animation", () => {
    const h = geometryHarness();
    try {
      const caption = new h.Box(), box = new h.Box(), text = new h.Box(), toggle = new h.Box(), title = new h.Box();
      const c = createPosterCaption({ caption, box, text, toggle, title } as any, "word".repeat(500), true, () => {});
      box.children[0]!.offsetHeight = 500; text.offsetHeight = 85;
      h.notify(); h.flush();
      expect(toggle.hidden).toBe(false);
      expect(box.animations).toHaveLength(0);
      c.destroy();
    } finally { h.restore(); }
  });
  test("CSS gives normal captions safe wrapping and reserves scrolling for deliberate expansion", () => {
    const css = readFileSync(new URL("../src/features/landing/poster-gallery/poster-gallery.css", import.meta.url), "utf8");
    const normal = css.match(/\.poster-caption\s*\{([^}]+)\}/)![1]!;
    expect(normal).toContain("min-width: 0");
    expect(normal).toContain("white-space: normal");
    expect(normal).toContain("overflow-wrap: anywhere");
    expect(normal).not.toMatch(/overflow:\s*auto/);
    expect(css).toMatch(/data-expanded="true"[^}]+overflow-y:\s*auto/s);
    const auth = readFileSync(new URL("../src/styles/auth.css", import.meta.url), "utf8");
    expect(auth).not.toMatch(/scrollbar-width:\s*none|::-webkit-scrollbar/);
    expect(auth).toContain("auth-open 280ms");
    expect(auth).toContain("auth-close 180ms");
    expect(auth).toContain("prefers-reduced-motion");
  });
});
