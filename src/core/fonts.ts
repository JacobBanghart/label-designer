/**
 * Typefaces: the bundled ones, and the gate that loads them before anything
 * measures or draws text.
 *
 * Why bundle fonts at all: the generic families (sans-serif, serif, monospace)
 * resolve to whatever the machine has, so the same label measured on two
 * computers wraps differently -- and a thermal printer has no say in it. A
 * bundled face is the same glyphs everywhere. The generics stay available,
 * unchanged, because existing documents use them.
 *
 * Why it lives in core: textLayout's font string and the rasterizer's gate
 * both depend on it, and they must agree with the editor exactly.
 *
 * Every face is a variable font covering regular to bold in one file, subset
 * to Latin (Basic Latin, Latin-1 and common punctuation), self-hosted from
 * /assets so the CSP's default-src 'self' covers it. Characters outside the
 * subset fall back to the generic family -- the same way in the editor and the
 * print, since both run in the one browser. Italic is synthesised by the
 * browser; a second file per face would double the weight for a style labels
 * rarely use. Licences ship beside the build in public/fonts/.
 */

import interUrl from "../assets/fonts/inter-latin-wght.woff2?url";
import jetbrainsMonoUrl from "../assets/fonts/jetbrains-mono-latin-wght.woff2?url";
import nunitoUrl from "../assets/fonts/nunito-latin-wght.woff2?url";
import robotoCondensedUrl from "../assets/fonts/roboto-condensed-latin-wght.woff2?url";
import robotoSlabUrl from "../assets/fonts/roboto-slab-latin-wght.woff2?url";

export type GenericFamily = "sans-serif" | "serif" | "monospace";

export const GENERIC_FAMILIES: readonly GenericFamily[] = ["sans-serif", "serif", "monospace"];

export interface BundledFont {
  /** The family name stored on text elements and registered with the browser. */
  family: string;
  /** What it is for, shown under the name in the picker. */
  description: string;
  /** Drawn instead while the face loads, or if it cannot. */
  fallback: GenericFamily;
  /** The weight range the variable font covers, as a FontFace descriptor. */
  weight: string;
  url: string;
}

export const BUNDLED_FONTS: readonly BundledFont[] = [
  {
    family: "Inter",
    description: "Clean grotesque, crisp when small",
    fallback: "sans-serif",
    weight: "100 900",
    url: interUrl,
  },
  {
    family: "Roboto Condensed",
    description: "Narrow, fits long addresses",
    fallback: "sans-serif",
    weight: "100 900",
    url: robotoCondensedUrl,
  },
  {
    family: "Roboto Slab",
    description: "Slab serif, sturdy on thermal paper",
    fallback: "serif",
    weight: "100 900",
    url: robotoSlabUrl,
  },
  {
    family: "Nunito",
    description: "Rounded and friendly",
    fallback: "sans-serif",
    weight: "200 1000",
    url: nunitoUrl,
  },
  {
    family: "JetBrains Mono",
    description: "Monospace, for codes and SKUs",
    fallback: "monospace",
    weight: "100 800",
    url: jetbrainsMonoUrl,
  },
];

export function bundledFont(family: string): BundledFont | undefined {
  return BUNDLED_FONTS.find((font) => font.family === family);
}

function isGeneric(family: string): family is GenericFamily {
  return (GENERIC_FAMILIES as readonly string[]).includes(family);
}

/**
 * `family` as a CSS font-family value. Generic families pass through unchanged,
 * so documents that use them render exactly as before; a bundled family is
 * quoted and followed by its fallback.
 */
export function cssFontFamily(family: string): string {
  if (isGeneric(family)) return family;
  const quoted = `"${family.replace(/["\\]/g, "")}"`;
  const font = bundledFont(family);
  return font ? `${quoted}, ${font.fallback}` : `${quoted}, sans-serif`;
}

/*
 * ---------------------------------------------------------------------------
 * Loading.
 * ---------------------------------------------------------------------------
 */

/** What loading needs from the environment; injectable so it is testable. */
export interface FontEnvironment {
  /** Fetch and register one face. Rejects when it cannot. */
  load(font: BundledFont): Promise<void>;
}

/** The browser: a FontFace added to document.fonts. Null outside one. */
export function browserFontEnvironment(): FontEnvironment | null {
  const fonts = globalThis.document?.fonts;
  if (typeof globalThis.FontFace !== "function" || !fonts) return null;
  return {
    async load(font) {
      const face = new FontFace(font.family, `url(${font.url}) format("woff2")`, {
        weight: font.weight,
        style: "normal",
        display: "block",
      });
      await face.load();
      fonts.add(face);
    },
  };
}

export interface FontLoader {
  /**
   * Load one family. Resolves once it is ready -- or failed, in which case the
   * fallback draws -- and never rejects: a missing font must not stop a print.
   * Generic and unknown families resolve at once. Idempotent.
   */
  loadFamily(family: string): Promise<void>;
  /** Load every bundled family a document's text uses. */
  ensureDocumentFonts(doc: { elements: readonly { kind: string }[] }): Promise<void>;
  /** Load all of them, for the picker that shows each name in its own face. */
  loadAll(): Promise<void>;
  /** True once `family` is ready to measure with (always for generics). */
  isReady(family: string): boolean;
  /** Bumped each time a face finishes loading; text measured before is stale. */
  version: () => number;
  /** Called after each face loads. Returns an unsubscribe. */
  subscribe: (listener: () => void) => () => void;
}

/** Bundled families used by the text in `doc`, without repeats. */
export function documentFontFamilies(doc: { elements: readonly { kind: string }[] }): string[] {
  const families = new Set<string>();
  for (const el of doc.elements) {
    if (el.kind !== "text") continue;
    const family = (el as { fontFamily?: unknown }).fontFamily;
    if (typeof family === "string" && bundledFont(family)) families.add(family);
  }
  return [...families];
}

export function createFontLoader(env: () => FontEnvironment | null): FontLoader {
  const pending = new Map<string, Promise<void>>();
  const ready = new Set<string>();
  const listeners = new Set<() => void>();
  let loads = 0;

  const loadFamily = (family: string): Promise<void> => {
    const font = bundledFont(family);
    if (!font) return Promise.resolve();
    const existing = pending.get(family);
    if (existing) return existing;
    const environment = env();
    // No FontFace (Node, an old browser): nothing to wait for. The fallback
    // draws, the same in the editor and the print.
    if (!environment) return Promise.resolve();
    const promise = environment.load(font).then(
      () => {
        ready.add(family);
        loads += 1;
        for (const listener of listeners) listener();
      },
      () => {
        // Forget the failure so a later call can retry (say, back online).
        pending.delete(family);
      },
    );
    pending.set(family, promise);
    return promise;
  };

  return {
    loadFamily,
    async ensureDocumentFonts(doc) {
      await Promise.all(documentFontFamilies(doc).map(loadFamily));
    },
    async loadAll() {
      await Promise.all(BUNDLED_FONTS.map((font) => loadFamily(font.family)));
    },
    isReady: (family) => !bundledFont(family) || ready.has(family),
    version: () => loads,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The app's one loader, over the browser's FontFace API. */
export const fontLoader: FontLoader = createFontLoader(browserFontEnvironment);
