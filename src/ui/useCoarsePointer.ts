import { useEffect, useState } from "react";

const QUERY = "(pointer: coarse)";

/**
 * Whether the primary pointer is a finger.
 *
 * Tracks changes, so a tablet that gains or loses a mouse switches over.
 */
export function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(
    () => typeof window !== "undefined" && window.matchMedia?.(QUERY).matches === true,
  );

  useEffect(() => {
    const media = window.matchMedia?.(QUERY);
    if (!media) return;
    const sync = () => setCoarse(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return coarse;
}
