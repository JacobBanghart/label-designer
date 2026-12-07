import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { ACTION_TOAST_MS, PLAIN_TOAST_MS, createPausableTimer, toastDuration } from "./Toast.tsx";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("createPausableTimer", () => {
  it("expires once after its duration", () => {
    const expire = vi.fn();
    createPausableTimer(1000, expire);
    vi.advanceTimersByTime(999);
    expect(expire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(expire).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    expect(expire).toHaveBeenCalledTimes(1);
  });

  // Hovering or focusing the notice must not let it vanish from under you.
  it("does not count time while paused, and resumes with what was left", () => {
    const expire = vi.fn();
    const timer = createPausableTimer(1000, expire);
    vi.advanceTimersByTime(600);
    timer.pause();
    vi.advanceTimersByTime(10_000);
    expect(expire).not.toHaveBeenCalled();

    timer.resume();
    vi.advanceTimersByTime(399);
    expect(expire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(expire).toHaveBeenCalledTimes(1);
  });

  it("tolerates repeated pause and resume", () => {
    const expire = vi.fn();
    const timer = createPausableTimer(1000, expire);
    timer.pause();
    timer.pause();
    timer.resume();
    timer.resume();
    vi.advanceTimersByTime(1000);
    expect(expire).toHaveBeenCalledTimes(1);
  });

  it("never fires once cancelled, even if resumed", () => {
    const expire = vi.fn();
    const timer = createPausableTimer(1000, expire);
    timer.cancel();
    timer.resume();
    vi.advanceTimersByTime(5000);
    expect(expire).not.toHaveBeenCalled();
  });
});

describe("toastDuration", () => {
  it("gives a notice with an action longer to be acted on", () => {
    expect(toastDuration({ message: "Saved" })).toBe(PLAIN_TOAST_MS);
    expect(toastDuration({ message: "Deleted", action: { label: "Undo", run: () => {} } })).toBe(
      ACTION_TOAST_MS,
    );
    expect(toastDuration({ message: "x", durationMs: 50 })).toBe(50);
  });
});
