import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  POSTER_GALLERY,
  arcTransform,
  frameEase,
  gestureIntent,
  itemIndex,
  pinnedOffset,
  poolShape,
  rebaseOffset,
  throwStep,
} from "../src/features/landing/poster-gallery/posterPhysics";
import { posterArtwork } from "../src/features/landing/poster-gallery/posterArtwork";
import {
  advanceNavigation,
  makeNavigationState,
  navigationRipple,
  navigationTarget,
  NAVIGATION_CONFIG,
} from "../src/features/landing/navigation/navigationPhysics";
import { activeLandingSection } from "../src/features/landing/navigation/useLandingSections";
import { LiquidNavbar } from "../src/features/landing/navigation/LiquidNavbar";

describe("poster reference geometry and corrected finite motion", () => {
  test("baseline constants and horizontal arc match the supplied reference", () => {
    expect(POSTER_GALLERY).toMatchObject({
      cellSize: 200,
      cellPadding: 10,
      gap: 12,
      arcAmount: 0.6,
      arcMaxAngleDeg: 28,
      edgeFade: 0.25,
      parallaxStrength: 0.1,
      parallaxEase: 0.12,
      throwFriction: 0.92,
      throwVelocityScale: 1,
      throwMinSpeed: 80,
      throwMaxSpeed: 2500,
      zoomValue: 0.7,
      dragThreshold: 4,
      pressZoomDelay: 120,
      perspective: 1000,
      spotlightRadius: 340,
      focusMovement: 550,
      focusTransform: 600,
    });
    expect(arcTransform(720, 1440)).toMatchObject({
      z: -0,
      yaw: -0,
      scale: 1,
      opacity: 1,
    });
    const left = arcTransform(0, 1440),
      right = arcTransform(1440, 1440);
    expect(left.z).toBeCloseTo(right.z, 8);
    expect(left.yaw).toBeCloseTo(16.8, 8);
    expect(right.yaw).toBeCloseTo(-16.8, 8);
    expect(left.scale).toBe(0.75);
    expect(left.opacity).toBe(0.76);
  });
  test("viewport pool covers all six requested widths, zoom and huge displays within budget", () => {
    for (const [width, height] of [
      [1920, 1080],
      [1440, 900],
      [1280, 720],
      [768, 1024],
      [390, 844],
      [320, 568],
      [3840, 2160],
      [7680, 4320],
    ]) {
      for (const zoom of [1, 0.7]) {
        const size =
          Math.max(200, width! / (26 * 0.7), height! / (16 * 0.7)) * zoom;
        const pool = poolShape(width!, height!, size);
        expect(pool.columns * pool.rows).toBeLessThanOrEqual(600);
        expect((pool.columns - 4) * pool.size).toBeGreaterThanOrEqual(
          width! - 0.0001,
        );
        expect((pool.rows - 4) * pool.size).toBeGreaterThanOrEqual(
          height! - 0.0001,
        );
      }
    }
    expect(
      poolShape(1920, 1080, 200).columns * poolShape(1920, 1080, 200).rows,
    ).toBe(140);
  });
  test("zoom pins the same world coordinate, and full-period rebasing preserves artwork", () => {
    const offset = { x: -125, y: 47 },
      pivot = { x: 720, y: 450 };
    const zoomed = pinnedOffset(200, 140, pivot, offset);
    expect((pivot.x - zoomed.x) / 140).toBeCloseTo((pivot.x - offset.x) / 200);
    expect(pinnedOffset(140, 200, pivot, zoomed).x).toBeCloseTo(offset.x);
    const large = { x: 4000125, y: -3999953 };
    const rebased = rebaseOffset(large, large, 200, 20);
    for (let i = -20; i < 20; i++) {
      const before = Math.floor((100 - large.x) / 200) + i,
        after = Math.floor((100 - rebased.offset.x) / 200) + i;
      expect(itemIndex(before, 0, 20)).toBe(itemIndex(after, 0, 20));
    }
    expect(Math.abs(rebased.offset.x)).toBeLessThan(400000);
  });
  test("drag threshold, vertical touch escape and finite inertia are independent of captions", () => {
    expect(gestureIntent(3, 0, false)).toBe("press");
    expect(gestureIntent(5, 0, false)).toBe("drag");
    expect(gestureIntent(0, 10, false)).toBe("drag");
    expect(gestureIntent(2, 15, true)).toBe("scroll");
    expect(gestureIntent(15, 2, true)).toBe("drag");
    let velocity = { x: 2500, y: -1000 },
      frames = 0;
    while (frames++ < 1000) {
      const next = throwStep(velocity, 1 / 60);
      velocity = next.velocity;
      if (next.settled) break;
    }
    expect(velocity).toEqual({ x: 0, y: 0 });
    expect(frames).toBeLessThan(150);
    expect(1 - frameEase(0.12, 1 / 30)).toBeCloseTo(
      (1 - frameEase(0.12, 1 / 60)) ** 2,
      8,
    );
  });
  test("real artwork mapping deduplicates, prefers supported landscape sizes and invents no metadata", () => {
    const movie = {
      id: 1,
      title: "Real fixture",
      year: "",
      backdropUrl: "https://image.tmdb.org/t/p/w1280/art.jpg",
      posterUrl: null,
      genreIds: [],
      language: "en",
    };
    const result = posterArtwork([
      movie,
      movie,
      { ...movie, id: 2, backdropUrl: null },
    ]);
    expect(result).toHaveLength(2);
    expect(result[0]?.src).toBe("https://image.tmdb.org/t/p/w780/art.jpg");
    expect(result[0]?.description).toBe("");
    expect(result[0]?.year).toBe("");
    expect(result[1]?.src).toBeNull();
    expect(posterArtwork([])).toEqual([]);
  });
});

