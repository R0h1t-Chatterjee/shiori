import { useEffect, useRef, useState } from "react";
import OpticalGlass from "./OpticalGlass";
/** Confined to a decorative artwork zone, never positioned over feature controls. */
export default function GlassLens() {
  const zone = useRef<HTMLDivElement>(null),
    lens = useRef<HTMLDivElement>(null),
    [hidden, setHidden] = useState(false);
  const point = useRef({ x: 0, y: 0 }),
    drag = useRef<{
      id: number;
      x: number;
      y: number;
      startX: number;
      startY: number;
    } | null>(null),
    frame = useRef(0);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );
  function move(x: number, y: number) {
    const bounds = zone.current?.getBoundingClientRect();
    if (!bounds) return;
    point.current = {
      x: Math.max(0, Math.min(bounds.width - 150, x)),
      y: Math.max(0, Math.min(bounds.height - 110, y)),
    };
    if (!frame.current)
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        if (lens.current)
          lens.current.style.transform = `translate3d(${point.current.x}px,${point.current.y}px,0)`;
      });
  }
  if (hidden) return null;
  return (
    <div className="member-lens-zone" ref={zone}>
      <div className="member-feature-lens" ref={lens}>
        <OpticalGlass material="refractive" refract className="member-lens-material">
          <button
            type="button"
            className="member-lens-handle"
            aria-label="Decorative optical lens. Drag or use arrow keys to move. Escape resets."
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              drag.current = {
                id: e.pointerId,
                x: e.clientX,
                y: e.clientY,
                startX: point.current.x,
                startY: point.current.y,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (d?.id === e.pointerId)
                move(d.startX + e.clientX - d.x, d.startY + e.clientY - d.y);
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                move(0, 0);
                return;
              }
              const directions: Record<string, [number, number]> = {
                ArrowLeft: [-16, 0],
                ArrowRight: [16, 0],
                ArrowUp: [0, -16],
                ArrowDown: [0, 16],
              };
              const d = directions[e.key];
              if (d) {
                e.preventDefault();
                move(point.current.x + d[0], point.current.y + d[1]);
              }
            }}
          >
            <span aria-hidden="true">✦</span>
            <small>Explore the light</small>
          </button>
        </OpticalGlass>
      </div>
      <button
        className="member-lens-dismiss"
        type="button"
        onClick={() => setHidden(true)}
        aria-label="Hide decorative lens"
      >
        Hide lens ×
      </button>
    </div>
  );
}
