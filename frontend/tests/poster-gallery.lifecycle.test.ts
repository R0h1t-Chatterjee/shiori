/** Real controller with deterministic DOM/clock doubles. Not browser or paint acceptance. */
import { describe, expect, test } from "bun:test";
import {
  createPosterEngine,
  type PosterElements,
} from "../src/features/landing/poster-gallery/posterEngine";

function setup({ reduced = false, touch = false } = {}) {
  const saved = Object.fromEntries(
    [
      "window",
      "document",
      "performance",
      "IntersectionObserver",
      "ResizeObserver",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "clearTimeout",
      "getComputedStyle",
    ].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  );
  let clock = 0,
    id = 0,
    active: any = null,
    imageAssignments = 0;
  const frames = new Map<number, (now: number) => void>(),
    timers = new Map<number, { at: number; fn: () => void }>();
  const all: Element[] = [];
  class Element {
    children: Element[] = [];
    parent: Element | null = null;
    dataset: Record<string, string> = {};
    hidden = false;
    inert = false;
    tabIndex = -1;
    textContent = "";
    className = "";
    type = "";
    alt = "";
    draggable = false;
    loading = "";
    decoding = "";
    attributes = new Map<string, string>();
    listeners = new Map<string, Set<(e: any) => void>>();
    captures = new Set<number>();
    bounds = { left: 50, top: 100, width: 1440, height: 900 };
    style: any = new Proxy(
      {},
      {
        set(target: any, key, value) {
          if (key === "cssText")
            for (const part of String(value).split(";")) {
              const colon = part.indexOf(":");
              if (colon > 0)
                target[part.slice(0, colon).trim()] = part
                  .slice(colon + 1)
                  .trim();
            }
          target[key] = value;
          return true;
        },
        get(target: any, key) {
          if (key === "setProperty")
            return (n: string, v: string) => {
              target[n] = v;
            };
          return target[key];
        },
      },
    );
    constructor() {
      all.push(this);
    }
    set src(value: string) {
      imageAssignments++;
      this.attributes.set("src", value);
    }
    get src() {
      return this.attributes.get("src") ?? "";
    }
    get offsetWidth() {
      return parseFloat(this.style.width) || 1440;
    }
    append(...children: Element[]) {
      children.forEach((child) => {
        child.parent = this;
        this.children.push(child);
      });
    }
    remove() {
      if (this.parent)
        this.parent.children = this.parent.children.filter(
          (child) => child !== this,
        );
    }
    contains(node: Element): boolean {
      return (
        this === node || this.children.some((child) => child.contains(node))
      );
    }
    setAttribute(name: string, value: string) {
      this.attributes.set(name, value);
    }
    removeAttribute(name: string) {
      this.attributes.delete(name);
    }
    addEventListener(type: string, fn: (e: any) => void) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type)!.add(fn);
    }
    removeEventListener(type: string, fn: (e: any) => void) {
      this.listeners.get(type)?.delete(fn);
    }
    emit(type: string, detail: Record<string, unknown> = {}) {
      const event = {
        type,
        target: this,
        pointerId: 1,
        isPrimary: true,
        button: 0,
        pointerType: "mouse",
        clientX: 150,
        clientY: 200,
        detail: 1,
        preventDefault() {},
        stopPropagation() {},
        ...detail,
      };
      this.listeners.get(type)?.forEach((fn) => fn(event));
      return event;
    }
    focus() {
      active = this;
    }
    setPointerCapture(pointer: number) {
      this.captures.add(pointer);
    }
    hasPointerCapture(pointer: number) {
      return this.captures.has(pointer);
    }
    releasePointerCapture(pointer: number) {
      this.captures.delete(pointer);
      this.emit("lostpointercapture", { pointerId: pointer });
    }
    getBoundingClientRect() {
      const transform = String(this.style.transform ?? "");
      const match = transform.match(/translate3d\(([-.\d]+)px,([-.\d]+)px/);
      const width = parseFloat(this.style.width) || this.bounds.width,
        height = parseFloat(this.style.height) || this.bounds.height;
      return {
        ...this.bounds,
        width,
        height,
        left: this.bounds.left + (match ? Number(match[1]) : 0),
        top: this.bounds.top + (match ? Number(match[2]) : 0),
      };
    }
  }
  const motion = {
    matches: reduced,
    listeners: new Set<() => void>(),
    addEventListener(_: string, fn: () => void) {
      this.listeners.add(fn);
    },
    removeEventListener(_: string, fn: () => void) {
      this.listeners.delete(fn);
    },
  };
  const coarse = {
    ...motion,
    matches: touch,
    listeners: new Set<() => void>(),
  };
  const documentEvents = new Element(),
    windowEvents = new Element();
  const disconnected = { intersection: false, resize: false };
  let intersection: (entries: any[]) => void = () => {};
  const globals = {
    getComputedStyle: () => ({ lineHeight: "17px", paddingTop: "0px", paddingBottom: "10px" }),
    window: {
      setTimeout: (fn: () => void, delay: number) => {
        const key = ++id;
        timers.set(key, { at: clock + delay, fn });
        return key;
      },
      clearTimeout: (key: number) => timers.delete(key),
      matchMedia: (query: string) =>
        query.includes("reduced-motion") ? motion : coarse,
      addEventListener: windowEvents.addEventListener.bind(windowEvents),
      removeEventListener: windowEvents.removeEventListener.bind(windowEvents),
    },
    clearTimeout: (key: number) => timers.delete(key),
    performance: { now: () => clock },
    document: {
      hidden: false,
      createElement: () => new Element(),
      get activeElement() {
        return active;
      },
      addEventListener: documentEvents.addEventListener.bind(documentEvents),
      removeEventListener:
        documentEvents.removeEventListener.bind(documentEvents),
    },
    requestAnimationFrame: (fn: (now: number) => void) => {
      const key = ++id;
      frames.set(key, fn);
      return key;
    },
    cancelAnimationFrame: (key: number) => frames.delete(key),
    IntersectionObserver: class {
      constructor(fn: (entries: any[]) => void) {
        intersection = fn;
      }
      observe() {
        intersection([{ isIntersecting: true }]);
      }
      disconnect() {
        disconnected.intersection = true;
      }
    },
    ResizeObserver: class {
      constructor(_: unknown) {}
      observe() {}
      disconnect() {
        disconnected.resize = true;
      }
    },
  };
  for (const [key, value] of Object.entries(globals))
    Object.defineProperty(globalThis, key, {
      value,
      writable: true,
      configurable: true,
    });
  const names = [
    "root",
    "stage",
    "grid",
    "spot",
    "focus",
    "focusImage",
    "close",
    "title",
    "year",
    "description",
    "caret",
    "entry",
    "dim",
    "accessible",
    "caption",
    "descriptionBox",
    "expand",
  ] as const;
  const el = Object.fromEntries(
    names.map((name) => [name, new Element()]),
  ) as unknown as PosterElements;
  (el.focus as any).hidden = true;
  const items = Array.from({ length: 20 }, (_, index) => ({
    id: index + 1,
    title: `Real movie ${index + 1}`,
    year: "2000",
    description: "Real catalogue synopsis.",
    src: `https://image.tmdb.org/t/p/w780/image${index}.jpg`,
  }));
  const engine = createPosterEngine(el, items, {
    suspended: false,
    forceFallback: false,
  });
  const tick = (ms: number) => {
    const end = clock + ms;
    for (let guard = 0; guard < 20000; guard++) {
      const timer = [...timers]
        .filter(([, t]) => t.at <= Math.min(end, clock + 1000 / 60))
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (timer) {
        clock = timer[1].at;
        timers.delete(timer[0]);
        timer[1].fn();
        continue;
      }
      if (clock + 1000 / 60 > end) break;
      clock += 1000 / 60;
      const batch = [...frames];
      frames.clear();
      batch.forEach(([, fn]) => fn(clock));
    }
    clock = end;
  };
  const visible = () =>
    ((el.grid as any).children as Element[]).find(
      (cell) => !cell.inert && !cell.hidden,
    )!;
  return {
    el: el as any,
    engine,
    tick,
    visible,
    items,
    frames,
    timers,
    motion,
    disconnected,
    get assignments() {
      return imageAssignments;
    },
    get active() {
      return active;
    },
    emit(
      name: keyof PosterElements,
      type: string,
      detail: Record<string, unknown> = {},
    ) {
      return (el[name] as any).emit(type, detail);
    },
    cleanup() {
      engine.destroy();
      const listenerCount = [
        el.root,
        el.stage,
        el.grid,
        el.close,
        el.dim,
        el.entry,
        el.focusImage,
        windowEvents,
        documentEvents,
      ].reduce(
        (sum, node) =>
          sum +
          [...(node as any).listeners.values()].reduce(
            (n: number, set: any) => n + set.size,
            0,
          ),
        0,
      );
      const remaining = {
        frames: frames.size,
        timers: timers.size,
        listeners: listenerCount,
        cells: (el.grid as any).children.length,
      };
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete (globalThis as any)[key];
        else Object.defineProperty(globalThis, key, value);
      }
      return remaining;
    },
  };
}

