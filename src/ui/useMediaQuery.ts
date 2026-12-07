import { useEffect, useState } from "react";

/**
 * The phone layout's breakpoint. app.css switches to the stacked phone layout
 * at the same width; keep the two in step.
 */
export const NARROW_QUERY = "(max-width: 720px)";

/** Whether a media query matches, tracking changes (a rotated phone, a resized window). */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia?.(query).matches === true,
  );

  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return;
    const sync = () => setMatches(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [query]);

  return matches;
}
