import { useState } from "react";
import { Link } from "react-router";
import OpticalGlass from "../../components/glass/OpticalGlass";
import ArtworkThemeProvider from "../../features/theme/ArtworkThemeProvider";
import {
  glassPresets,
  type GlassMaterial,
} from "../../components/glass/glassPresets";
import "../../styles/app-shell.css";
export default function OpticalPlayground() {
  const [fallback, setFallback] = useState(false),
    [strength, setStrength] = useState(24),
    [ambient, setAmbient] = useState(0.45);
  if (!import.meta.env.DEV) return null;
  return (
    <ArtworkThemeProvider>
      <main className="member-shell" style={{ padding: 32 }}>
        <Link className="member-text-link" to="/dev/app/home">
          Application preview ↗
        </Link>
        <h1>member optical playground</h1>
        <p>
          Development only. An SVG candidate is not a claim of verified optical
          rendering.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
          <label>
            <input
              type="checkbox"
              checked={fallback}
              onChange={(e) => setFallback(e.target.checked)}
            />{" "}
            Force CSS fallback
          </label>
          <label>
            Refraction strength{" "}
            <input
              type="range"
              min="0"
              max="50"
              value={strength}
              onChange={(e) => setStrength(Number(e.target.value))}
            />
          </label>
          <label>
            Ambient intensity{" "}
            <input
              type="range"
              min="0"
              max="1"
              step=".05"
              value={ambient}
              onChange={(e) => setAmbient(Number(e.target.value))}
            />
          </label>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,260px),1fr))",
            gap: 24,
            marginTop: 30,
            padding: 24,
            background: `repeating-linear-gradient(125deg,rgb(255 194 71 / ${ambient}),#141b22 80px,#090d11 140px)`,
          }}
        >
          {(Object.keys(glassPresets) as GlassMaterial[]).map((material) => (
            <OpticalGlass
              key={material}
              material={material}
              refract
              forceFallback={fallback}
              strength={material === "frosted" ? 0 : strength}
            >
              <div style={{ padding: 32, minHeight: 220 }}>
                <h2>{material}</h2>
                <p>
                  Resize this page and compare edges over the striped scene.
                </p>
                <button type="button" className="member-subtle-button">
                  Readable control
                </button>
              </div>
            </OpticalGlass>
          ))}
        </div>
        <p>
          At most three simultaneous SVG surfaces; maps are cached, quantized
          and limited to 384px. Mobile, reduced motion and unsupported engines
          use frosted glass.
        </p>
      </main>
    </ArtworkThemeProvider>
  );
}
