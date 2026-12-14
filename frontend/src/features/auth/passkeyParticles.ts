export const REVEAL_MS = 1450;
export const REVERSE_MS = 950;
export type Particle = { x: number; y: number; bendX: number; bendY: number; delay: number; size: number; stray: boolean };

/** Original key geometry in a 240 × 180 coordinate space. */
export function makeParticles(count = 1600): Particle[] {
  let seed = 0x5348494f;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const bounded = Math.max(0, Math.min(2000, Math.floor(count)));
  return Array.from({ length: bounded }, (_, i) => {
    const stray = i >= bounded * .9;
    const t = random(); let x: number, y: number;
    if (stray) { x = 40 + random() * 160; y = 15 + random() * 120; }
    else if (i % 3 === 0) { x = 148 + random() * 40; y = 102 + (random() - .5) * 7; }
    else { const angle = t * Math.PI * 2; const radius = 32 + (random() - .5) * 7; x = 110 + Math.cos(angle) * radius; y = 72 + Math.sin(angle) * radius; }
    if (!stray && i % 9 === 0) { x = 174 + (random() - .5) * 7; y = 102 + random() * 18; }
    const distance = Math.hypot(x - 120, y - 170);
    return { x, y, bendX: 120 + (x - 120) * .5 + (random() - .5) * 75, bendY: 110 + (random() - .5) * 55, delay: Math.max(0, Math.min(.44, (distance - 75) / 400 + random() * .08)), size: .8 + random() * 1.5, stray };
  });
}
export const PARTICLES = makeParticles();
export type Rect = { left: number; top: number; width: number; height: number };
/** Canvas union in CSS pixels; DPR affects backing pixels only. */
export function canvasGeometry(source: Rect, artwork: Rect, dpr: number, clip?: Rect) {
  const left = Math.max(Math.floor(Math.min(source.left, artwork.left) - 45), clip ? Math.ceil(clip.left + 2) : -Infinity);
  const top = Math.max(Math.floor(Math.min(source.top, artwork.top) - 45), clip ? Math.ceil(clip.top + 2) : -Infinity);
  const right = Math.min(Math.ceil(Math.max(source.left + source.width, artwork.left + artwork.width) + 45), clip ? Math.floor(clip.left + clip.width - 2) : Infinity);
  const bottom = Math.min(Math.ceil(Math.max(source.top + source.height, artwork.top + artwork.height) + 45), clip ? Math.floor(clip.top + clip.height - 2) : Infinity);
  const width = Math.max(1, right - left), height = Math.max(1, bottom - top);
  const ratio = Math.min(2, Math.max(1, dpr || 1), 2048 / Math.max(width, height));
  return { left, top, width, height, ratio, sourceX: source.left - left, sourceY: source.top - top, artX: artwork.left - left, artY: artwork.top - top };
}
export function advanceProgress(progress: number, target: 0 | 1, elapsed: number): number {
  const delta = Math.max(0, elapsed) / (target ? REVEAL_MS : REVERSE_MS);
  return target ? Math.min(1, progress + delta) : Math.max(0, progress - delta);
}
