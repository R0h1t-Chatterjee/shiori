import type { PropsWithChildren } from "react";
import { useLayoutEffect, useRef } from "react";
import type { AuthView } from "./auth.types";
import { observeAuthSize } from "./auth.motion";

export type TransitionPhase = "idle" | "exit" | "enter";

/** Matte presentation with natural layout when motion is unavailable. */
export function AuthGlass({
  view,
  phase,
  reduced = false,
  children,
}: PropsWithChildren<{ view: AuthView; phase: TransitionPhase; reduced?: boolean }>) {
  const card = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (card.current && content.current)
      return observeAuthSize(card.current, content.current, reduced);
  }, [reduced]);
  return (
    <section ref={card} className="auth-card" data-view={view} data-phase={phase}>
      <div ref={content} className="auth-content" inert={phase !== "idle"}>
        {children}
      </div>
    </section>
  );
}
