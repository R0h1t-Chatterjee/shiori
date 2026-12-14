import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import useGpuSupport from "../../hooks/useGpuSupport";
import {
  useArtworkAtmosphere,
  useCatalogResource,
} from "../onboarding/onboarding.hooks";
import type { CatalogMovie } from "../../services/movieCatalog/movieCatalog.types";
import { galleryMovies, scrollProgress } from "./preview.model";
import "../../styles/development-preview.css";

const SpiralCanvas = lazy(() => import("./SpiralCanvas"));

class GalleryBoundary extends Component<
  { children: ReactNode; onFailure: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Poster({ movie }: { movie: CatalogMovie | undefined }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="preview-static-poster">
      {movie?.posterUrl && !failed ? (
        <img
          src={movie.posterUrl}
          alt=""
          decoding="async"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span>
          栞<small>YOUR NEXT STORY</small>
        </span>
      )}
    </div>
  );
}

export default function SpiralGallery({
  forceFallback = false,
}: {
  forceFallback?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const support = useGpuSupport();
  const [constrained, setConstrained] = useState(true);
  const [active, setActive] = useState(false);
  const [entered, setEntered] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [load, setLoad] = useState(false);
  // The resource key changes only once the viewport is approached, never per scroll frame.
  const loadedCatalog = useCatalogResource<CatalogMovie[]>(
    load ? "preview-artwork" : "preview-idle",
    [],
    (adapter, signal) => (load ? adapter.popular(signal) : Promise.resolve([])),
  );
  const movies = useMemo(
    () => galleryMovies(loadedCatalog.data),
    [loadedCatalog.data],
  );
  const atmosphere = useArtworkAtmosphere(movies[0]?.posterUrl ?? null);
  const fail = useCallback(() => setFailed(true), []);
  const markReady = useCallback(() => setReady(true), []);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const media = window.matchMedia("(max-width: 810px), (pointer: coarse)");
    let inView = false;
    let frame = 0;
    const geometry = () => {
      frame = 0;
      const rect = element.getBoundingClientRect();
      progress.current = scrollProgress(rect.top, rect.height);
      element.style.setProperty(
        "--preview-parallax",
        `${progress.current * 24}px`,
      );
    };
    const schedule = () => {
      if (!frame && inView && !document.hidden)
        frame = requestAnimationFrame(geometry);
    };
    const update = () => {
      setConstrained(media.matches);
      setActive(inView && !document.hidden);
      schedule();
    };
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              inView = !!entry?.isIntersecting;
              if (inView) {
                setEntered(true);
                setLoad(true);
              }
              update();
            },
            { rootMargin: "120px", threshold: 0 },
          );
    observer?.observe(element);
    if (!observer) {
      inView = true;
      setEntered(true);
      setLoad(true);
    }
    update();
    media.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      media.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  const showCanvas =
    entered &&
    !constrained &&
    !forceFallback &&
    support === "supported" &&
    !failed &&
    movies.length > 0;
  useEffect(() => {
    if (!showCanvas) setReady(false);
  }, [showCanvas]);
  const loading = loadedCatalog.loading;
  return (
    <div
      ref={root}
      className="preview-gallery"
      style={{ "--preview-atmosphere": atmosphere } as CSSProperties}
    >
      <div className="preview-art" aria-hidden="true">
        {(!showCanvas || !ready) && (
          <div className="preview-static">
            {Array.from({ length: 5 }, (_, i) => (
              <Poster key={movies[i]?.id ?? i} movie={movies[i]} />
            ))}
          </div>
        )}
        {showCanvas && (
          <GalleryBoundary onFailure={fail}>
            <Suspense fallback={null}>
              <div className="preview-canvas" data-ready={ready}>
                <SpiralCanvas
                  movies={movies}
                  active={active}
                  progress={progress}
                  onFailure={fail}
                  onReady={markReady}
                />
              </div>
            </Suspense>
          </GalleryBoundary>
        )}
      </div>
      <p className="preview-art-status" role="status">
        {loading || (showCanvas && !ready)
          ? "Preparing cinema artwork…"
          : !movies.length
            ? "Movie artwork unavailable. Explore SHIORI below."
            : failed
              ? "Showing a lightweight artwork preview."
              : ""}
      </p>
      {!loading && !movies.length && (
        <button
          className="preview-retry"
          type="button"
          onClick={loadedCatalog.retry}
        >
          Retry artwork
        </button>
      )}
    </div>
  );
}
