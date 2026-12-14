import { dominantArtworkColor } from "../../utils/artworkColor";
export interface ArtworkPalette {
  primary: string;
  secondary: string;
}
export const amberPalette: ArtworkPalette = {
  primary: "255 194 71",
  secondary: "197 138 36",
};
function boundedColor(pixels: ArrayLike<number>): string | null {
  const color = dominantArtworkColor(pixels);
  if (!color) return null;
  const rgb = [color.red, color.green, color.blue].map(
    (channel) => channel / color.weight,
  );
  const peak = Math.max(...rgb),
    ratio = Math.min(1, 205 / peak);
  return rgb
    .map((v) => Math.round(Math.max(35, Math.min(205, v * ratio))))
    .join(" ");
}
export function paletteFromPixels(pixels: ArrayLike<number>): ArtworkPalette {
  const primary = boundedColor(pixels);
  if (!primary) return amberPalette;
  const alternate: number[] = [];
  const rgb = primary.split(" ").map(Number);
  for (let i = 0; i < pixels.length; i += 4) {
    if (
      Math.hypot(
        (pixels[i] ?? 0) - rgb[0]!,
        (pixels[i + 1] ?? 0) - rgb[1]!,
        (pixels[i + 2] ?? 0) - rgb[2]!,
      ) > 100
    )
      alternate.push(
        pixels[i] ?? 0,
        pixels[i + 1] ?? 0,
        pixels[i + 2] ?? 0,
        pixels[i + 3] ?? 0,
      );
  }
  return {
    primary,
    secondary: boundedColor(alternate) ?? amberPalette.secondary,
  };
}
const paletteCache = new Map<string, Promise<ArtworkPalette>>();
export function extractArtworkPalette(
  url: string | null,
): Promise<ArtworkPalette> {
  if (
    !url ||
    !/^(?:https:\/\/image\.tmdb\.org\/t\/p\/(?:w342|w780|w1280)|\/api\/images\/(?:w342|w1280))\/[A-Za-z0-9_-]+\.(?:jpg|png|webp)$/.test(
      url,
    )
  )
    return Promise.resolve(amberPalette);
  const cached = paletteCache.get(url);
  if (cached) return cached;
  const task = new Promise<ArtworkPalette>((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    let done = false;
    const finish = (palette: ArtworkPalette) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      image.onload = image.onerror = null;
      image.src = "";
      resolve(palette);
    };
    const timer = setTimeout(() => finish(amberPalette), 7000);
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 32;
        const context = canvas.getContext("2d");
        if (!context) {
          finish(amberPalette);
          return;
        }
        context.drawImage(image, 0, 0, 32, 32);
        const palette = paletteFromPixels(
          context.getImageData(0, 0, 32, 32).data,
        );
        canvas.width = canvas.height = 1;
        finish(palette);
      } catch {
        finish(amberPalette);
      }
    };
    image.onerror = () => finish(amberPalette);
    image.src = url.replace(/\/w(?:1280|780)\//, "/w342/");
  });
  if (paletteCache.size >= 64)
    paletteCache.delete(paletteCache.keys().next().value ?? "");
  paletteCache.set(url, task);
  return task;
}
