import { describe, expect, it } from "vite-plus/test";

import { enqueue, fitInBox, LruCache, thumbKey } from "./thumbnails.ts";

describe("LruCache", () => {
  it("forgets the least recently used entry past its limit", () => {
    const cache = new LruCache<number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a");
    cache.set("c", 3);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);
    expect(cache.size).toBe(2);
  });
});

describe("thumbKey", () => {
  it("changes when the label is saved with changes, which invalidates its thumbnail", () => {
    expect(thumbKey({ id: "d" }, 1)).not.toBe(thumbKey({ id: "d" }, 2));
    expect(thumbKey({ id: "d" }, 1)).toBe(thumbKey({ id: "d" }, 1));
  });
});

describe("fitInBox", () => {
  it("keeps the label's aspect inside the box", () => {
    expect(fitInBox(812, 1218, 60)).toEqual({ width: 40, height: 60 });
    expect(fitInBox(406, 203, 60)).toEqual({ width: 60, height: 30 });
  });
});

describe("enqueue", () => {
  it("runs jobs one at a time, in order, even when one fails", async () => {
    const log: string[] = [];
    const job =
      (name: string, ms: number, fail = false) =>
      () =>
        new Promise<void>((resolve, reject) =>
          setTimeout(() => {
            log.push(name);
            if (fail) reject(new Error(name));
            else resolve();
          }, ms),
        );
    const a = enqueue(job("a", 20));
    const b = enqueue(job("b", 1, true));
    const c = enqueue(job("c", 1));
    await Promise.allSettled([a, b, c]);
    expect(log).toEqual(["a", "b", "c"]);
  });
});
