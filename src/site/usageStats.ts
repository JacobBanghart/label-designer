/**
 * The anonymous usage stats (docs/telemetry.md): that a page was opened, and
 * which of a fixed list of controls was used. Shared by the landing page and
 * the editor, so it imports nothing from either.
 */

import type { EditorAction } from "../editor/store.ts";
import type { Locale } from "../i18n/locales.ts";
import { track } from "./telemetry.ts";
import type { EventProps } from "./telemetryEvents.ts";

type Action = NonNullable<EventProps<"action">["name"]>;
type ActionKind = NonNullable<EventProps<"action">["kind"]>;

/** Whether the page before this one was on this site; its address goes no further. */
export function cameFrom(referrer: string, origin: string): "this_site" | "elsewhere" {
  try {
    return new URL(referrer).origin === origin ? "this_site" : "elsewhere";
  } catch {
    return "elsewhere";
  }
}

/** Whether this browser already holds a saved label (the same test as public/skip-to-app.js). */
export function hasSavedLabels(storage: Pick<Storage, "getItem">): boolean {
  const library = storage.getItem("label-designer:library");
  return (
    (library !== null && library !== "{}") || storage.getItem("label-designer:current") !== null
  );
}

export function countPageView(page: "landing" | "editor", locale: Locale): void {
  try {
    track("page_view", {
      page,
      came_from: cameFrom(document.referrer, location.origin),
      returning: hasSavedLabels(localStorage),
      ui_language: locale,
    });
  } catch {
    // Stats never get in the way.
  }
}

export function countAction(name: Action, kind?: ActionKind): void {
  try {
    track("action", kind ? { name, kind } : { name });
  } catch {
    // Stats never get in the way.
  }
}

/** The action an edit counts as, or null for the many that aren't counted. */
export function editAction(edit: EditorAction): { name: Action; kind?: ActionKind } | null {
  switch (edit.type) {
    case "addText":
      return { name: "element_added", kind: "text" };
    case "addShape":
      return { name: "element_added", kind: "shape" };
    case "addElement": {
      const { kind } = edit.element;
      return {
        name: "element_added",
        kind: kind === "text" || kind === "image" || kind === "barcode" ? kind : "shape",
      };
    }
    default:
      return null;
  }
}
