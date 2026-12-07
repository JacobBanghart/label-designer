import { describe, expect, it } from "vite-plus/test";

import {
  BUNDLED_FONTS,
  createFontLoader,
  cssFontFamily,
  documentFontFamilies,
  type BundledFont,
  type FontEnvironment,
} from "./fonts.ts";
import { textFont } from "./textLayout.ts";

/** An environment whose loads resolve or reject only when the test says so. */
function controlledEnvironment() {
  const calls: string[] = [];
  const settle = new Map<string, { resolve: () => void; reject: (e: Error) => void }>();
  const env: FontEnvironment = {
    load(font: BundledFont) {
      calls.push(font.family);
      return new Promise<void>((resolve, reject) => settle.set(font.family, { resolve, reject }));
    },
  };
  return { env, calls, settle };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("cssFontFamily", () => {
  it("passes the generic families through unchanged, so old documents render as before", () => {
    expect(cssFontFamily("sans-serif")).toBe("sans-serif");
    expect(cssFontFamily("serif")).toBe("serif");
    expect(cssFontFamily("monospace")).toBe("monospace");
  });

  it("quotes a bundled family and falls back to its generic", () => {
    expect(cssFontFamily("Roboto Slab")).toBe('"Roboto Slab", serif');
    expect(cssFontFamily("JetBrains Mono")).toBe('"JetBrains Mono", monospace');
  });

  it("cannot be used to break out of the quotes", () => {
    expect(cssFontFamily('Evil"; x')).toBe('"Evil; x", sans-serif');
  });

  it("is what the shared text layout's font string uses", () => {
    const el = { bold: true, italic: false, fontFamily: "Inter" };
    expect(textFont(el, 40)).toBe('bold 40px "Inter", sans-serif');
    expect(textFont({ ...el, fontFamily: "serif" }, 40)).toBe("bold 40px serif");
  });
});

describe("bundled fonts", () => {
  it("are a handful of distinct, Latin-subset woff2 faces", () => {
    expect(BUNDLED_FONTS.length).toBeGreaterThanOrEqual(4);
    expect(BUNDLED_FONTS.length).toBeLessThanOrEqual(6);
    expect(new Set(BUNDLED_FONTS.map((f) => f.family)).size).toBe(BUNDLED_FONTS.length);
    for (const font of BUNDLED_FONTS) expect(font.url).toMatch(/\.woff2/);
  });
});

describe("documentFontFamilies", () => {
  it("lists each bundled family the text uses once, ignoring generics and other kinds", () => {
    const doc = {
      elements: [
        { kind: "text", fontFamily: "Inter" },
        { kind: "text", fontFamily: "sans-serif" },
        { kind: "text", fontFamily: "Inter" },
        { kind: "rect" },
        { kind: "text", fontFamily: "Nunito" },
        { kind: "text", fontFamily: "Not A Font" },
      ],
    };
    expect(documentFontFamilies(doc)).toEqual(["Inter", "Nunito"]);
  });
});

describe("createFontLoader", () => {
  it("treats generic and unknown families as ready without loading anything", async () => {
    const { env, calls } = controlledEnvironment();
    const loader = createFontLoader(() => env);
    await loader.loadFamily("sans-serif");
    await loader.loadFamily("Comic Whatever");
    expect(calls).toEqual([]);
    expect(loader.isReady("monospace")).toBe(true);
  });

  it("does not resolve the gate until the face has loaded", async () => {
    const { env, settle } = controlledEnvironment();
    const loader = createFontLoader(() => env);
    let done = false;
    const gate = loader
      .ensureDocumentFonts({ elements: [{ kind: "text", fontFamily: "Inter" } as never] })
      .then(() => (done = true));
    await flush();
    expect(done).toBe(false);
    expect(loader.isReady("Inter")).toBe(false);
    settle.get("Inter")!.resolve();
    await gate;
    expect(done).toBe(true);
    expect(loader.isReady("Inter")).toBe(true);
  });

  it("loads each family once however often it is asked", async () => {
    const { env, calls, settle } = controlledEnvironment();
    const loader = createFontLoader(() => env);
    const a = loader.loadFamily("Nunito");
    const b = loader.loadFamily("Nunito");
    settle.get("Nunito")!.resolve();
    await Promise.all([a, b]);
    await loader.loadFamily("Nunito");
    expect(calls).toEqual(["Nunito"]);
  });

  it("bumps the version and tells subscribers when a face lands, so the editor re-measures", async () => {
    const { env, settle } = controlledEnvironment();
    const loader = createFontLoader(() => env);
    const heard: number[] = [];
    const unsubscribe = loader.subscribe(() => heard.push(loader.version()));
    expect(loader.version()).toBe(0);
    const load = loader.loadFamily("Roboto Slab");
    settle.get("Roboto Slab")!.resolve();
    await load;
    expect(heard).toEqual([1]);
    unsubscribe();
    const next = loader.loadFamily("Inter");
    settle.get("Inter")!.resolve();
    await next;
    expect(heard).toEqual([1]);
    expect(loader.version()).toBe(2);
  });

  it("never rejects on a failed load -- the fallback prints -- and retries later", async () => {
    const { env, calls, settle } = controlledEnvironment();
    const loader = createFontLoader(() => env);
    const first = loader.loadFamily("Inter");
    settle.get("Inter")!.reject(new Error("offline"));
    await expect(first).resolves.toBeUndefined();
    expect(loader.isReady("Inter")).toBe(false);
    const second = loader.loadFamily("Inter");
    settle.get("Inter")!.resolve();
    await second;
    expect(calls).toEqual(["Inter", "Inter"]);
    expect(loader.isReady("Inter")).toBe(true);
  });

  it("resolves at once where there is no FontFace (Node), drawing the fallback", async () => {
    const loader = createFontLoader(() => null);
    await expect(loader.loadAll()).resolves.toBeUndefined();
    expect(loader.isReady("Inter")).toBe(false);
  });

  it("loadAll asks for every bundled face", async () => {
    const { env, calls, settle } = controlledEnvironment();
    const loader = createFontLoader(() => env);
    const all = loader.loadAll();
    for (const font of BUNDLED_FONTS) settle.get(font.family)!.resolve();
    await all;
    expect(calls).toEqual(BUNDLED_FONTS.map((f) => f.family));
  });
});
