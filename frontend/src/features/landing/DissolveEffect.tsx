import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ditherCells } from "./preview.model";

/** DEV experiment only. One threshold crossing per mount; no canvas or loop. */
export default function DissolveEffect() {
  const ref = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !motion.matches) {
          setPlay(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    const stop = () => {
      if (motion.matches) {
        setPlay(false);
        observer.disconnect();
      }
    };
    observer.observe(element);
    motion.addEventListener("change", stop);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", stop);
    };
  }, []);
  return (
    <div
      ref={ref}
      className="dissolve-effect"
      data-play={play}
      aria-hidden="true"
    >
      {ditherCells().map((cell, i) => (
        <i
          key={i}
          style={
            {
              "--dx": cell.x,
              "--dy": cell.y,
              "--delay": `${cell.delay}s`,
              "--travel-x": `${cell.dx}px`,
              "--travel-y": `${cell.dy}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
