import { useEffect, useState, type RefObject } from "react";
export const LANDING_SECTIONS = [
  { id: "home", label: "HOME" },
  { id: "features", label: "FEATURES" },
  { id: "how-it-works", label: "HOW IT WORKS" },
] as const;
/** Section order is derived from geometry, not the order of navbar labels. */
export function activeLandingSection(
  rows: { id: string; top: number }[],
  boundary: number,
) {
  return (
    rows.filter((row) => row.top <= boundary).sort((a, b) => b.top - a.top)[0]
      ?.id ?? "home"
  );
}
export function useLandingSections(header: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState("home");
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      if (document.hidden) return;
      const rows = LANDING_SECTIONS.flatMap((section) => {
        const element = document.getElementById(section.id);
        return element
          ? [{ id: section.id, top: element.getBoundingClientRect().top }]
          : [];
      });
      setActive(
        activeLandingSection(
          rows,
          (header.current?.getBoundingClientRect().height ?? 80) + 24,
        ),
      );
    };
    const schedule = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(read);
    };
    const resize =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(schedule);
    if (header.current) resize?.observe(header.current);
    const main = document.getElementById("main-content");
    if (main) resize?.observe(main);
    LANDING_SECTIONS.forEach((section) => {
      const element = document.getElementById(section.id);
      if (element) resize?.observe(element);
    });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("hashchange", schedule);
    document.addEventListener("visibilitychange", schedule);
    read();
    return () => {
      cancelAnimationFrame(frame);
      resize?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [header]);
  return LANDING_SECTIONS.findIndex((section) => section.id === active);
}
