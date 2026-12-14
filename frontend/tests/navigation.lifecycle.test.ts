/** Mounted current-source hook/handler harness. Not React scheduling, native browser or paint acceptance. */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import * as physics from "../src/features/landing/navigation/navigationPhysics";
const raw = readFileSync(
  new URL(
    "../src/features/landing/navigation/LiquidNavbar.tsx",
    import.meta.url,
  ),
  "utf8",
);
const code = new Bun.Transpiler({
  loader: "tsx",
  tsconfig: { compilerOptions: { jsx: "react" } },
})
  .transformSync(raw)
  .replace(/^import[\s\S]*?from\s+["'][^"']+["'];?\s*/gm, "")
  .replace(/^import\s*["'][^"']+["'];?\s*/gm, "")
  .replaceAll("export const ", "const ")
  .replace("export function LiquidNavbar", "function LiquidNavbar")
  .replace(/export\s*\{[^}]+\};?/g, "")
  .replace("export default LiquidNavbar;", "")
  .replaceAll("import.meta.env.DEV", "true");

function mount() {
  const globals = [
    "window",
    "document",
    "navigator",
    "CSS",
    "performance",
    "IntersectionObserver",
    "ResizeObserver",
    "requestAnimationFrame",
    "cancelAnimationFrame",
  ];
  const original = Object.fromEntries(
    globals.map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  );
  let cursor = 0,
    dirty = true,
    id = 0,
    now = 0,
    created = 0,
    disposed = 0,
    draws = 0,
    root: any;
  const values: any[] = [],
    effects: any[] = [],
    queue: (() => void)[] = [],
    frames = new Map<number, (now: number) => void>();
  const events = new Map<string, Set<(...args: any[]) => void>>(),
    canvasEvents = new Map<string, (event: any) => void>();
  let intersect: (entries: any[]) => void = () => {},
    resize: () => void = () => {},
    observers = 0,
    removed = 0,
    hidden = false;
  const motion = {
    matches: false,
    addEventListener(type: string, fn: () => void) {
      events.set("motion:" + type, new Set([fn]));
    },
    removeEventListener(type: string, fn: () => void) {
      events.get("motion:" + type)?.delete(fn);
    },
  };
  const pointer = {
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  };
  const nav = {
    offsetWidth: 360,
    offsetHeight: 54,
    getBoundingClientRect: () => ({ left: 0, top: 10 }),
    style: {},
  };
  const canvas = {
    width: 0,
    height: 0,
    style: {},
    addEventListener(type: string, fn: (e: any) => void) {
      canvasEvents.set(type, fn);
    },
    removeEventListener(type: string) {
      canvasEvents.delete(type);
    },
  };
  const links = Array.from({ length: 3 }, (_, index) => ({
    offsetWidth: 100,
    offsetHeight: 42,
    offsetLeft: 6 + index * 106,
    offsetTop: 6,
    focus() {},
  }));
  const eventHost = {
    addEventListener(type: string, fn: () => void) {
      if (!events.has(type)) events.set(type, new Set());
      events.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      events.get(type)?.delete(fn);
    },
  };
  const replacement = {
    window: {
      ...eventHost,
      devicePixelRatio: 1,
      matchMedia: (q: string) =>
        q.includes("reduced-motion") ? motion : pointer,
    },
    document: {
      ...eventHost,
      get hidden() {
        return hidden;
      },
    },
    navigator: { userAgent: "Chromium/130" },
    CSS: { supports: () => false },
    performance: { now: () => now },
    requestAnimationFrame: (fn: (now: number) => void) => {
      frames.set(++id, fn);
      return id;
    },
    cancelAnimationFrame: (key: number) => frames.delete(key),
    IntersectionObserver: class {
      constructor(fn: (entries: any[]) => void) {
        intersect = fn;
        observers++;
      }
      observe() {}
      disconnect() {
        removed++;
      }
    },
    ResizeObserver: class {
      constructor(fn: () => void) {
        resize = fn;
        observers++;
      }
      observe() {}
      disconnect() {
        removed++;
      }
    },
  };
  for (const [key, value] of Object.entries(replacement))
    Object.defineProperty(globalThis, key, {
      value,
      writable: true,
      configurable: true,
    });
  const useRef = (initial: any) => {
    const slot = cursor++;
    if (!(slot in values)) values[slot] = { current: initial };
    return values[slot];
  };
  const useState = (initial: any) => {
    const slot = cursor++;
    if (!(slot in values))
      values[slot] = typeof initial === "function" ? initial() : initial;
    return [
      values[slot],
      (value: any) => {
        const next = typeof value === "function" ? value(values[slot]) : value;
        if (!Object.is(next, values[slot])) {
          values[slot] = next;
          dirty = true;
        }
      },
    ];
  };
  const useCallback = (fn: any, deps: any[]) => {
    const slot = cursor++;
    if (
      !(slot in values) ||
      deps.some((value, index) => !Object.is(value, values[slot].deps[index]))
    )
      values[slot] = { fn, deps };
    return values[slot].fn;
  };
  const useEffect = (fn: () => void | (() => void), deps: any[]) => {
    const slot = cursor++,
      previous = effects[slot];
    if (
      !previous ||
      deps.some((value, index) => !Object.is(value, previous.deps[index]))
    )
      queue.push(() => {
        previous?.cleanup?.();
        effects[slot] = { deps, cleanup: fn() };
      });
  };
  let linkIndex = 0;
  const createElement = (type: any, props: any, ...children: any[]) => {
    props ??= {};
    if (props.ref) {
      const node =
        type === "nav"
          ? nav
          : type === "canvas"
            ? canvas
            : type === "a"
              ? links[linkIndex++]
              : { style: {} };
      if (typeof props.ref === "function") props.ref(node);
      else props.ref.current = node;
    }
    return { type, props, children };
  };
  const makeRenderer = () => {
    created++;
    let own = false;
    return {
      draw() {
        draws++;
        return true;
      },
      dispose() {
        if (!own) {
          own = true;
          disposed++;
        }
      },
    };
  };
  const React = {
    createElement,
    useRef,
    useState,
    useCallback,
    useEffect,
    useLayoutEffect: useEffect,
    useId: () => `test-${cursor++}`,
  };
  const component = new Function(
    "React",
    "createNavigationGL",
    ...Object.keys(physics),
    `${code};return LiquidNavbar;`,
  )(React, makeRenderer, ...Object.values(physics));
  const props: any = {
    items: [
      { label: "HOME", href: "#home" },
      { label: "FEATURES", href: "#features" },
      { label: "HOW IT WORKS", href: "#how-it-works" },
    ],
    active: 0,
  };
  const render = () => {
    let n = 0;
    do {
      if (++n > 30) throw Error("Hook render did not settle");
      dirty = false;
      cursor = 0;
      linkIndex = 0;
      root = component(props);
      queue.splice(0).forEach((fn) => fn());
    } while (dirty);
  };
  render();
  return {
    frames,
    motion,
    canvas,
    props,
    events,
    get root() {
      return root;
    },
    get created() {
      return created;
    },
    get disposed() {
      return disposed;
    },
    get draws() {
      return draws;
    },
    setProps(patch: any) {
      Object.assign(props, patch);
      render();
    },
    intersection(visible: boolean) {
      intersect([{ isIntersecting: visible }]);
      render();
    },
    hidden(value: boolean) {
      hidden = value;
      events.get("visibilitychange")?.forEach((fn) => fn());
      render();
    },
    reduce(value: boolean) {
      motion.matches = value;
      events.get("motion:change")?.forEach((fn) => fn());
      render();
    },
    tick() {
      now += 1000 / 60;
      const pending = [...frames];
      frames.clear();
      pending.forEach(([, fn]) => fn(now));
      render();
    },
    resize() {
      resize();
    },
    contextLoss() {
      canvasEvents.get("webglcontextlost")?.({ preventDefault() {} });
      render();
    },
    replay() {
      effects.forEach((effect) => effect?.cleanup?.());
      effects.length = 0;
      render();
    },
    cleanup() {
      effects.forEach((effect) => effect?.cleanup?.());
      const result = {
        frames: frames.size,
        disposed,
        created,
        listeners:
          [...events.values()].reduce((sum, list) => sum + list.size, 0) +
          canvasEvents.size,
        observers,
        removed,
      };
      for (const [key, value] of Object.entries(original)) {
        if (value) Object.defineProperty(globalThis, key, value);
        else delete (globalThis as any)[key];
      }
      return result;
    },
  };
}

