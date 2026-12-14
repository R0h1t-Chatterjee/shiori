/**
 * Adapted from Cue Foundations · poster Infinite Gallery (cue129), MIT.
 * Contributed by Alok (@aloksivastava1025). See THIRD_PARTY_NOTICES.md.
 * Original constants and arc formula retained; integration corrections noted below.
 */
export const POSTER_GALLERY = {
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
} as const;

export interface Point {
  x: number;
  y: number;
}
export const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));
export const modulo = (value: number, divisor: number) =>
  ((value % divisor) + divisor) % divisor;
/** Same 60Hz interpolation response at other refresh rates. */
export const frameEase = (amount: number, dt: number) =>
  1 - Math.pow(1 - amount, clamp(dt, 0, 0.05) * 60);
export function pinnedOffset(
  previous: number,
  next: number,
  pivot: Point,
  offset: Point,
): Point {
  return {
    x: pivot.x - ((pivot.x - offset.x) / previous) * next,
    y: pivot.y - ((pivot.y - offset.y) / previous) * next,
  };
}
export function arcTransform(
  x: number,
  width: number,
  amount: number = POSTER_GALLERY.arcAmount,
) {
  if (width <= 0 || !amount)
    return { z: 0, yaw: 0, edge: 0, scale: 1, opacity: 1 };
  const maxAngle =
    ((POSTER_GALLERY.arcMaxAngleDeg * Math.PI) / 180) * clamp(amount, 0, 1);
  const dx = (x - width / 2) / (width / 2);
  const angle = dx * maxAngle;
  const radius = width / (2 * Math.sin(Math.max(0.001, maxAngle)));
  const edge = Math.min(1, Math.abs(dx));
  return {
    z: -radius * (Math.cos(angle) - 1),
    yaw: (-angle * 180) / Math.PI,
    edge,
    scale: 1 - POSTER_GALLERY.edgeFade * edge ** 2,
    opacity: 1 - 0.4 * edge * amount,
  };
}
export function poolShape(width: number, height: number, cellSize: number) {
  // Maximum supported zoom viewport has at most 30 × 20 cells. If a huge
  // display exceeds this budget, increase cell size rather than leave gaps.
  const size = Math.max(cellSize, width / 26, height / 16);
  return {
    size,
    columns: Math.ceil(width / size - 1e-7) + 4,
    rows: Math.ceil(height / size - 1e-7) + 4,
  };
}
export function itemIndex(x: number, y: number, length: number) {
  // Same diagonal sequence; Euclidean modulo fixes negative-coordinate seams
  // so a full-period numerical rebase never changes artwork identity.
  return length ? modulo(x + y * 3, length) : 0;
}
export function throwStep(velocity: Point, dt: number) {
  const bounded = clamp(dt, 0, 0.05);
  const friction = Math.pow(POSTER_GALLERY.throwFriction, bounded * 60);
  const next = { x: velocity.x * friction, y: velocity.y * friction };
  const settled = Math.hypot(next.x, next.y) < 1;
  return {
    velocity: settled ? { x: 0, y: 0 } : next,
    delta: { x: next.x * bounded, y: next.y * bounded },
    settled,
  };
}
export function gestureIntent(dx: number, dy: number, touch: boolean) {
  if (Math.hypot(dx, dy) <= POSTER_GALLERY.dragThreshold) return "press";
  if (touch && Math.abs(dy) >= Math.abs(dx) * 0.9) return "scroll";
  return "drag";
}
/** Shift by a full catalogue period: artwork identity and screen positions persist. */
export function rebaseOffset(
  offset: Point,
  target: Point,
  cell: number,
  length: number,
) {
  const period = cell * Math.max(1, length) * 100;
  const shift = {
    x: Math.trunc(offset.x / period) * period,
    y: Math.trunc(offset.y / period) * period,
  };
  return {
    offset: { x: offset.x - shift.x, y: offset.y - shift.y },
    target: { x: target.x - shift.x, y: target.y - shift.y },
  };
}
