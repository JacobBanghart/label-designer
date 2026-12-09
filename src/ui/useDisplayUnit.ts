/**
 * The unit lengths are shown in.
 *
 * A UI preference, deliberately NOT part of the document: two people opening
 * the same label should each see their own preferred unit, and switching units
 * must never touch stored geometry.
 *
 * A new visitor starts in their region's unit -- inches in the US (and
 * Liberia and Myanmar), millimetres everywhere else -- from their browser's
 * first language. Anyone who has been here before keeps what they had: a
 * saved choice always wins, and with none saved, someone who already has
 * labels stays in inches, the only unit there used to be.
 */

import { useEffect, useState } from "react";

import { DISPLAY_UNITS, type DisplayUnit } from "../core/units.ts";
import { defaultUnitFor } from "../i18n/locales.ts";

const KEY = "label-designer:unit";

/** The unit to start with; see the file comment. */
export function initialUnit(
  stored: string | null,
  languages: readonly string[],
  hasLabels: boolean,
): DisplayUnit {
  if (DISPLAY_UNITS.includes(stored as DisplayUnit)) return stored as DisplayUnit;
  if (hasLabels) return "in";
  return defaultUnitFor(languages);
}

/** Whether this browser already holds labels (src/storage/library.ts and its predecessor). */
function hasSavedLabels(): boolean {
  const library = localStorage.getItem("label-designer:library");
  return (
    (library !== null && library !== "{}") ||
    localStorage.getItem("label-designer:current") !== null
  );
}

function readStored(): DisplayUnit {
  const languages = typeof navigator === "undefined" ? [] : navigator.languages;
  try {
    return initialUnit(localStorage.getItem(KEY), languages, hasSavedLabels());
  } catch {
    return initialUnit(null, languages, false);
  }
}

export function useDisplayUnit(): [DisplayUnit, (unit: DisplayUnit) => void] {
  const [unit, setUnit] = useState<DisplayUnit>(readStored);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, unit);
    } catch {
      // A lost preference is not worth surfacing.
    }
  }, [unit]);

  return [unit, setUnit];
}
