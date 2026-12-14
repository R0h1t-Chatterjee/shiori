/** Landing navigation settings adapted from the supplied reference.
 * Adapted from the source supplied by the owner. Attribution: THIRD_PARTY_NOTICES.md.
 */
export const NAVIGATION_CONFIG = {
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
} as const;
export interface Body {
  x: number;
  v: number;
}
export interface Satellite {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  k: number;
}
export interface Ripple {
  x: number;
  y: number;
  age: number;
  amp: number;
}
export function makeNavigationState() {
  return {
    a: { x: 0, v: 0 } as Body,
    b: { x: 0, v: 0 } as Body,
    sy: { s: 1, v: 0 },
    lead: 0 as 0 | 1,
    lagFrom: 0,
    sats: [] as Satellite[],
    rips: [] as Ripple[],
    t: { x: 0, cy: 0, q: 0, r: 21 },
    q: 0,
    mouse: { x: 0, y: 0, s: 0, on: false },
    moving: false,
    split: false,
    ready: false,
    w: 0,
    h: 0,
    reduce: false,
    time: 0,
  };
}
export type NavigationState = ReturnType<typeof makeNavigationState>;
export function navigationRipple(
  s: NavigationState,
  x: number,
  y: number,
  amp: number,
) {
  if (s.reduce) return;
  s.rips.push({ x, y, age: 0, amp });
  s.rips = s.rips.slice(-6);
}
export function navigationTarget(
  s: NavigationState,
  geometry: {
    width: number;
    height: number;
    left: number;
    top: number;
    navWidth: number;
    navHeight: number;
  },
  now: number,
) {
  const { padding: pad } = NAVIGATION_CONFIG;
  s.w = geometry.navWidth;
  s.h = geometry.navHeight;
  s.t.r = geometry.height / 2;
  s.t.q = Math.max(0, geometry.width / 2 - s.t.r);
  s.t.cy = pad + geometry.top + geometry.height / 2;
  const x = pad + geometry.left + geometry.width / 2;
  if (!s.ready) {
    s.a.x = s.b.x = x;
    s.q = s.t.q;
    s.ready = true;
  } else if (Math.abs(x - s.t.x) > 0.5) {
    s.lead = Math.abs(x - s.a.x) <= Math.abs(x - s.b.x) ? 0 : 1;
    s.lagFrom = now + NAVIGATION_CONFIG.trailingDelay;
    s.moving = true;
    s.split = false;
  }
  s.t.x = x;
}
export function stepNavigation(
  s: NavigationState,
  dt: number,
  now: number,
  random: () => number = Math.random,
) {
  const T = s.t,
    PAD = NAVIGATION_CONFIG.padding;
  s.time += dt;
  s.q += (T.q - s.q) * (1 - Math.pow(0.8, dt * 60));
  const bodies = [s.a, s.b];
  let still = true;
  if (s.reduce) {
    s.a.x = s.b.x = T.x;
    s.a.v = s.b.v = 0;
    s.q = T.q;
    s.sy.s = 1;
    s.sy.v = 0;
    s.sats = [];
    s.rips = [];
    s.mouse.s = 0;
    s.mouse.on = false;
  } else {
    bodies.forEach((B, i) => {
      const lead = i === s.lead;
      const k = lead ? NAVIGATION_CONFIG.leadingStiffness : NAVIGATION_CONFIG.trailingStiffness;
      const c = lead ? NAVIGATION_CONFIG.leadingDamping : NAVIGATION_CONFIG.trailingDamping;
      const f = !lead && now < s.lagFrom ? 0.08 : 1;
      B.v += (k * (T.x - B.x) - c * B.v) * dt * f;
      B.x += B.v * dt;
      const lo = PAD + 6 + s.q + T.r - 3,
        hi = PAD + s.w - 6 - s.q - T.r + 3;
      if (B.x < lo || B.x > hi) {
        s.sy.v -= Math.min(Math.abs(B.v), 900) * 0.0016;
        B.x = Math.max(lo, Math.min(hi, B.x));
        B.v *= -0.25;
      }
      if (Math.abs(T.x - B.x) > 0.3 || Math.abs(B.v) > 3) still = false;
    });
    const L = bodies[s.lead]!;
    const syT = 1 - 0.2 * Math.min(Math.abs(L.v) / 1500, 1);
    s.sy.v +=
      (NAVIGATION_CONFIG.deformationStiffness * (syT - s.sy.s) -
        NAVIGATION_CONFIG.deformationDamping * s.sy.v) *
      dt;
    s.sy.s += s.sy.v * dt;
    if (Math.abs(s.sy.s - 1) > 0.002 || Math.abs(s.sy.v) > 0.02) still = false;
    const sep = Math.abs(s.a.x - s.b.x);
    const r = T.r * (1 - 0.3 * Math.min(sep / (2 * (T.q + T.r) || 1), 1));
    if (!s.split && s.moving && sep - 2 * T.q - 2 * r > -6) {
      s.split = true;
      const lo = bodies[1 - s.lead]!,
        hi = bodies[s.lead]!;
      [0.3, 0.5, 0.72].forEach((t, j) =>
        s.sats.push({
          x: lo.x + (hi.x - lo.x) * t + (random() - 0.5) * 6,
          y: T.cy + (random() - 0.5) * 10,
          vx: (lo.v + hi.v) * 0.45,
          vy: (random() - 0.5) * 60,
          r: 5 + random() * 3 - j * 0.5,
          k: 70 + random() * 90,
        }),
      );
      s.sats = s.sats.slice(-4);
    }
    s.sats = s.sats.filter((d) => {
      d.vx += (d.k * (T.x - d.x) - 9 * d.vx) * dt;
      d.vy += (90 * (T.cy - d.y) - 7 * d.vy) * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.x = Math.max(PAD + 8 + d.r, Math.min(PAD + s.w - 8 - d.r, d.x));
      d.y = Math.max(T.cy - T.r + d.r, Math.min(T.cy + T.r - d.r, d.y));
      if (Math.abs(T.x - d.x) < T.q + T.r * 0.5) d.r -= dt * 26;
      return d.r > 0.6;
    });
    if (s.sats.length) still = false;
  }
  if (s.moving && still) {
    s.moving = false;
    if (!s.reduce) navigationRipple(s, T.x, T.cy, s.split ? 1.2 : 0.7);
  }
  s.rips.forEach((p) => {
    p.age += dt;
  });
  s.rips = s.rips.filter((p) => p.age < NAVIGATION_CONFIG.rippleLifetime);
  const target = s.mouse.on ? 1 : 0;
  s.mouse.s += (target - s.mouse.s) * (1 - Math.pow(1 - 7 / 60, dt * 60));
}
/** Same original 60Hz Euler step; subdivide slow frames for stability. */
export function advanceNavigation(
  s: NavigationState,
  dt: number,
  now: number,
  random?: () => number,
) {
  const bounded = Math.max(0, Math.min(1 / 30, dt));
  const count = Math.max(1, Math.ceil(bounded * 60 - 1e-9));
  for (let i = 0; i < count; i++)
    stepNavigation(
      s,
      bounded / count,
      now - (((count - i - 1) * bounded) / count) * 1000,
      random,
    );
}
