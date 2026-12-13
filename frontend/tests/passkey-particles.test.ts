import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { advanceProgress, canvasGeometry, makeParticles, PARTICLES } from "../src/features/auth/passkeyParticles";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PasskeyPanel } from "../src/features/auth/PasskeyPanel";

describe("passkey particle geometry and timeline", () => {
  test("seeded geometry is deterministic, finite and bounded", () => {
    expect(makeParticles()).toEqual(PARTICLES);
    expect(makeParticles(99999)).toHaveLength(2000);
    for (const p of PARTICLES) {
      expect(Number.isFinite(p.x + p.y + p.bendX + p.bendY + p.delay + p.size)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(240);
      expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(180);
    }
  });
  test("forward and reverse continue from current position and settle", () => {
    const middle = advanceProgress(0, 1, 725);
    expect(middle).toBeCloseTo(.5);
    expect(advanceProgress(middle, 0, 100)).toBeLessThan(middle);
    expect(advanceProgress(middle, 1, 5000)).toBe(1);
    expect(advanceProgress(middle, 0, 5000)).toBe(0);
  });
  test("canvas coordinates preserve captured source and cap backing resolution", () => {
    const source = { left: 100, top: 400, width: 120, height: 44 };
    const art = { left: 200, top: 100, width: 240, height: 180 };
    const g = canvasGeometry(source, art, 3);
    expect(g.left + g.sourceX).toBe(100); expect(g.top + g.sourceY).toBe(400);
    expect(g.left + g.artX).toBe(200); expect(g.top + g.artY).toBe(100);
    expect(g.ratio).toBe(2); expect(g.width * g.ratio).toBeLessThanOrEqual(2048);
    const resized = canvasGeometry(source, { ...art, left: 320 }, 1);
    expect(resized.left + resized.sourceX).toBe(100);
    expect(resized.left + resized.artX).toBe(320);
    const clipped = canvasGeometry(source, art, 3, { left: 50, top: 50, width: 450, height: 420 });
    expect(clipped.left).toBeGreaterThanOrEqual(52);
    expect(clipped.top + clipped.height).toBeLessThanOrEqual(468);
    expect(clipped.left + clipped.sourceX).toBe(source.left);
    const huge = canvasGeometry(source, { ...art, left: 10000 }, 2);
    expect(huge.width * huge.ratio).toBeLessThanOrEqual(2048);
  });
  test("static reduced-motion presentation keeps password fallback and no live authentication", () => {
    const html = renderToStaticMarkup(createElement(PasskeyPanel, { reduced: true, onBack() {} }));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("Use password instead");
    expect(html).toContain("server integration is pending");
    expect(html).toContain("disabled");
    expect(html).not.toContain("lab.xevrion.dev");
  });
  test("instruction copy is layered above decorative particles", () => {
    const css = readFileSync(new URL("../src/styles/auth.css", import.meta.url), "utf8");
    expect(css).toContain(".prism-passkey > :not(.prism-passkey-art)");
    expect(css).toContain("pointer-events: none");
  });
});
