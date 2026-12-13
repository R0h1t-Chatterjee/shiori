/** Current-source hook/handler harness. No browser, native ordering or paint claim. */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

type Node = { type: unknown; props: Record<string, any>; children: any[] };
function compiled(path: string, name: string) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  return new Bun.Transpiler({
    loader: "tsx",
    tsconfig: { compilerOptions: { jsx: "react" } },
  })
    .transformSync(source)
    .replace(/^import[\s\S]*?from\s+["'][^"']+["'];?\s*/gm, "")
    .replace(/^import\s*["'][^"']+["'];?\s*/gm, "")
    .replace(`export default function ${name}`, `function ${name}`)
    .replaceAll("import.meta.env.DEV", "true");
}

function harness(kind: "auth" | "hero" = "auth", reduced = false) {
  const saved = Object.fromEntries(
    [
      "window",
      "document",
      "HTMLElement",
      "IntersectionObserver",
      "requestAnimationFrame",
      "cancelAnimationFrame",
    ].map((key) => [key, (globalThis as any)[key]]),
  );
  let activeElement: any = null,
    dirty = true,
    cursor = 0,
    clock = 0,
    nextTimer = 0;
  let tree: Node,
    props: Record<string, any> = { mode: null };
  let preview: string | null = null;
  const values: any[] = [],
    effects: { deps: any[]; cleanup?: () => void }[] = [],
    pending: (() => void)[] = [];
  const timers = new Map<number, { at: number; callback: () => void }>();
  const navigations: any[] = [];
  const dialog = {
    open: false,
    style: { setProperty() {}, removeProperty() {} },
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
    querySelectorAll: () => [],
  };
  class ElementStub {
    isConnected = true;
    focus() {
      activeElement = this;
    }
    getClientRects() {
      return [1];
    }
    closest() {
      return null;
    }
  }
  const element = new ElementStub();
  const container = {
    parentElement: { addEventListener() {}, removeEventListener() {} },
  };
  const schedule = (callback: () => void, delay = 0) => {
    const id = ++nextTimer;
    timers.set(id, { at: clock + delay, callback });
    return id;
  };
  Object.assign(globalThis, {
    HTMLElement: ElementStub,
    window: {
      setTimeout: schedule,
      clearTimeout: (id: number) => timers.delete(id),
      innerHeight: 800,
      visualViewport: undefined,
      matchMedia: () => ({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      }),
      addEventListener() {},
      removeEventListener() {},
    },
    document: {
      body: { style: { overflow: "auto" } },
      documentElement: { style: { scrollbarGutter: "" } },
      get activeElement() {
        return activeElement;
      },
      title: "SHIORI",
      querySelector: () => element,
      hidden: false,
      addEventListener() {},
      removeEventListener() {},
    },
    IntersectionObserver: class {
      constructor(private callback: (entries: any[]) => void) {}
      observe() {
        this.callback([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
    requestAnimationFrame: (callback: () => void) => schedule(callback, 16),
    cancelAnimationFrame: (id: number) => timers.delete(id),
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
        if (!Object.is(values[slot], next)) {
          values[slot] = next;
          dirty = true;
        }
      },
    ];
  };
  const useEffect = (callback: () => void | (() => void), deps: any[]) => {
    const slot = cursor++,
      previous = effects[slot];
    if (!previous || deps.some((dep, i) => !Object.is(dep, previous.deps[i]))) {
      pending.push(() => {
        previous?.cleanup?.();
        const cleanup = callback();
        effects[slot] = {
          deps,
          ...(typeof cleanup === "function" ? { cleanup } : {}),
        };
      });
    }
  };
  const createElement = (type: any, input: any, ...children: any[]): Node => {
    const nodeProps = input ?? {};
    if (nodeProps.ref)
      nodeProps.ref.current =
        type === "dialog" ? dialog : type === "div" ? container : element;
    return {
      type,
      props: nodeProps,
      children: children
        .flat(Infinity)
        .filter((child) => child != null && child !== false),
    };
  };
  const names = [
    "React",
    "useEffect",
    "useLayoutEffect",
    "useRef",
    "useState",
    "useId",
    "useLocation",
    "useNavigate",
    "useReducedMotion",
    "resumeMemberSession",
    "Link",
    "AuthGlass",
    "AuthForm",
    "AdminAuthForm",
    "PasskeyPanel",
  ];
  const authComponent = () =>
    new Function(
      ...names,
      `${compiled("../src/features/auth/AuthDialog.tsx", "AuthDialog")}; return AuthDialog;`,
    )(
      { createElement },
      useEffect,
      useEffect,
      useRef,
      useState,
      () => `id-${cursor++}`,
      () => ({ key: "unchanged", state: null, search: "" }),
      () =>
        (...args: any[]) =>
          navigations.push(args),
      () => reduced,
      async () => false,
      "Link",
      "AuthGlass",
      "AuthForm",
      "AdminAuthForm",
      "PasskeyPanel",
    );
  const heroComponent = () =>
    new Function(
      "React",
      "Component",
      "lazy",
      "Suspense",
      "useCallback",
      "useEffect",
      "useRef",
      "useState",
      "useGpuSupport",
      "HeroFallback",
      "HeroGlyphField",
      "SpiralGallery",
      `${compiled("../src/features/landing/HeroScene.tsx", "HeroScene")}; return HeroScene;`,
    )(
      { createElement },
      class {},
      () => "GlassCanvas",
      "Suspense",
      (callback: any) => callback,
      useEffect,
      useRef,
      useState,
      () => "supported",
      "HeroFallback",
      "HeroGlyphField",
      "SpiralGallery",
    );
  const component = kind === "auth" ? authComponent() : heroComponent();
  const render = () => {
    let iterations = 0;
    do {
      if (++iterations > 30) throw Error("Render did not settle");
      dirty = false;
      cursor = 0;
      tree = component(props);
      pending.splice(0).forEach((callback) => callback());
    } while (dirty);
  };
  const update = (view: string | null) => {
    preview = view;
    props = {
      mode: view === "passkey" ? "signin" : view,
      previewView: view,
      onPreviewView: update,
      onPreviewDismiss: () => update(null),
    };
    dirty = true;
    render();
  };
  const nodes = (node = tree): Node[] => [
    node,
    ...node.children
      .filter(
        (child): child is Node => typeof child === "object" && "type" in child,
      )
      .flatMap((child) => nodes(child)),
  ];
  render();
  return {
    update,
    nodes,
    dialog,
    navigations,
    get preview() {
      return preview;
    },
    get tree() {
      return tree;
    },
    get timerCount() {
      return timers.size;
    },
    tick(ms: number) {
      const target = clock + ms;
      for (;;) {
        const next = [...timers]
          .filter(([, value]) => value.at <= target)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        clock = next[1].at;
        timers.delete(next[0]);
        next[1].callback();
        render();
      }
      clock = target;
    },
    dispose() {
      effects.forEach((effect) => effect?.cleanup?.());
      // Focus restoration intentionally survives modal closure; flush its RAF.
      for (const timer of timers.values()) timer.callback();
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete (globalThis as any)[key];
        else (globalThis as any)[key] = value;
      }
    },
  };
}

describe("ECLIPSE current dialog lifecycle", () => {
  test("retained glass observes a stable container and mounts its canvas on desktop", () => {
    const h = harness("hero");
    try {
      expect(h.tree.props["aria-hidden"]).toBeUndefined();
      expect(h.nodes().some((node) => node.type === "GlassCanvas")).toBe(true);
      expect(
        h.nodes().filter((node) => node.type === "GlassCanvas"),
      ).toHaveLength(1);
      expect(h.nodes().some((node) => node.type === "SpiralGallery")).toBe(
        false,
      );
    } finally {
      h.dispose();
    }
  });
  test("controlled preview dismisses and reopens on the same router location", () => {
    const h = harness();
    try {
      h.update("signin");
      expect(h.dialog.open).toBe(true);
      h.nodes()
        .find((node) => node.props["aria-label"] === "Close authentication")!
        .props.onClick();
      h.tick(179);
      expect(h.dialog.open).toBe(true);
      h.tick(1);
      expect(h.preview).toBeNull();
      expect(h.dialog.open).toBe(false);
      h.update("signin");
      expect(h.dialog.open).toBe(true);
      expect(h.tree.props["data-closing"]).toBe(false);
      expect(
        h.nodes().find((node) => node.type === "AuthForm")!.props.active,
      ).toBe(true);
      h.nodes()
        .find((node) => node.props["aria-label"] === "Close authentication")!
        .props.onClick();
      h.tick(180);
      expect(h.dialog.open).toBe(false);
      expect(h.navigations).toEqual([]);
    } finally {
      h.dispose();
    }
  });
  test("controlled passkey preview password fallback changes the view without authentication", () => {
    const h = harness();
    try {
      h.update("passkey");
      h.tick(300);
      h.nodes()
        .find((node) => node.type === "PasskeyPanel")!
        .props.onBack();
      h.tick(300);
      expect(h.preview).toBe("signin");
      expect(h.nodes().some((node) => node.type === "AuthForm")).toBe(true);
      expect(h.navigations).toEqual([]);
    } finally {
      h.dispose();
    }
  });
  test("closing during a mode transition cancels pending mode timers", () => {
    const h = harness();
    try {
      h.update("signin");
      h.update("signup");
      h.nodes()
        .find((node) => node.props["aria-label"] === "Close authentication")!
        .props.onClick();
      h.tick(300);
      expect(h.dialog.open).toBe(false);
      expect(h.timerCount).toBe(0);
      h.update("signin");
      expect(
        h.nodes().find((node) => node.type === "AuthForm")!.props.active,
      ).toBe(true);
    } finally {
      h.dispose();
    }
  });
  test("member switch hands off while inactive and reverses without stale timers", () => {
    const h = harness();
    try {
      h.update("signin"); h.update("signup");
      let shell = h.nodes().find(node => node.type === "AuthGlass")!;
      expect(shell.props.target).toBe("signup"); expect(shell.props.phase).toBe("exit");
      expect(h.nodes().find(node => node.type === "AuthForm")!.props.active).toBe(false);
      h.tick(850); shell = h.nodes().find(node => node.type === "AuthGlass")!;
      expect(shell.props.view).toBe("signup"); expect(shell.props.phase).toBe("enter");
      h.update("signin"); h.tick(850);
      shell = h.nodes().find(node => node.type === "AuthGlass")!;
      expect(shell.props.view).toBe("signin"); expect(shell.props.phase).toBe("enter");
      h.tick(850); expect(h.nodes().find(node => node.type === "AuthForm")!.props.active).toBe(true);
      expect(h.timerCount).toBe(0);
    } finally { h.dispose(); }
  });
  test("rapid reversal cancels the previous handoff", () => {
    const h = harness();
    try {
      h.update("signin"); h.update("signup"); h.tick(200); h.update("signin");
      expect(h.nodes().find(node => node.type === "AuthForm")!.props.active).toBe(false);
      h.tick(1700);
      expect(h.nodes().find(node => node.type === "AuthGlass")!.props.view).toBe("signin");
      expect(h.nodes().find(node => node.type === "AuthForm")!.props.active).toBe(true);
      expect(h.timerCount).toBe(0);
    } finally { h.dispose(); }
  });
  test("reduced motion switches immediately without timers", () => {
    const h = harness("auth", true);
    try {
      h.update("signin"); h.update("signup");
      const shell = h.nodes().find(node => node.type === "AuthGlass")!;
      expect(shell.props.view).toBe("signup"); expect(shell.props.phase).toBe("idle");
      expect(h.nodes().find(node => node.type === "AuthForm")!.props.active).toBe(true);
      expect(h.timerCount).toBe(0);
    } finally { h.dispose(); }
  });
});
