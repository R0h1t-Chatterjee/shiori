import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  createPasskeyController,
  type PasskeyAdapter,
  type PasskeyController,
  type PasskeySnapshot,
} from "./passkey";
import type { AuthAdapter } from "./auth.types";
import { advanceProgress, canvasGeometry, PARTICLES, type Rect } from "./passkeyParticles";

type RevealState = "hidden" | "revealing" | "revealed" | "reversing" | "disposed";

function buttonLabelForState(state: PasskeySnapshot["state"]): string {
  switch (state) {
    case "unsupported":
      return "Continue with passkey · unsupported";
    case "unavailable":
      return "Continue with passkey · unavailable";
    case "requesting-options":
      return "Preparing passkey…";
    case "awaiting-native":
      return "Check your device prompt…";
    case "verifying-assertion":
      return "Verifying passkey…";
    case "checking-session":
      return "Confirming session…";
    case "authenticated":
      return "Signed in · redirecting…";
    case "failed":
      return "Try passkey again";
    case "cancelled":
    case "idle":
      return "Continue with passkey";
  }
}

function initialSnapshot(
  preview: boolean,
  authAdapter?: AuthAdapter | null,
  passkeyAdapter?: PasskeyAdapter | null,
): PasskeySnapshot {
  const probe = createPasskeyController({
    preview,
    ...(authAdapter !== undefined ? { getAuthAdapter: () => authAdapter } : {}),
    ...(passkeyAdapter !== undefined
      ? { getPasskeyAdapter: () => passkeyAdapter }
      : {}),
  });
  const snapshot = probe.getSnapshot();
  probe.dispose();
  return snapshot;
}