describe("navigation current component lifecycle", () => {
  test("visibility combines viewport, hidden-document and auth-pause state", () => {
    const h = mount();
    try {
      h.tick();
      expect(h.frames.size).toBe(1);
      h.intersection(false);
      expect(h.frames.size).toBe(0);
      h.hidden(true);
      h.hidden(false);
      expect(h.frames.size).toBe(0);
      h.intersection(true);
      expect(h.frames.size).toBe(1);
      h.setProps({ paused: true });
      expect(h.frames.size).toBe(0);
      h.hidden(true);
      h.intersection(true);
      expect(h.frames.size).toBe(0);
      h.hidden(false);
      expect(h.frames.size).toBe(0);
      h.setProps({ paused: false });
      expect(h.frames.size).toBe(1);
    } finally {
      const r = h.cleanup();
      expect(r.frames).toBe(0);
      expect(r.listeners).toBe(0);
      expect(r.created).toBe(r.disposed);
      expect(r.observers).toBe(r.removed);
    }
  });
  test("dynamic reduced motion stops ambient RAF and resize requests coalesce", () => {
    const h = mount();
    try {
      h.reduce(true);
      h.tick();
      expect(h.frames.size).toBe(0);
      h.resize();
      h.resize();
      h.resize();
      expect(h.frames.size).toBe(1);
      h.tick();
      expect(h.frames.size).toBe(0);
      h.reduce(false);
      expect(h.frames.size).toBe(1);
    } finally {
      h.cleanup();
    }
  });
  test("StrictMode replay owns one renderer/RAF and context loss activates CSS fallback", () => {
    const h = mount();
    try {
      h.tick();
      h.replay();
      h.tick();
      expect(h.created).toBe(2);
      expect(h.disposed).toBe(1);
      expect(h.frames.size).toBe(1);
      h.contextLoss();
      expect(h.root.props["data-gl"]).toBe("off");
      h.tick();
      expect(h.frames.size).toBe(0);
    } finally {
      const r = h.cleanup();
      expect(r.disposed).toBe(r.created);
      expect(r.listeners).toBe(0);
    }
  });
});
