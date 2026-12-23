/**
 * A single transient notice, optionally with one action -- usually "Undo".
 *
 * The app's answer to destructive actions is undo rather than "are you sure?":
 * a confirm interrupts every deliberate delete to guard against the rare
 * accidental one, and people learn to click through it. An undo notice costs
 * nothing when the action was meant and recovers it when it was not.
 *
 * One notice at a time. A second one replaces the first, which is the usual
 * snackbar contract and keeps the screen calm; the first action's undo window
 * simply ends early. News nobody asked for (`background`) waits its turn.
 *
 * Usage:
 *
 *   const toast = useToast();
 *   toast.show({ message: "Deleted label.", action: { label: "Undo", run } });
 *   ...
 *   <Toast {...toast} />
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { useT } from "../i18n/react.ts";

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastOptions {
  message: string;
  action?: ToastAction;
  /** A second, lesser action, drawn as a link: "Recently deleted". */
  secondary?: ToastAction;
  /** How long it stays up. Defaults to longer when there is something to do. */
  durationMs?: number;
  /** Not about anything the person just did: waits for a notice that is up, rather than replacing it. */
  background?: boolean;
}

export interface ToastState extends ToastOptions {
  /** Distinguishes two notices with the same text, so each restarts the timer. */
  key: number;
}

/** Long enough to read a sentence and reach the button; short enough to go away. */
export const ACTION_TOAST_MS = 8000;
export const PLAIN_TOAST_MS = 4000;

export function toastDuration(options: ToastOptions): number {
  return options.durationMs ?? (options.action ? ACTION_TOAST_MS : PLAIN_TOAST_MS);
}

export interface PausableTimer {
  pause(): void;
  resume(): void;
  cancel(): void;
}

/**
 * A countdown that can be paused, free of React so it can be tested.
 *
 * Paused while the pointer is over the notice or focus is inside it: a notice
 * must never vanish from under someone who is about to press its button.
 */
export function createPausableTimer(durationMs: number, onExpire: () => void): PausableTimer {
  let remaining = durationMs;
  let startedAt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let done = false;

  const start = () => {
    if (done || timer !== null) return;
    startedAt = Date.now();
    timer = setTimeout(() => {
      timer = null;
      done = true;
      onExpire();
    }, remaining);
  };

  start();
  return {
    pause() {
      if (timer === null) return;
      clearTimeout(timer);
      timer = null;
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
    },
    resume: start,
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      done = true;
    },
  };
}

export interface ToastController {
  toast: ToastState | null;
  show: (options: ToastOptions) => void;
  dismiss: () => void;
}

export function useToast(): ToastController {
  const [toast, setToast] = useState<ToastState | null>(null);
  const counter = useRef(0);
  const isUp = useRef(false);
  const waiting = useRef<ToastOptions | null>(null);

  const show = useCallback((options: ToastOptions) => {
    if (options.background && isUp.current) {
      waiting.current = options;
      return;
    }
    counter.current += 1;
    isUp.current = true;
    setToast({ ...options, key: counter.current });
  }, []);
  const dismiss = useCallback(() => {
    isUp.current = false;
    setToast(null);
    const next = waiting.current;
    waiting.current = null;
    if (next) show(next);
  }, [show]);

  return { toast, show, dismiss };
}

export function Toast({ toast, dismiss }: Pick<ToastController, "toast" | "dismiss">) {
  const t = useT();
  const actionRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<PausableTimer | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = createPausableTimer(toastDuration(toast), dismiss);
    timerRef.current = timer;

    /*
     * When the control that caused this is gone -- the x of a deleted label --
     * focus has fallen back to the page, and a keyboard user would have to tab
     * from the top to reach Undo. Picking focus up here is only taking what
     * nobody holds; it never pulls focus away from somewhere it still is.
     */
    const active = document.activeElement;
    if (toast.action && (active === null || active === document.body)) {
      actionRef.current?.focus();
    }

    return () => timer.cancel();
  }, [toast, dismiss]);

  const pause = () => timerRef.current?.pause();
  const resume = () => timerRef.current?.resume();

  return (
    // Always mounted: a live region only announces changes to content it
    // already contained, so creating it with the message would say nothing.
    <div className="toast-region" role="status" aria-live="polite">
      {toast && (
        <div
          key={toast.key}
          className="toast"
          onMouseEnter={pause}
          onMouseLeave={resume}
          onFocus={pause}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) resume();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              dismiss();
            }
          }}
        >
          <span className="status-icon" aria-hidden="true">
            i
          </span>
          <span className="toast-message">{toast.message}</span>
          {toast.action && (
            <button
              ref={actionRef}
              type="button"
              className="toast-action"
              onClick={() => {
                const run = toast.action?.run;
                dismiss();
                run?.();
              }}
            >
              {toast.action.label}
            </button>
          )}
          {toast.secondary && (
            <button
              type="button"
              className="toast-secondary"
              onClick={() => {
                const run = toast.secondary?.run;
                dismiss();
                run?.();
              }}
            >
              {toast.secondary.label}
            </button>
          )}
          <button
            type="button"
            className="toast-close"
            aria-label={t("canvas.toast.dismiss")}
            onClick={dismiss}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
