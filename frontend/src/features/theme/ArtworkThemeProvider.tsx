import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { amberPalette, extractArtworkPalette } from "./themePalette";
const ArtworkTheme = createContext<(url: string | null) => void>(
  () => undefined,
);
export function useArtworkTheme() {
  return useContext(ArtworkTheme);
}
export default function ArtworkThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [url, setUrl] = useState<string | null>(null),
    [palette, setPalette] = useState(amberPalette);
  const feature = useCallback((value: string | null) => setUrl(value), []);
  useEffect(() => {
    let current = true;
    setPalette(amberPalette);
    void extractArtworkPalette(url).then((value) => {
      if (current) setPalette(value);
    });
    return () => {
      current = false;
    };
  }, [url]);
  const style = useMemo(
    () =>
      ({
        "--ambient-primary": palette.primary,
        "--ambient-secondary": palette.secondary,
        "--ambient-primary-color": `rgb(${palette.primary})`,
        "--ambient-secondary-color": `rgb(${palette.secondary})`,
      }) as CSSProperties,
    [palette],
  );
  return (
    <ArtworkTheme.Provider value={feature}>
      <div className="member-atmosphere" style={style}>
        {children}
      </div>
    </ArtworkTheme.Provider>
  );
}
