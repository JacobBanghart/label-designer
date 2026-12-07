import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { createAutosaver, type AutosaveResult } from "./useAutosave.ts";

describe("createAutosaver", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function setup() {
    const saved: string[] = [];
    const results: AutosaveResult[] = [];
    const saver = createAutosaver<string>(
      (value) => saved.push(value),
      (result) => results.push(result),
      400,
    );
    return { saver, saved, results };
  }

  it("debounces a burst of changes into one save of the newest value", () => {
    const { saver, saved } = setup();
    saver.schedule("a");
    vi.advanceTimersByTime(200);
    saver.schedule("ab");
    vi.advanceTimersByTime(200);
    saver.schedule("abc");
    expect(saved).toEqual([]);

    vi.advanceTimersByTime(400);
    expect(saved).toEqual(["abc"]);
  });

  /*
   * The data-loss case: an edit, then within the debounce window the user opens
   * another label. Without a flush the new document reschedules the timer and
   * the old document's last edit is never written.
   */
  it("keeps an edit made just before switching documents when flushed first", () => {
    const { saver, saved } = setup();
    saver.schedule("label A, renamed");
    vi.advanceTimersByTime(100);

    expect(saver.flush()).toBe(true);
    saver.schedule("label B");
    vi.advanceTimersByTime(400);

    expect(saved).toEqual(["label A, renamed", "label B"]);
  });

  it("does not save the flushed value a second time when the timer would have fired", () => {
    const { saver, saved } = setup();
    saver.schedule("a");
    saver.flush();
    vi.advanceTimersByTime(1000);
    expect(saved).toEqual(["a"]);
  });

  it("is a no-op to flush with nothing pending", () => {
    const { saver, saved, results } = setup();
    expect(saver.flush()).toBe(true);
    expect(saved).toEqual([]);
    expect(results).toEqual([]);
  });

  it("keeps a value whose save failed, so the next flush retries it", () => {
    let full = true;
    const saved: string[] = [];
    const saver = createAutosaver<string>(
      (value) => {
        if (full) throw new Error("Browser storage is full.");
        saved.push(value);
      },
      () => {},
      400,
    );
    saver.schedule("unsaved edit");
    expect(saver.flush()).toBe(false);

    // The user deletes another label to make room, then switches away.
    full = false;
    expect(saver.flush()).toBe(true);
    expect(saved).toEqual(["unsaved edit"]);
  });

  it("reports a failed save instead of throwing, and clears the error on the next success", () => {
    let full = true;
    const results: AutosaveResult[] = [];
    const saver = createAutosaver<string>(
      () => {
        if (full) throw new Error("Browser storage is full.");
      },
      (result) => results.push(result),
      400,
    );
    saver.schedule("a");
    // Flush says so, so a caller about to replace the document can stay put.
    expect(saver.flush()).toBe(false);
    saver.schedule("a");
    vi.advanceTimersByTime(400);
    full = false;
    saver.schedule("b");
    expect(saver.flush()).toBe(true);

    expect(results).toEqual([
      { error: "Browser storage is full." },
      { error: "Browser storage is full." },
      { error: null },
    ]);
  });
});
