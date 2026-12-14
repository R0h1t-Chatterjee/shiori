import { describe, expect, test } from "bun:test";
import {
  acceptsPointer,
  advanceLens,
  lensGeometry,
  nearestTab,
  newLensState,
  releaseIndex,
  rubberBand,
  tabCenter,
} from "../src/components/navigation/lensPhysics";
import {
  appNavigation,
  appPath,
  selectedNavigation,
} from "../src/components/navigation/navigation.config";

describe("member reference physics and route synchronization", () => {
  test("all six canonical and isolated preview URLs select the same router item", () => {
    expect(appNavigation).toHaveLength(6);
    for (const [index, item] of appNavigation.entries()) {
      expect(selectedNavigation(appPath(false, item.id))).toBe(index);
      expect(selectedNavigation(appPath(true, item.id))).toBe(index);
      expect(selectedNavigation(`/app/${item.id}/details`)).toBe(index);
    }
  });
  test("primary unmodified presses only can start a gesture", () => {
    expect(acceptsPointer({ isPrimary: true, button: 0 })).toBe(true);
    for (const event of [
      { isPrimary: false, button: 0 },
      { isPrimary: true, button: 1 },
      { isPrimary: true, button: 2 },
      ...["ctrlKey", "metaKey", "altKey", "shiftKey"].map((key) => ({
        isPrimary: true,
        button: 0,
        [key]: true,
      })),
    ])
      expect(acceptsPointer(event)).toBe(false);
  });
  test("reference first integration step retains 280/20.5 and 420/23 springs", () => {
    const p = newLensState();
    p.targetX = 100;
    p.targetLift = 1;
    advanceLens(p, 0.016);
    expect(p.vx).toBeCloseTo(448);
    expect(p.x).toBeCloseTo(7.168);
    expect(p.vLift).toBeCloseTo(6.72);
    expect(p.lift).toBeCloseTo(0.10752);
  });
  test("drag stiffness uses the reference 540 spring", () => {
    const p = newLensState();
    p.dragging = true;
    p.targetX = 100;
    advanceLens(p, 0.016);
    expect(p.vx).toBeCloseTo(864);
  });
  test("idle spring converges and no perpetual RAF is needed", () => {
    const p = newLensState();
    p.targetX = 500;
    p.targetLift = 1;
    let settled = false;
    for (let index = 0; index < 600 && !settled; index++)
      settled = advanceLens(p, 1 / 60);
    expect(settled).toBe(true);
    expect(p.x).toBe(500);
    expect(p.vx).toBe(0);
    expect(p.lift).toBe(1);
  });
  test("long tab suspension is capped to avoid unstable integration", () => {
    const a = newLensState(),
      b = newLensState();
    a.targetX = b.targetX = 400;
    advanceLens(a, 100);
    advanceLens(b, 0.032);
    expect(a).toEqual(b);
  });
  test("rubber band resists both edges symmetrically and stays under 14px", () => {
    expect(rubberBand(150, 100, 200)).toBe(150);
    const left = 100 - rubberBand(-100, 100, 200),
      right = rubberBand(400, 100, 200) - 200;
    expect(left).toBeCloseTo(right);
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(14);
  });
  test("velocity projects drag release while taps keep their exact target", () => {
    const p = newLensState();
    p.targetX = tabCenter(1, 100);
    p.vx = 2200;
    expect(releaseIndex(p, 100, 6, false)).toBe(1);
    expect(releaseIndex(p, 100, 6, true)).toBe(2);
    expect(nearestTab(-999, 100, 6)).toBe(0);
    expect(nearestTab(9999, 100, 6)).toBe(5);
  });
  test("lifted velocity deforms symmetrically, stretches width and compresses height", () => {
    const p = newLensState();
    p.x = 250;
    p.lift = 1;
    const calm = lensGeometry(p, 100, 64);
    p.vx = 1150;
    const moving = lensGeometry(p, 100, 64);
    p.vx = -1150;
    expect(lensGeometry(p, 100, 64)).toEqual(moving);
    expect(moving.width).toBeGreaterThan(calm.width);
    expect(moving.height).toBeLessThan(calm.height);
    expect(moving.x + moving.width / 2).toBe(250);
    expect(moving.y + moving.height / 2).toBe(32);
  });
  test("runtime reduced motion neutralizes lift, velocity and magnification", () => {
    const p = newLensState();
    Object.assign(p, { reduced: true, targetX: 400, lift: 1, vx: 2000 });
    expect(advanceLens(p, 0.016)).toBe(true);
    expect(lensGeometry(p, 100, 64)).toEqual({
      width: 100,
      height: 56,
      x: 350,
      y: 4,
      magnification: 1,
      visual: 0,
    });
  });
});
