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
  target = view,
  switching = false,
}: PropsWithChildren<{ view: AuthView; phase: TransitionPhase; reduced?: boolean; target?: AuthView; switching?: boolean }>) {
  const card = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (card.current && content.current)
      return observeAuthSize(card.current, content.current, reduced);
  }, [reduced]);
  return (
    <section ref={card} className="prism-card" data-view={view} data-target={target} data-phase={phase} data-switching={switching}>
      <div ref={content} className="prism-content" inert={phase !== "idle"}>
        {children}
      </div>
    </section>
  );
}
