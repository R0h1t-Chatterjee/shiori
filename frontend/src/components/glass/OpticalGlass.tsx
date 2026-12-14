import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
} from "react";
import { displacementTexture } from "./displacementMap";
import { glassPresets, type GlassMaterial } from "./glassPresets";
import "../../styles/optical-glass.css";

let activeFilters = 0;
export interface OpticalGlassProps extends HTMLAttributes<HTMLDivElement> {
  material?: GlassMaterial;
  refract?: boolean;
  forceFallback?: boolean;
  strength?: number;
}
/** CSS support is only eligibility, never evidence that backdrop displacement painted. */
export default function OpticalGlass({
  material = "smoked",
  refract = false,
  forceFallback = false,
  strength,
  className = "",
  style,
  children,
  ...props
}: OpticalGlassProps) {
  const root = useRef<HTMLDivElement>(null),
    id = `member-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [map, setMap] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);
  const [eligible, setEligible] = useState(false);
  const preset = glassPresets[material],
    scale = Math.max(0, Math.min(50, strength ?? preset.strength));
  useEffect(() => {
    const media = matchMedia(
      "(min-width: 800px) and (prefers-reduced-motion: no-preference)",
    );
    const sync = () => setEligible(media.matches);
    media.addEventListener("change", sync);
    sync();
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const element = root.current;
    // Conservative desktop Chromium enhancement; other engines retain the frosted base.
    if (
      !element ||
      !eligible ||
      !refract ||
      forceFallback ||
      !scale ||
      !/Chrome|Chromium|Edg\//.test(navigator.userAgent) ||
      !CSS.supports("backdrop-filter", 'url("#member-probe")') ||
      activeFilters >= 3
    ) {
      setMap(null);
      return;
    }
    activeFilters++;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const { width, height } = element.getBoundingClientRect();
        const url = displacementTexture({
          width,
          height,
          radius: preset.radius,
          bezel: preset.bezel,
        });
        setMap(url ? { url, width, height } : null);
      });
    };
    const observer = new ResizeObserver(measure),
      media = matchMedia(
        "(min-width: 800px) and (prefers-reduced-motion: no-preference)",
      );
    const changed = () => {
      if (!media.matches) setMap(null);
      else measure();
    };
    observer.observe(element);
    media.addEventListener("change", changed);
    measure();
    return () => {
      activeFilters--;
      observer.disconnect();
      media.removeEventListener("change", changed);
      cancelAnimationFrame(frame);
    };
  }, [forceFallback, refract, scale, preset, eligible]);
  const opticalStyle = {
    "--glass-blur": `${preset.blur}px`,
    "--glass-filter": map
      ? `url("#${id}") blur(${preset.blur}px) saturate(1.25) contrast(1.04)`
      : undefined,
    ...style,
  } as CSSProperties;
  return (
    <div
      {...props}
      ref={root}
      className={`optical-glass glass-${material} ${className}`}
      style={opticalStyle}
      data-optics={map ? "svg-candidate" : "frosted"}
    >
      {map && (
        <svg
          className="optical-definitions"
          aria-hidden="true"
          width="0"
          height="0"
        >
          <defs>
            <filter
              id={id}
              x="0"
              y="0"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={map.url}
                width="100%"
                height="100%"
                preserveAspectRatio="none"
                result="normal"
              />
              {[1 + preset.chroma, 1, 1 - preset.chroma].map(
                (factor, index) => (
                  <Fragment key={index}>
                    <feDisplacementMap
                      in="SourceGraphic"
                      in2="normal"
                      scale={scale * factor}
                      xChannelSelector="R"
                      yChannelSelector="G"
                      result={`displaced${index}`}
                    />
                    <feColorMatrix
                      in={`displaced${index}`}
                      type="matrix"
                      values={
                        index === 0
                          ? "1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0"
                          : index === 1
                            ? "0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0"
                            : "0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 0 1 0"
                      }
                      result={`channel${index}`}
                    />
                  </Fragment>
                ),
              )}
              <feBlend in="channel0" in2="channel1" mode="screen" result="rg" />
              <feBlend in="rg" in2="channel2" mode="screen" />
            </filter>
          </defs>
        </svg>
      )}
      <span className="optical-surface" aria-hidden="true" />
      <div className="optical-content">{children}</div>
    </div>
  );
}