/** ECLIPSE passkey reveal paired with the native WebAuthn authentication controller. */
export function PasskeyPanel({
  onBack,
  reduced,
  source = null,
  anchor = null,
  anchorRef,
  active = true,
  preview = false,
  authAdapter,
  passkeyAdapter,
  onNavigate,
}: {
  onBack: () => void;
  reduced: boolean;
  source?: Rect | null;
  anchor?: HTMLButtonElement | null;
  anchorRef?: { current: HTMLButtonElement | null };
  active?: boolean;
  preview?: boolean;
  authAdapter?: AuthAdapter | null;
  passkeyAdapter?: PasskeyAdapter | null;
  onNavigate?: (url: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null), symbol = useRef<SVGSVGElement>(null), art = useRef<HTMLDivElement>(null), copy = useRef<HTMLDivElement>(null);
  const back = useRef(onBack); back.current = onBack;
  const desired = useRef<0 | 1>(1), progress = useRef(0), raf = useRef(0);
  const [state, setState] = useState<RevealState>("hidden"), [fallback, setFallback] = useState(false);
  const [canvasHost, setCanvasHost] = useState<HTMLDialogElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const wasActive = useRef(false);
  const drive = useRef<(target: 0 | 1) => void>(() => {});
  const controllerRef = useRef<PasskeyController | null>(null);
  const [authSnapshot, setAuthSnapshot] = useState<PasskeySnapshot>(
    initialSnapshot(preview, authAdapter, passkeyAdapter),
  );

  useLayoutEffect(() => { setCanvasHost(art.current?.closest("dialog") ?? null); }, []);

  useEffect(() => {
    if (active && !wasActive.current) heading.current?.focus?.({ preventScroll: true });
    wasActive.current = active;
  }, [active]);

  useEffect(() => {
    const controller = createPasskeyController({
      preview,
      ...(authAdapter !== undefined ? { getAuthAdapter: () => authAdapter } : {}),
      ...(passkeyAdapter !== undefined
        ? { getPasskeyAdapter: () => passkeyAdapter }
        : {}),
      ...(onNavigate ? { onNavigate } : {}),
    });
    controllerRef.current = controller;
    setAuthSnapshot(controller.refreshAvailability());
    const unsubscribe = controller.subscribe((next) => setAuthSnapshot(next));
    void controller.probeCapabilities();
    return () => {
      unsubscribe();
      controller.dispose();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [preview, authAdapter, passkeyAdapter, onNavigate]);

  useEffect(() => {
    if (!active) {
      controllerRef.current?.cancel();
      return;
    }
    setAuthSnapshot(controllerRef.current?.refreshAvailability() ?? authSnapshot);
  }, [active]);

  useEffect(() => {
    if (!active) { cancelAnimationFrame(raf.current); raf.current = 0; desired.current = 1; progress.current = 0; drive.current = () => {}; return; }
    const element = canvas.current;
    if (!element || !art.current) return;
    let context: CanvasRenderingContext2D | null = null;
    try { context = element.getContext("2d"); } catch { /* static fallback */ }
    if (!context || !source) {
      setFallback(true); setState("revealed");
      drive.current = target => { if (!target) back.current(); };
      return () => { drive.current = () => {}; };
    }
    const ctx = context;
    let last = 0, disposed = false;
    let sourceRect: Rect | null = source;
    let occlusionBounds: Rect[] = [];
    const readSource = () => {
      const rect = (anchorRef?.current ?? anchor)?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        sourceRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      }
      return sourceRect;
    };
    let geometry = canvasGeometry(readSource() ?? source!, art.current.getBoundingClientRect(), window.devicePixelRatio);
    let artwork = art.current.getBoundingClientRect();
    const paint = () => {
      const p = progress.current; ctx.clearRect(0, 0, geometry.width, geometry.height);
      const originRect = sourceRect ?? source!;
      for (const [index, item] of PARTICLES.entries()) {
        const t = Math.max(0, Math.min(1, (p - item.delay) / .56));
        if (!t) continue;
        const e = 1 - (1 - t) ** 2.4, u = 1 - e;
        const alpha = item.stray ? Math.sin(Math.PI * t) * .55 : Math.min(1, t * 5) * (1 - Math.max(0, (t - .8) / .2));
        if (alpha <= 0) continue;
        ctx.globalAlpha = alpha; ctx.fillStyle = item.stray ? "#f4f5f7" : "#ffc247";
        const originX = geometry.sourceX + originRect.width * ((index * .61803398875) % 1);
        const originY = geometry.sourceY + originRect.height * ((index * .41421356237) % 1);
        const targetX = geometry.artX + item.x * artwork.width / 240;
        const targetY = geometry.artY + item.y * artwork.height / 180;
        const bendX = (originX + targetX) / 2 + (item.bendX - 120) * .45;
        const bendY = (originY + targetY) / 2 + (item.bendY - 110) * .45;
        const x = u*u*originX + 2*u*e*bendX + e*e*targetX;
        const y = u*u*originY + 2*u*e*bendY + e*e*targetY;
        const size = item.size * (.65 + .35 * t);
        ctx.fillRect(x - size/2, y - size/2, size, size);
      }
      for (const bounds of occlusionBounds) {
        ctx.clearRect(bounds.left - geometry.left, bounds.top - geometry.top, bounds.width, bounds.height);
      }
      ctx.globalAlpha = 1;
      if (symbol.current) symbol.current.style.opacity = String(Math.max(0, Math.min(1, (p - .66) / .34)));
    };
    const resize = () => {
      if (!art.current) return;
      artwork = art.current.getBoundingClientRect();
      const nextSource = readSource();
      if (!nextSource) return;
      geometry = canvasGeometry(nextSource, artwork, window.devicePixelRatio, element.closest("dialog")?.getBoundingClientRect());
      const copyChildren = copy.current?.querySelectorAll("h2, p, button.prism-secondary");
      occlusionBounds = copyChildren
        ? Array.from(copyChildren).map((child) => child.getBoundingClientRect()).map((rect) => ({ left: rect.left, top: rect.top, width: rect.width, height: rect.height }))
        : [];
      const hostRect = canvasHost?.getBoundingClientRect();
      element.style.left = `${geometry.left - (hostRect?.left ?? 0)}px`;
      element.style.top = `${geometry.top - (hostRect?.top ?? 0)}px`;
      element.style.width = `${geometry.width}px`; element.style.height = `${geometry.height}px`;
      element.width = Math.ceil(geometry.width * geometry.ratio); element.height = Math.ceil(geometry.height * geometry.ratio);
      ctx.setTransform(geometry.ratio, 0, 0, geometry.ratio, 0, 0); paint();
    };
    const tick = (now: number) => {
      raf.current = 0;
      if (disposed || document.hidden) { last = 0; return; }
      if (!last) last = now;
      progress.current = advanceProgress(progress.current, desired.current, now - last); last = now;
      paint();
      if (progress.current !== desired.current) raf.current = requestAnimationFrame(tick);
      else { last = 0; setState(desired.current ? "revealed" : "hidden"); if (!desired.current) back.current(); }
    };
    const schedule = () => { if (!raf.current && !document.hidden) { last = 0; raf.current = requestAnimationFrame(tick); } };
    drive.current = target => {
      desired.current = target;
      if (reduced) { cancelAnimationFrame(raf.current); raf.current = 0; progress.current = target; paint(); setState(target ? "revealed" : "hidden"); if (!target) back.current(); return; }
      setState(target ? "revealing" : "reversing"); schedule();
    };
    const visibility = () => { if (document.hidden) { cancelAnimationFrame(raf.current); raf.current = 0; last = 0; } else if (progress.current !== desired.current) schedule(); };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(art.current); if (canvasHost) observer?.observe(canvasHost); if (copy.current && copy.current !== art.current) observer?.observe(copy.current); window.addEventListener("resize", resize); window.addEventListener("scroll", resize, { passive: true }); document.addEventListener("visibilitychange", visibility);
    resize(); drive.current(desired.current);
    return () => { disposed = true; cancelAnimationFrame(raf.current); raf.current = 0; observer?.disconnect(); window.removeEventListener("resize", resize); window.removeEventListener("scroll", resize); document.removeEventListener("visibilitychange", visibility); drive.current = () => {}; };
  }, [reduced, source, anchorRef, active, canvasHost]);

  const isFailed = authSnapshot.state === "failed";
  const ctaDisabled = !active || !authSnapshot.canStart || authSnapshot.busy;

  return <section
    className="prism-passkey"
    aria-label="Passkey sign in"
    data-reveal-state={state}
    data-auth-state={authSnapshot.state}
    data-conditional-mediation={authSnapshot.conditionalMediationAvailable ? "true" : undefined}
    data-active={active}
  >
    <div className="prism-passkey-art" ref={art} aria-hidden="true"><svg ref={symbol} viewBox="0 0 240 180" style={{ opacity: fallback || reduced ? 1 : 0 }}><circle cx="110" cy="72" r="32"/><path d="M132 94 151 102H187M174 102v18M160 102v12"/></svg></div>
    {canvasHost && createPortal(<canvas className="prism-passkey-particles" ref={canvas} aria-hidden="true"/>, canvasHost)}
    <div className="prism-passkey-copy" ref={copy}>
      <h2 ref={heading} tabIndex={-1}>Sign in with a passkey</h2>
      <p>Use a compatible device or security key. Your browser controls the authentication prompt.</p>
      {isFailed ? (
        <p className="prism-notice" data-error="true" role="alert">{authSnapshot.message}</p>
      ) : (
        <p role="status">{authSnapshot.message}</p>
      )}
      <button
        className="prism-secondary"
        type="button"
        disabled={ctaDisabled}
        aria-busy={authSnapshot.busy || undefined}
        onClick={() => {
          void controllerRef.current?.start();
        }}
      >
        {buttonLabelForState(authSnapshot.state)}
      </button>
      <button
        className="prism-text-button"
        type="button"
        onClick={() => {
          controllerRef.current?.cancel();
          drive.current(0);
        }}
      >
        ← Use password instead
      </button>
      {state === "reversing" && <button className="prism-text-button" type="button" onClick={() => drive.current(1)}>Keep passkey panel</button>}
    </div>
  </section>;
}
