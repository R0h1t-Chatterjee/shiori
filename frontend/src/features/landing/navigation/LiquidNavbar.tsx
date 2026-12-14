/**
 * Landing navigation adapted from the supplied reference.
 * Adapted from the complete owner-supplied source. See THIRD_PARTY_NOTICES.md.
 */
import * as React from "react";
import {
  advanceNavigation,
  makeNavigationState,
  navigationRipple,
  navigationTarget,
  NAVIGATION_CONFIG,
} from "./navigationPhysics";
import { createNavigationGL } from "./navigationGL";
import "./navigation.css";

export type NimbusFx = "none";
export interface LiquidNavItem {
  label: string;
  href?: string;
  icon?: React.ReactNode;
  fx?: NimbusFx;
}
export interface LiquidNavbarProps {
  items: LiquidNavItem[];
  active?: number;
  defaultActive?: number;
  onChange?: (index: number, item: LiquidNavItem) => void;
  tone?: "light" | "dark";
  className?: string;
  style?: React.CSSProperties;
  paused?: boolean;
  forceFallback?: boolean;
  referenceTone?: boolean;
  sound?: false;
}
const icon = (children: React.ReactNode) => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    aria-hidden="true"
  >
    {children}
  </svg>
);
export const NimbusIcons = {
  home: icon(
    <>
      <path d="M3.5 11.2 12 4l8.5 7.2" />
      <path d="M6 9.6V20h12V9.6" />
    </>,
  ),
  features: icon(
    <>
      <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
    </>,
  ),
  workflow: icon(<path d="M4 5h16M4 12h16M4 19h16" />),
};

