/** Deterministic handler harness; not a browser, paint, native-ordering or touch acceptance test. */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import * as physics from "../src/components/navigation/lensPhysics";
const source = readFileSync(
  new URL(
    "../src/components/navigation/useLiquidGlassPhysics.ts",
    import.meta.url,
  ),
  "utf8",
)
  .replace(/^import[\s\S]*?from\s+["'][^"']+["'];\s*/gm, "")
  .replace(
    "export function useLiquidGlassPhysics",
    "function useLiquidGlassPhysics",
  );
const js = new Bun.Transpiler({ loader: "ts" }).transformSync(source);
function harness() {
  const saved = Object.fromEntries(
    [
      "window",
      "document",
      "matchMedia",
      "ResizeObserver",
      "requestAnimationFrame",
      "cancelAnimationFrame",
    ].map((key) => [key, (globalThis as Record<string, unknown>)[key]]),
  );
  const effects: (() => void | (() => void))[] = [],
    frames = new Map<number, FrameRequestCallback>(),
    listeners = new Map<string, () => void>(),
    commits: number[] = [],
    captures: string[] = [];
  let nextFrame = 0,
    resize = () => {},
    reduced = false,
    motion = () => {},
    captureOwner = "";
  const style = () => ({
    setProperty(name: string, value: string) {
      (this as Record<string, unknown>)[name] = value;
    },
  });
  const bar = {
    style: style(),
    getBoundingClientRect: () => ({ width: 610, height: 64, left: 0 }),
    setPointerCapture: () => {
      captureOwner = "bar";
      captures.push("bar");
    },
    hasPointerCapture: () => captureOwner === "bar",
    releasePointerCapture: () => {
      captureOwner = "";
    },
  };
  const link = {
    closest: () => link,
    setPointerCapture: () => {
      captureOwner = "link";
      captures.push("link");
    },
  };
  const media = {
    get matches() {
      return reduced;
    },
    addEventListener: (_: string, fn: () => void) => {
      motion = fn;
    },
    removeEventListener: () => {},
  };
  Object.assign(globalThis, {
    window: {
      addEventListener: (key: string, fn: () => void) => listeners.set(key, fn),
      removeEventListener: (key: string) => listeners.delete(key),
    },
    document: {
      hidden: false,
      addEventListener: (key: string, fn: () => void) => listeners.set(key, fn),
      removeEventListener: (key: string) => listeners.delete(key),
    },
    matchMedia: () => media,
    ResizeObserver: class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    },
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      frames.set(++nextFrame, callback);
      return nextFrame;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  });
  const factory = new Function(
    "useRef",
    "useEffect",
    ...Object.keys(physics),
    `${js};return useLiquidGlassPhysics;`,
  );
  const hook = factory(
    (current: unknown) => ({ current }),
    (effect: () => void | (() => void)) => effects.push(effect),
    ...Object.values(physics),
  );
  const api = hook(0, 6, (i: number) => commits.push(i));
  api.bar.current = bar;
  api.lens.current = { style: style() };
  api.base.current = { style: style() };
  api.accent.current = { style: style() };
  const cleanups = effects.map((effect) => effect());
  let now = performance.now();
  function flush(limit = 180) {
    for (let i = 0; i < limit && frames.size; i++) {
      const batch = [...frames.values()];
      frames.clear();
      now += 16;
      batch.forEach((fn) => fn(now));
    }
  }
  flush();
  function event(x: number, extras = {}) {
    return {
      isPrimary: true,
      button: 0,
      pointerType: "mouse",
      pointerId: 1,
      clientX: x,
      clientY: 10,
      currentTarget: bar,
      target: link,
      ...extras,
    };
  }
  function click() {
    let prevented = false;
    api.events.onClickCapture({
      detail: 1,
      preventDefault: () => {
        prevented = true;
      },
      stopPropagation: () => {},
    });
    return prevented;
  }
  return {
    api,
    commits,
    captures,
    event,
    click,
    resize: () => {
      resize();
      flush(1);
    },
    flush,
    frames,
    setReduced: () => {
      reduced = true;
      motion();
      flush();
    },
    cleanup: () => {
      cleanups.forEach((fn) => fn?.());
      Object.assign(globalThis, saved);
    },
  };
}
describe("member gesture lifecycle (handler-level)", () => {
  test("drag keeps original link capture, projects once and suppresses the duplicate native click", () => {
    const h = harness();
    try {
      h.api.events.onPointerDown(h.event(55));
      h.api.events.onPointerMove(h.event(255));
      h.flush(6);
      h.api.events.onPointerUp(h.event(255));
      expect(h.captures).toEqual(["link", "link"]);
      expect(h.commits).toEqual([2]);
      expect(h.click()).toBe(true);
      expect(h.click()).toBe(false);
    } finally {
      h.cleanup();
    }
  });
  test.each(["onPointerCancel", "onLostPointerCapture"])(
    "%s returns to the active route without committing",
    (kind) => {
      const h = harness();
      try {
        h.api.events.onPointerDown(h.event(55));
        h.api.events.onPointerMove(h.event(255));
        h.api.events[kind](h.event(255));
        h.api.events.onPointerUp(h.event(255));
        expect(h.commits).toEqual([]);
        expect(h.click()).toBe(true);
      } finally {
        h.cleanup();
      }
    },
  );
  test("resize cancellation cannot activate the native link afterward", () => {
    const h = harness();
    try {
      h.api.events.onPointerDown(h.event(55));
      h.resize();
      h.api.events.onPointerUp(h.event(55));
      expect(h.commits).toEqual([]);
      expect(h.click()).toBe(true);
    } finally {
      h.cleanup();
    }
  });
  test("vertical touch movement relinquishes selection without navigation", () => {
    const h = harness();
    try {
      h.api.events.onPointerDown(h.event(55, { pointerType: "touch" }));
      h.api.events.onPointerMove(
        h.event(56, { pointerType: "touch", clientY: 50 }),
      );
      h.api.events.onPointerUp(h.event(56));
      expect(h.captures).toEqual([]);
      expect(h.commits).toEqual([]);
      expect(h.click()).toBe(true);
    } finally {
      h.cleanup();
    }
  });
  test("modified and non-primary presses leave normal link behavior untouched", () => {
    const h = harness();
    try {
      h.api.events.onPointerDown(h.event(55, { metaKey: true }));
      h.api.events.onPointerMove(h.event(255));
      h.api.events.onPointerUp(h.event(255));
      h.api.events.onPointerDown(h.event(55, { isPrimary: false }));
      expect(h.commits).toEqual([]);
      expect(h.captures).toEqual([]);
      expect(h.click()).toBe(false);
    } finally {
      h.cleanup();
    }
  });
  test("runtime reduced motion removes magnification and lift, and cleanup cancels RAF", () => {
    const h = harness();
    try {
      h.api.events.onPointerDown(h.event(55));
      h.flush(10);
      expect(Number(h.api.lens.current.style["--lift"])).toBeGreaterThan(0);
      h.setReduced();
      expect(h.api.lens.current.style["--lift"]).toBe("0");
      h.api.events.onPointerMove(h.event(255));
    } finally {
      h.cleanup();
    }
    expect(h.frames.size).toBe(0);
  });
});
