import { describe, expect, test } from "bun:test";
import {
  displacementPixels,
  displacementTexture,
  normalizeGeometry,
} from "../src/components/glass/displacementMap";
import {
  amberPalette,
  extractArtworkPalette,
  paletteFromPixels,
} from "../src/features/theme/themePalette";
describe("member optical field and palette", () => {
  test("host geometry is quantized and radius/texture dimensions are bounded", () => {
    expect(
      normalizeGeometry({
        width: 10000,
        height: 10000,
        radius: 5000,
        bezel: 900,
      }),
    ).toEqual({ width: 2400, height: 1600, radius: 800, bezel: 80 });
    const pixels = displacementPixels({
      width: 2400,
      height: 1600,
      radius: 100,
      bezel: 20,
    });
    expect(Math.max(pixels.width, pixels.height)).toBeLessThanOrEqual(384);
    expect(pixels.data.length).toBe(pixels.width * pixels.height * 4);
  });
  test("optical center remains neutral while edges have opposing normals", () => {
    const p = displacementPixels({
        width: 200,
        height: 100,
        radius: 24,
        bezel: 20,
      }),
      at = (x: number, y: number, c: number) =>
        p.data[(y * p.width + x) * 4 + c]!;
    expect(at(100, 50, 0)).toBe(128);
    expect(at(100, 50, 1)).toBe(128);
    expect(at(2, 50, 0)).toBeGreaterThan(128);
    expect(at(p.width - 3, 50, 0)).toBeLessThan(128);
    expect(at(100, 2, 1)).toBeGreaterThan(128);
    expect(at(100, p.height - 3, 1)).toBeLessThan(128);
    expect(at(2, 50, 0) + at(p.width - 3, 50, 0)).toBe(256);
  });
  test("identical rounded geometry reuses cached texture, bounded LRU evicts old entries", () => {
    const previous = globalThis.document;
    let encodes = 0;
    Object.assign(globalThis, {
      document: {
        createElement: () => ({
          width: 0,
          height: 0,
          getContext: () => ({
            createImageData: (w: number, h: number) => ({
              data: new Uint8ClampedArray(w * h * 4),
            }),
            putImageData: () => undefined,
          }),
          toDataURL: () => `data:image/png;base64,fixture${++encodes}`,
        }),
      },
    });
    try {
      const g = { width: 200, height: 100, radius: 28, bezel: 20 },
        first = displacementTexture(g);
      expect(displacementTexture({ ...g, width: 201 })).toBe(first);
      expect(encodes).toBe(1);
      for (let i = 0; i < 34; i++)
        displacementTexture({ ...g, width: 300 + i * 8 });
      expect(displacementTexture(g)).not.toBe(first);
    } finally {
      Object.assign(globalThis, { document: previous });
    }
  });
  test("transparent/neutral artwork uses established amber fallbacks", () => {
    expect(paletteFromPixels([0, 0, 0, 0, 255, 255, 255, 255])).toEqual(
      amberPalette,
    );
  });
  test("real saturated pixels create two bounded ambient colors without changing semantic tokens", () => {
    const palette = paletteFromPixels([
      240, 40, 20, 255, 240, 40, 20, 255, 20, 170, 230, 255,
    ]);
    expect(palette.primary).not.toBe(palette.secondary);
    for (const channel of `${palette.primary} ${palette.secondary}`
      .split(" ")
      .map(Number)) {
      expect(channel).toBeGreaterThanOrEqual(35);
      expect(channel).toBeLessThanOrEqual(205);
    }
  });
  test("missing and arbitrary image origins never create extraction requests", async () => {
    expect(await extractArtworkPalette(null)).toEqual(amberPalette);
    expect(
      await extractArtworkPalette("https://untrusted.invalid/image.png"),
    ).toEqual(amberPalette);
  });
});