function transition() {
  const s = makeNavigationState();
  navigationTarget(
    s,
    { width: 80, height: 42, left: 16, top: 6, navWidth: 420, navHeight: 54 },
    0,
  );
  navigationTarget(
    s,
    { width: 80, height: 42, left: 280, top: 6, navWidth: 420, navHeight: 54 },
    0,
  );
  return s;
}
describe("navigation supplied springs, bounded waves and native semantics", () => {
  test("the leading/trailing delay and first 60Hz spring step retain original coefficients", () => {
    expect(NAVIGATION_CONFIG).toEqual({
      leadingStiffness: 210,
      trailingStiffness: 72,
      leadingDamping: 25,
      trailingDamping: 13,
      trailingDelay: 70,
      deformationStiffness: 280,
      deformationDamping: 9,
      padding: 14,
      maxDpr: 2,
      rippleLifetime: 2.4,
    });
    const s = transition(),
      from = s.a.x,
      delta = s.t.x - from;
    advanceNavigation(s, 1 / 60, 1000 / 60, () => 0.5);
    expect(s.a.v).toBeCloseTo((210 * delta) / 60, 8);
    expect(s.b.v).toBeCloseTo(((72 * delta) / 60) * 0.08, 8);
    expect(s.a.x).toBeCloseTo(from + (210 * delta) / 3600, 8);
    expect(s.lagFrom).toBe(70);
  });
  test("long travel separates droplets, recombines, settles and expires ripples", () => {
    const s = transition();
    let split = false,
      satellites = false;
    for (let frame = 1; frame <= 480; frame++) {
      advanceNavigation(s, 1 / 60, (frame * 1000) / 60, () => 0.5);
      split ||= s.split;
      satellites ||= s.sats.length > 0;
      expect(s.sats.length).toBeLessThanOrEqual(4);
      expect(s.rips.length).toBeLessThanOrEqual(6);
    }
    expect(split).toBe(true);
    expect(satellites).toBe(true);
    expect(s.moving).toBe(false);
    expect(s.sats).toEqual([]);
    expect(s.rips).toEqual([]);
    expect(s.a.x).toBeCloseTo(s.t.x, 2);
    expect(s.b.x).toBeCloseTo(s.t.x, 2);
  });
  test("slow frames remain finite; reduced motion snaps without lingering deformation or waves", () => {
    const s = transition();
    for (let frame = 1; frame <= 60; frame++)
      advanceNavigation(s, 1 / 30, (frame * 1000) / 30, () => 0.5);
    expect(Number.isFinite(s.a.x + s.b.x + s.sy.s)).toBe(true);
    s.reduce = true;
    s.sy.v = 100;
    s.mouse.on = true;
    s.mouse.s = 1;
    advanceNavigation(s, 0, 2100);
    expect(s.a.x).toBe(s.t.x);
    expect(s.b.v).toBe(0);
    expect(s.sy).toEqual({ s: 1, v: 0 });
    expect(s.sats).toEqual([]);
    expect(s.rips).toEqual([]);
    expect(s.mouse.s).toBe(0);
  });
  test("tap ripples are capped and skipped under reduced motion", () => {
    const s = transition();
    for (let i = 0; i < 50; i++) navigationRipple(s, i, 1, 0.8);
    expect(s.rips).toHaveLength(6);
    s.reduce = true;
    navigationRipple(s, 100, 1, 0.8);
    expect(s.rips.at(-1)?.x).toBe(49);
  });
  test("section tracking follows actual positions, direct-hash positions and non-nav sections", () => {
    const rows = [
      { id: "home", top: -2000 },
      { id: "features", top: 1400 },
      { id: "how-it-works", top: 50 },
    ];
    expect(activeLandingSection(rows, 100)).toBe("how-it-works");
    expect(
      activeLandingSection(
        rows.map((x) => ({ ...x, top: x.top - 1500 })),
        100,
      ),
    ).toBe("features");
    expect(activeLandingSection([], 100)).toBe("home");
  });
  test("controlled navigation exposes native anchors, one active location, unique refraction IDs and CSS fallback", () => {
    const items = [
      { label: "HOME", href: "#home" },
      { label: "FEATURES", href: "#features" },
      { label: "HOW IT WORKS", href: "#how-it-works" },
    ];
    const output = renderToStaticMarkup(
      <>
        <LiquidNavbar items={items} active={2} forceFallback />
        <LiquidNavbar items={items} active={0} forceFallback />
      </>,
    );
    expect(output.match(/aria-current="location"/g)).toHaveLength(2);
    expect(output).toContain('href="#how-it-works"');
    expect(output.match(/data-gl="off"/g)).toHaveLength(2);
    const ids = [...output.matchAll(/<filter id="([^"]+)"/g)].map((x) => x[1]);
    expect(new Set(ids).size).toBe(2);
    expect(output).not.toContain("Flights");
    expect(output).not.toContain("AudioContext");
  });
});
