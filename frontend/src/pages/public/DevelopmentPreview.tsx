import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import IntroLoader from "../../features/landing/IntroLoader";
import SpiralGallery from "../../features/landing/SpiralGallery";
import PosterGallery from "../../features/landing/poster-gallery/PosterGallery";
import LiquidNavbar from "../../features/landing/navigation/LiquidNavbar";
import DissolveEffect from "../../features/landing/DissolveEffect";
import AuthDialog from "../../features/auth/AuthDialog";
import type { AuthView } from "../../features/auth/auth.types";
import "../../styles/development-preview.css";
const LegacyGlass = lazy(() => import("../../features/landing/HeroScene"));

function ReferenceFrame({ suspended }: { suspended: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    let intersects = false;
    const update = () => setActive(intersects && !document.hidden);
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            intersects = !!entry?.isIntersecting;
            update();
          });
    if (root.current) observer?.observe(root.current);
    if (!observer) {
      intersects = true;
      update();
    }
    document.addEventListener("visibilitychange", update);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return (
    <div ref={root} className="preview-reference-frame">
      {active && !suspended ? (
        <iframe
          className="preview-reference-frame"
          src="/dev/preview/poster-reference"
          title="Supplied poster baseline using real movie artwork"
        />
      ) : (
        <p role="status">
          Reference playback pauses outside the viewport or during
          authentication.
        </p>
      )}
    </div>
  );
}

export default function DevelopmentPreview() {
  const [splash, setSplash] = useState<{
    original: boolean;
    key: number;
  } | null>(null);
  const [fallback, setFallback] = useState(false);
  const [ditherKey, setDitherKey] = useState(0);
  const [auth, setAuth] = useState<AuthView | null>(null);
  const [gallery, setGallery] = useState<
    "poster" | "reference" | "spiral" | "glass"
  >("poster");
  const [navigation, setNavigation] = useState(0);
  const [originalWater, setOriginalWater] = useState(false);
  return (
    <main className="development-preview">
      <h1>SHIORI · preview laboratory</h1>
      <p>
        Development-only rendering previews. No authenticated session is
        created.
      </p>
      <nav aria-label="preview previews">
        <button onClick={() => setSplash({ original: true, key: Date.now() })}>
          Original splash
        </button>
        <button onClick={() => setSplash({ original: false, key: Date.now() })}>
          Refined splash
        </button>
        <button
          aria-pressed={fallback}
          onClick={() => setFallback((value) => !value)}
        >
          Force lightweight fallback
        </button>
        <button onClick={() => setAuth("signin")}>Open auth V3 states</button>
        <Link to="/">Full landing · poster × navigation</Link>
      </nav>
      <nav aria-label="Gallery comparison">
        {(["poster", "reference", "spiral", "glass"] as const).map((mode) => (
          <button
            key={mode}
            aria-pressed={gallery === mode}
            onClick={() => setGallery(mode)}
          >
            {mode === "poster"
              ? "SHIORI poster"
              : mode === "reference"
                ? "Supplied poster baseline"
                : `Legacy ${mode}`}
          </button>
        ))}
      </nav>
      {splash && (
        <IntroLoader key={splash.key} preview original={splash.original} />
      )}
      <section
        className="development-preview-stage"
        aria-label="Cinema gallery comparison"
      >
        {gallery === "poster" ? (
          <PosterGallery forceFallback={fallback} suspended={auth !== null} />
        ) : gallery === "reference" ? (
          <ReferenceFrame suspended={auth !== null} />
        ) : gallery === "spiral" ? (
          <SpiralGallery key={String(fallback)} forceFallback={fallback} />
        ) : (
          <Suspense fallback={<p role="status">Preparing legacy glass…</p>}>
            <LegacyGlass />
          </Suspense>
        )}
      </section>
      {gallery === "reference" && (
        <p>
          The supplied 400-cell engine runs in its own document with real
          catalogue artwork. Only source-safety cleanup and data substitution
          are applied. Its original interaction/accessibility limitations remain
          observable; production uses the hardened SHIORI engine.
        </p>
      )}
      <section
        className="preview-navigation-comparison"
        aria-label="navigation reference comparison"
      >
        <h2>navigation · original material / SHIORI material</h2>
        <p>
          Both views retain the supplied spring bodies and shader geometry, with
          lifecycle fixes. Sound and unrelated icon scenes are disabled.
        </p>
        <button
          aria-pressed={originalWater}
          onClick={() => setOriginalWater((value) => !value)}
        >
          {originalWater
            ? "Original navigation material"
            : "SHIORI neutral / amber material"}
        </button>
        <div className="preview-navigation-stage">
          <LiquidNavbar
            items={["HOME", "FEATURES", "HOW IT WORKS"].map((label) => ({
              label,
            }))}
            active={navigation}
            tone="dark"
            sound={false}
            paused={auth !== null}
            forceFallback={fallback}
            referenceTone={originalWater}
            onChange={(index) => setNavigation(index)}
          />
        </div>
        <p>
          This isolated selection preview has no section destinations; use the
          full landing to check native section scrolling.
        </p>
      </section>
      <section>
        <h2>Cinema, between scenes.</h2>
        <p>
          Scroll through this restrained amber transition. The effect runs once
          per mount.
        </p>
        <DissolveEffect key={ditherKey} />
        <button onClick={() => setDitherKey((value) => value + 1)}>
          Replay dither experiment
        </button>
        <p>The production landing does not mount this experiment.</p>
      </section>
      <AuthDialog
        mode={auth === "passkey" ? "signin" : auth}
        {...(auth ? { previewView: auth } : {})}
        onPreviewView={setAuth}
        onPreviewDismiss={() => setAuth(null)}
      />
    </main>
  );
}
