/**
 * Arrow keys for a tab strip, per the WAI-ARIA tabs pattern: Left/Right move
 * between tabs (wrapping), Home/End jump to the ends, and the tab moved to is
 * selected and focused. Only the selected tab is in the Tab order (each tab
 * sets tabIndex 0 when selected, -1 otherwise), so Tab goes straight on to the
 * panel instead of through every tab.
 *
 * Tabs are found by id as `tab-<value>`.
 */

import type { KeyboardEvent } from "react";

import { rovingIndex } from "./rovingIndex.ts";

export function tablistKeyDown<T extends string>(
  event: KeyboardEvent,
  tabs: readonly T[],
  current: T,
  select: (tab: T) => void,
): void {
  const next = rovingIndex(tabs.indexOf(current), event.key, tabs.length, "horizontal");
  if (next === null) return;
  event.preventDefault();
  // Arrows would otherwise also nudge the selected element.
  event.stopPropagation();
  const tab = tabs[next]!;
  select(tab);
  document.getElementById(`tab-${tab}`)?.focus();
}
