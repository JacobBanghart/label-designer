/**
 * Status messages: what the app just did, or why it did not.
 *
 * These used to be one bare string, shown in grey whatever it said, that stayed
 * until something overwrote it -- so "Not printing..." from one label was still
 * on screen over a brand-new blank one. A message now carries a severity, which
 * decides how it looks, how loudly a screen reader announces it, and whether it
 * goes away by itself.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export type StatusSeverity = "info" | "success" | "warning" | "error";

export interface StatusMessage {
  /** Distinct per message, so the same text shown twice restarts its timer. */
  id: number;
  severity: StatusSeverity;
  text: string;
  /** Milliseconds until it clears itself, or null to stay until dismissed. */
  autoClearMs: number | null;
}

/** How long a success or info message stays up when nothing replaces it. */
export const AUTO_CLEAR_MS = 5000;

export interface StatusOptions {
  /**
   * Keep an info or success message up until it is replaced. For progress
   * ("Rendering..."), which must not vanish before the work finishes.
   */
  sticky?: boolean;
}

let counter = 0;

/**
 * Build a message. Warnings and errors never clear by themselves: something
 * went wrong, and a message that disappears before it is read did not happen.
 */
export function createStatus(
  severity: StatusSeverity,
  text: string,
  options: StatusOptions = {},
): StatusMessage {
  counter += 1;
  const transient = (severity === "info" || severity === "success") && !options.sticky;
  return { id: counter, severity, text, autoClearMs: transient ? AUTO_CLEAR_MS : null };
}

/** Errors interrupt; everything else waits for a pause. */
export function liveness(severity: StatusSeverity): "assertive" | "polite" {
  return severity === "error" ? "assertive" : "polite";
}

export type ShowStatus = (severity: StatusSeverity, text: string, options?: StatusOptions) => void;

/**
 * The current status message, cleared automatically when `scope` changes.
 *
 * `scope` is the open label's id: a message is about the label it was raised on,
 * and must not carry over onto a different one.
 */
export function useStatus(scope: string): [StatusMessage | null, ShowStatus, () => void] {
  const [status, setStatus] = useState<StatusMessage | null>(null);

  const show = useCallback<ShowStatus>((severity, text, options) => {
    setStatus(createStatus(severity, text, options));
  }, []);
  const clear = useCallback(() => setStatus(null), []);

  const scopeRef = useRef(scope);
  useEffect(() => {
    if (scopeRef.current === scope) return;
    scopeRef.current = scope;
    setStatus(null);
  }, [scope]);

  useEffect(() => {
    if (!status || status.autoClearMs === null) return;
    const timer = setTimeout(
      () => setStatus((current) => (current?.id === status.id ? null : current)),
      status.autoClearMs,
    );
    return () => clearTimeout(timer);
  }, [status]);

  return [status, show, clear];
}