describe("poster actual controller lifecycle and gestures", () => {
  test("R03 expansion during focus flight preserves readiness/tilt and rapid artwork switching clears caption work", () => {
    const h = setup();
    try {
      const cell = h.visible();
      h.emit("stage", "pointerdown", { target: cell });
      h.emit("stage", "pointerup", { target: cell });
      h.emit("expand", "click"); // Before the original 550ms focus-ready timer.
      const full = h.el.accessible.textContent;
      h.tick(600);
      h.emit("root", "pointermove", { clientX: 1000, clientY: 550 });
      h.tick(300);
      expect(h.el.focus.style.transform).toContain("rotateX");
      expect(h.el.focus.style.transform).toContain("rotateY");
      expect(h.el.description.textContent).toBe(full);
      h.emit("root", "keydown", { key: "Escape" });
      h.tick(650);
      expect(h.el.focus.hidden).toBe(true);
      expect(h.el.expand.listeners.get("click")?.size ?? 0).toBe(0);
      h.emit("grid", "click", { target: h.visible(), detail: 0 });
      expect(h.el.focus.hidden).toBe(false);
      h.engine.suspend(true);
      h.tick(1000);
      expect(h.el.focus.hidden).toBe(true);
      expect(h.timers.size).toBe(0);
    } finally {
      expect(h.cleanup()).toEqual({ frames: 0, timers: 0, listeners: 0, cells: 0 });
    }
  });
  test("keyboard-focused artwork keeps its DOM identity and roving focus during pointer parallax", () => {
    const h = setup();
    try {
      h.emit("entry", "click");
      const focused = h.active,
        label = focused.attributes.get("aria-label");
      h.emit("root", "pointermove", { clientX: 50, clientY: 550 });
      h.tick(1000);
      expect(h.active).toBe(focused);
      expect(focused.attributes.get("aria-label")).toBe(label);
      expect(focused.tabIndex).toBe(0);
      expect(focused.inert).toBe(false);
    } finally {
      h.cleanup();
    }
  });
  test("image failure keeps geometry and real accessible identity, including the focused snapshot", () => {
    const h = setup();
    try {
      const cell = h.visible(),
        label = cell.attributes.get("aria-label"),
        width = cell.style.width;
      cell.children[0]!.emit("error");
      expect(cell.dataset.failed).toBe("true");
      expect(cell.style.width).toBe(width);
      expect(cell.attributes.get("aria-label")).toBe(label);
      h.emit("stage", "pointerdown", { target: cell });
      h.emit("stage", "pointerup", { target: cell });
      const name = h.el.focus.attributes.get("aria-label");
      h.items.forEach((item) => {
        item.title = "Changed underlying pool data";
      });
      h.el.focusImage.emit("error");
      h.tick(800);
      expect(h.el.focus.dataset.failed).toBe("true");
      expect(h.el.focus.attributes.get("aria-label")).toBe(name);
      expect(h.el.accessible.textContent).toBe("Real catalogue synopsis.");
    } finally {
      h.cleanup();
    }
  });
  test("tiny pointer movement reuses imagery and only primary quick clicks focus real metadata", () => {
    const h = setup();
    try {
      h.tick(100);
      const before = h.assignments,
        cell = h.visible();
      h.emit("root", "pointermove", { clientX: 770, clientY: 550 });
      h.tick(600);
      expect(h.assignments).toBe(before);
      h.emit("stage", "pointerdown", { target: cell, isPrimary: false });
      h.emit("stage", "pointerup", { target: cell, isPrimary: false });
      expect(h.el.focus.hidden).toBe(true);
      h.emit("stage", "pointerdown", { target: cell });
      h.tick(30);
      h.emit("stage", "pointerup", { target: cell });
      expect(h.el.focus.hidden).toBe(false);
      expect(h.el.focus.attributes.get("aria-label")).toContain("Real movie");
      expect(h.el.accessible.textContent).toBe("Real catalogue synopsis.");
      h.tick(800);
      h.emit("root", "keydown", { key: "Escape" });
      h.tick(700);
      expect(h.el.focus.hidden).toBe(true);
      expect(h.active).not.toBe(h.el.close);
    } finally {
      expect(h.cleanup()).toEqual({
        frames: 0,
        timers: 0,
        listeners: 0,
        cells: 0,
      });
    }
  });
  test("drag release survives normal lost capture, then inertia actually settles", () => {
    const h = setup();
    try {
      const cell = h.visible();
      h.emit("stage", "pointerdown", { target: cell });
      h.tick(16);
      h.emit("root", "pointermove", {
        target: cell,
        clientX: 250,
        clientY: 200,
      });
      h.tick(16);
      h.emit("root", "pointermove", {
        target: cell,
        clientX: 350,
        clientY: 200,
      });
      h.emit("stage", "pointerup", {
        target: cell,
        clientX: 350,
        clientY: 200,
      });
      const before = h.el.grid.children[0].style.transform;
      h.tick(300);
      expect(h.el.focus.hidden).toBe(true);
      expect(h.el.grid.children[0].style.transform).not.toBe(before);
      h.tick(8000);
      expect(h.frames.size).toBe(0);
      expect(Number(h.el.root.dataset.cells)).toBeLessThanOrEqual(600);
    } finally {
      h.cleanup();
    }
  });
  test("cancelled capture never focuses or continues throwing", () => {
    const h = setup();
    try {
      const cell = h.visible();
      h.emit("stage", "pointerdown", { target: cell });
      h.tick(16);
      h.emit("root", "pointermove", {
        target: cell,
        clientX: 200,
        clientY: 250,
      });
      h.tick(16);
      h.emit("stage", "pointercancel", { target: cell });
      h.emit("stage", "pointerup", { target: cell });
      h.tick(3000);
      expect(h.el.focus.hidden).toBe(true);
      expect(h.frames.size).toBe(0);
      expect(h.el.root.dataset.dragging).toBe("false");
    } finally {
      h.cleanup();
    }
  });
  test("hold zoom pulls back without turning release into a focus click", () => {
    const h = setup();
    try {
      const cell = h.visible();
      h.emit("stage", "pointerdown", { target: cell });
      h.tick(600);
      expect(parseFloat(cell.style.width)).toBeLessThan(150);
      h.emit("stage", "pointerup", { target: cell });
      h.tick(1200);
      expect(parseFloat(cell.style.width)).toBeCloseTo(200, 1);
      expect(h.el.focus.hidden).toBe(true);
      expect(h.timers.size).toBe(0);
    } finally {
      h.cleanup();
    }
  });
  test("vertical touch intent yields to page scroll, without capture or accidental focus", () => {
    const h = setup({ touch: true });
    try {
      const cell = h.visible();
      h.emit("stage", "pointerdown", { target: cell, pointerType: "touch" });
      h.emit("root", "pointermove", {
        target: cell,
        pointerType: "touch",
        clientX: 152,
        clientY: 240,
      });
      h.emit("stage", "pointerup", { target: cell, pointerType: "touch" });
      h.tick(500);
      expect(h.el.focus.hidden).toBe(true);
      expect(h.el.stage.captures.size).toBe(0);
    } finally {
      h.cleanup();
    }
  });
  test("suspension during return cancels timers and can resume; runtime reduced motion stops motion", () => {
    const h = setup();
    try {
      const cell = h.visible();
      h.emit("stage", "pointerdown", { target: cell });
      h.emit("stage", "pointerup", { target: cell });
      h.tick(700);
      h.emit("root", "keydown", { key: "Escape" });
      h.engine.suspend(true);
      h.tick(1000);
      expect(h.el.focus.hidden).toBe(true);
      expect(h.timers.size).toBe(0);
      expect(h.frames.size).toBe(0);
      h.engine.suspend(false);
      h.tick(100);
      h.motion.matches = true;
      h.motion.listeners.forEach((fn) => fn());
      h.tick(1000);
      expect(h.frames.size).toBe(0);
    } finally {
      expect(h.cleanup()).toEqual({
        frames: 0,
        timers: 0,
        listeners: 0,
        cells: 0,
      });
    }
  });
});