export function LiquidNavbar({
  items,
  active,
  defaultActive = 0,
  onChange,
  tone = "dark",
  className = "",
  style,
  paused = false,
  forceFallback = false,
  referenceTone = false,
}: LiquidNavbarProps) {
  const [inner, setInner] = React.useState(defaultActive);
  const current = Math.max(0, Math.min(items.length - 1, active ?? inner));
  const nav = React.useRef<HTMLElement>(null),
    canvas = React.useRef<HTMLCanvasElement>(null);
  const drop = React.useRef<HTMLSpanElement>(null),
    links = React.useRef<(HTMLElement | null)[]>([]);
  const state = React.useRef(makeNavigationState());
  const renderer = React.useRef<ReturnType<typeof createNavigationGL>>(null);
  const live = React.useRef(false),
    visible = React.useRef(true),
    documentVisible = React.useRef(true);
  const pausedRef = React.useRef(paused),
    currentRef = React.useRef(current),
    toneRef = React.useRef(tone);
  const frame = React.useRef(0),
    last = React.useRef(0),
    needsMeasure = React.useRef(false);
  const [glReady, setGlReady] = React.useState(false),
    [refract, setRefract] = React.useState(false);
  const id = `navigation-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  pausedRef.current = paused;
  currentRef.current = current;
  toneRef.current = tone;
  const available = React.useCallback(
    () =>
      live.current &&
      visible.current &&
      documentVisible.current &&
      !pausedRef.current,
    [],
  );
  const draw = React.useCallback(() => {
    const s = state.current;
    if (renderer.current) {
      try {
        if (renderer.current.draw(s, toneRef.current === "dark")) return;
      } catch {
        /* A runtime failure immediately exposes the CSS indicator. */
      }
      renderer.current.dispose();
      renderer.current = null;
      setGlReady(false);
      setRefract(false);
    }
    if (!drop.current) return;
    const separation = Math.abs(s.a.x - s.b.x);
    const thin = Math.min(separation / (2 * (s.q + s.t.r) || 1), 1);
    const radius = s.t.r * (1 - 0.3 * thin);
    drop.current.style.width = `${separation + 2 * (s.q + radius)}px`;
    drop.current.style.transform = `translateX(${Math.min(s.a.x, s.b.x) - s.q - radius - NAVIGATION_CONFIG.padding}px) scaleY(${s.sy.s})`;
  }, []);
  const measure = React.useCallback(() => {
    const element = nav.current,
      item = links.current[currentRef.current];
    if (!element || !item || !element.offsetWidth || !element.offsetHeight)
      return;
    navigationTarget(
      state.current,
      {
        width: item.offsetWidth,
        height: item.offsetHeight,
        left: item.offsetLeft,
        top: item.offsetTop,
        navWidth: element.offsetWidth,
        navHeight: element.offsetHeight,
      },
      performance.now(),
    );
    if (canvas.current) {
      const dpr = Math.min(window.devicePixelRatio || 1, NAVIGATION_CONFIG.maxDpr);
      const width = element.offsetWidth + NAVIGATION_CONFIG.padding * 2,
        height = element.offsetHeight + NAVIGATION_CONFIG.padding * 2;
      if (
        canvas.current.width !== Math.round(width * dpr) ||
        canvas.current.height !== Math.round(height * dpr)
      ) {
        canvas.current.width = Math.round(width * dpr);
        canvas.current.height = Math.round(height * dpr);
        canvas.current.style.width = `${width}px`;
        canvas.current.style.height = `${height}px`;
      }
    }
    if (state.current.reduce)
      advanceNavigation(state.current, 0, performance.now());
    draw();
  }, [draw]);
  const wake = React.useCallback(() => {
    if (!available() || frame.current) return;
    last.current = performance.now();
    const tick = (now: number) => {
      frame.current = 0;
      if (!available()) return;
      if (needsMeasure.current) {
        needsMeasure.current = false;
        measure();
      }
      advanceNavigation(state.current, (now - last.current) / 1000, now);
      last.current = now;
      draw();
      // Retain the original ambient surface while visible. CSS fallback needs
      // frames only for an active spring; reduced motion draws only on changes.
      const s = state.current;
      const busy =
        s.moving || s.rips.length > 0 || s.sats.length > 0 || s.mouse.s > 0.01;
      if (available() && !s.reduce && (renderer.current || busy))
        frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [available, draw, measure]);

  React.useLayoutEffect(() => {
    measure();
    wake();
  }, [current, items.length, measure, wake]);
  React.useEffect(() => {
    live.current = true;
    const element = canvas.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = window.matchMedia("(pointer: coarse)");
    let intersects = true;
    documentVisible.current = !document.hidden;
    const supportsSvg = () =>
      !forceFallback &&
      !motion.matches &&
      !pointer.matches &&
      typeof CSS !== "undefined" &&
      CSS.supports("backdrop-filter", "url(#a)") &&
      /Chrome\/|Chromium\/|Edg\//.test(navigator.userAgent) &&
      !/Firefox\//.test(navigator.userAgent);
    const pauseOrWake = () => {
      visible.current = intersects;
      documentVisible.current = !document.hidden;
      if (available()) wake();
      else {
        cancelAnimationFrame(frame.current);
        frame.current = 0;
        state.current.mouse.on = false;
      }
    };
    const preferences = () => {
      state.current.reduce = motion.matches;
      state.current.mouse.on = false;
      if (motion.matches) {
        advanceNavigation(state.current, 0, performance.now());
        cancelAnimationFrame(frame.current);
        frame.current = 0;
      }
      setRefract(supportsSvg() && !!renderer.current);
      measure();
      pauseOrWake();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      renderer.current?.dispose();
      renderer.current = null;
      setGlReady(false);
      setRefract(false);
      draw();
      pauseOrWake();
    };
    renderer.current =
      !forceFallback && element
        ? createNavigationGL(element, import.meta.env.DEV && referenceTone)
        : null;
    setGlReady(!!renderer.current);
    element?.addEventListener("webglcontextlost", lost);
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            intersects = !!entry?.isIntersecting;
            pauseOrWake();
          });
    if (nav.current) observer?.observe(nav.current);
    const resize = () => {
      needsMeasure.current = true;
      wake();
    };
    const ro =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    if (nav.current) ro?.observe(nav.current);
    links.current.forEach((link) => {
      if (link) ro?.observe(link);
    });
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", pauseOrWake);
    motion.addEventListener("change", preferences);
    pointer.addEventListener("change", preferences);
    preferences();
    return () => {
      live.current = false;
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      renderer.current?.dispose();
      renderer.current = null;
      observer?.disconnect();
      ro?.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", pauseOrWake);
      motion.removeEventListener("change", preferences);
      pointer.removeEventListener("change", preferences);
      element?.removeEventListener("webglcontextlost", lost);
      // A StrictMode replay gets fresh physics and GPU ownership.
      state.current = makeNavigationState();
    };
  }, [
    forceFallback,
    referenceTone,
    items.length,
    available,
    draw,
    measure,
    wake,
  ]);
  React.useEffect(() => {
    if (paused) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      state.current.mouse.on = false;
    } else {
      measure();
      wake();
    }
  }, [paused, tone, measure, wake]);

  const local = (x: number, y: number) => {
    const rect = nav.current?.getBoundingClientRect();
    return {
      x: x - (rect?.left ?? 0) + NAVIGATION_CONFIG.padding,
      y: y - (rect?.top ?? 0) + NAVIGATION_CONFIG.padding,
    };
  };
  const ripple = (x: number, y: number, amp: number) => {
    navigationRipple(state.current, x, y, amp);
    wake();
  };
  return (
    <nav
      ref={nav}
      className={`landing-nav ${className}`}
      aria-label="Landing sections"
      data-tone={tone}
      data-gl={glReady ? "on" : "off"}
      data-refract={refract ? "on" : "off"}
      data-reference-tone={import.meta.env.DEV && referenceTone}
      style={
        {
          ...style,
          "--landing-nav-refraction": `url("#${id}")`,
        } as React.CSSProperties
      }
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse" || paused || state.current.reduce)
          return;
        const p = local(event.clientX, event.clientY);
        state.current.mouse.x = p.x;
        state.current.mouse.y = p.y;
        state.current.mouse.on = true;
        wake();
      }}
      onPointerLeave={() => {
        state.current.mouse.on = false;
        wake();
      }}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0 || paused) return;
        const p = local(event.clientX, event.clientY);
        ripple(p.x, p.y, 0.8);
      }}
      onKeyDown={(event) => {
        if (
          !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) ||
          !items.length
        )
          return;
        const index = links.current.indexOf(event.target as HTMLAnchorElement);
        if (index < 0) return;
        event.preventDefault();
        const next =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? items.length - 1
              : (index + (event.key === "ArrowRight" ? 1 : -1) + items.length) %
                items.length;
        links.current[next]?.focus();
        // Navigation links follow ordinary activation semantics: arrows move focus,
        // Enter activates the link exactly once.
      }}
    >
      <svg width="0" height="0" className="navigation-defs" aria-hidden="true">
        <filter
          id={id}
          x="0"
          y="0"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.006 0.02"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feGaussianBlur in="noise" stdDeviation="2" result="soft" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="soft"
            scale="60"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
      <span className="landing-navigation-glass" aria-hidden="true" />
      <canvas ref={canvas} className="navigation-water" aria-hidden="true" />
      <span ref={drop} className="landing-nav-drop" aria-hidden="true" />
      {items.map((item, index) => {
        const props = {
          ref: (element: HTMLElement | null) => {
            links.current[index] = element;
          },
          className: "navigation-item",
          "aria-current": index === current ? ("location" as const) : undefined,
          onClick: (event: React.MouseEvent<HTMLElement>) => {
            if (
              paused ||
              event.button !== 0 ||
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey ||
              event.defaultPrevented
            )
              return;
            if (event.detail === 0) {
              const element = links.current[index];
              if (element)
                ripple(
                  NAVIGATION_CONFIG.padding +
                    element.offsetLeft +
                    element.offsetWidth / 2,
                  state.current.t.cy,
                  0.8,
                );
            }
            if (active === undefined) setInner(index);
            onChange?.(index, item);
          },
        };
        const content = (
          <>
            {item.icon && <span className="navigation-icon">{item.icon}</span>}
            <span>{item.label}</span>
          </>
        );
        return item.href ? (
          <a key={item.href} {...props} href={item.href}>
            {content}
          </a>
        ) : (
          <button key={`${item.label}:${index}`} {...props} type="button">
            {content}
          </button>
        );
      })}
    </nav>
  );
}
export { LiquidNavbar as Component };
export default LiquidNavbar;
