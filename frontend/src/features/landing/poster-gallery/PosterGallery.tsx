import { useEffect, useId, useMemo, useRef } from "react";
import { useCatalogResource } from "../../onboarding/onboarding.hooks";
import type { CatalogMovie } from "../../../services/movieCatalog/movieCatalog.types";
import { posterArtwork } from "./posterArtwork";
import { createPosterEngine } from "./posterEngine";
import "./poster-gallery.css";

export default function PosterGallery({
  suspended = false,
  forceFallback = false,
}: {
  suspended?: boolean;
  forceFallback?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null),
    stage = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null),
    spot = useRef<HTMLDivElement>(null);
  const focus = useRef<HTMLElement>(null),
    focusImage = useRef<HTMLImageElement>(null);
  const close = useRef<HTMLButtonElement>(null),
    entry = useRef<HTMLButtonElement>(null);
  const dim = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLSpanElement>(null),
    year = useRef<HTMLSpanElement>(null);
  const description = useRef<HTMLSpanElement>(null),
    caret = useRef<HTMLSpanElement>(null);
  const accessible = useRef<HTMLParagraphElement>(null);
  const caption = useRef<HTMLDivElement>(null), descriptionBox = useRef<HTMLDivElement>(null);
  const expand = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const visualDescriptionId = useId();
  const engine = useRef<ReturnType<typeof createPosterEngine> | null>(null);
  const resource = useCatalogResource<CatalogMovie[]>(
    "poster-cinema-artwork",
    [],
    (catalog, signal) => catalog.popular(signal),
  );
  const items = useMemo(() => posterArtwork(resource.data), [resource.data]);

  useEffect(() => {
    if (
      !items.length ||
      !root.current ||
      !stage.current ||
      !grid.current ||
      !spot.current ||
      !focus.current ||
      !focusImage.current ||
      !close.current ||
      !entry.current ||
      !title.current ||
      !year.current ||
      !description.current ||
      !caret.current ||
      !dim.current ||
      !accessible.current || !caption.current || !descriptionBox.current || !expand.current
    )
      return;
    const instance = createPosterEngine(
      {
        root: root.current,
        stage: stage.current,
        grid: grid.current,
        spot: spot.current,
        focus: focus.current,
        focusImage: focusImage.current,
        close: close.current,
        dim: dim.current,
        entry: entry.current,
        title: title.current,
        year: year.current,
        description: description.current,
        caret: caret.current,
        accessible: accessible.current,
        caption: caption.current,
        descriptionBox: descriptionBox.current,
        expand: expand.current,
      },
      items,
      { suspended, forceFallback },
    );
    engine.current = instance;
    return () => {
      instance.destroy();
      engine.current = null;
    };
    // Suspension is updated separately, preserving gallery position.
  }, [items, forceFallback]);
  useEffect(() => {
    engine.current?.suspend(suspended);
  }, [suspended]);

  return (
    <div ref={root} className="poster-gallery" inert={suspended}>
      <div ref={stage} className="poster-stage">
        {!items.length && (
          <div className="poster-loading-grid" aria-hidden="true">
            {Array.from({ length: 24 }, (_, index) => (
              <span key={index}>栞</span>
            ))}
          </div>
        )}
        <div
          ref={grid}
          className="poster-grid"
          role="group"
          aria-label="Movie artwork. Use arrow keys between tiles, Enter to focus."
        />
      </div>
      <div className="poster-dim" aria-hidden="true" />
      <div ref={spot} className="poster-spotlight" aria-hidden="true" />
      <div className="poster-vignette" aria-hidden="true" />
      <div className="poster-status">
        {resource.loading ? (
          <p role="status">Loading cinema artwork…</p>
        ) : !items.length ? (
          <>
            <p role="status">
              Movie artwork is unavailable. SHIORI’s story continues below.
            </p>
            <button type="button" onClick={resource.retry}>
              Retry artwork
            </button>
          </>
        ) : (
          <button ref={entry} type="button">
            Browse movie artwork <span aria-hidden="true">↗</span>
          </button>
        )}
        {items.length > 0 && (
          <p className="poster-instructions">
            <span className="poster-desktop-hint">
              Drag to explore · hold to pull back · select to focus
            </span>
            <span className="poster-touch-hint">
              Swipe sideways · select artwork · scroll down to continue
            </span>
            <span className="poster-motion-hint">
              Browse with arrow keys · select artwork · reduced motion
            </span>
          </p>
        )}
      </div>
      {/* Stable entry ref even while data loads; never an invisible focus target. */}
      {!items.length && (
        <button ref={entry} type="button" hidden>
          Browse movie artwork
        </button>
      )}
      <div ref={dim} className="poster-focus-dim" aria-hidden="true" />
      <section
        ref={focus}
        className="poster-focus-card"
        role="dialog"
        aria-modal="false"
        aria-label="Focused movie artwork"
        aria-describedby={descriptionId}
        hidden
      >
        <img ref={focusImage} alt="" draggable={false} />
        <button
          ref={close}
          className="poster-focus-close"
          type="button"
          aria-label="Return to Interactive Movie Gallery"
        >
          ×
        </button>
        <div
          ref={caption}
          className="poster-caption"
          tabIndex={0}
          aria-label="Movie synopsis"
          aria-describedby={descriptionId}
        >
          <div className="poster-caption-head" aria-hidden="true">
            <span ref={title} />
            <span ref={year} />
          </div>
          <button ref={expand} className="poster-caption-expand" type="button" aria-expanded="false" aria-controls={visualDescriptionId} hidden>Read more</button>
          <div ref={descriptionBox} id={visualDescriptionId} className="poster-caption-description" aria-hidden="true">
            <span ref={description} className="poster-description-text" />
            <span ref={caret} className="poster-caret" hidden />
          </div>
        </div>
        <p ref={accessible} id={descriptionId} className="poster-accessible" />
      </section>
    </div>
  );
}
