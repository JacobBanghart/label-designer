/**
 * Blocking a print or export that would silently drop a barcode, and saying
 * which one.
 *
 * Shown in the stage's message overlay, beside the out-of-bounds warning it
 * resembles, with the same kind of handle: Select puts the bad barcode in the
 * inspector, which is where it gets fixed. The message clears itself once the
 * problem is gone, so fixing it is the whole of dismissing it.
 */

import { useCallback, useMemo, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import { barcodeProblems, type BarcodeProblem } from "../editor/preflight.ts";
import { useT } from "../i18n/react.ts";

export interface Preflight {
  /**
   * True when `doc` is safe to print or export. Otherwise shows why, headed
   * with `verb` ("Not printed"), and returns false.
   */
  check: (doc: LabelDocument, verb: string) => boolean;
  /** The current block, or null. Re-checked live against `doc`. */
  warning: { verb: string; problems: BarcodeProblem[] } | null;
  dismiss: () => void;
}

/**
 * `onBlocked` runs whenever a check fails -- the app clears its status line,
 * so an earlier "Sent to the printer" is not left standing beside "Not
 * printed".
 */
export function usePreflight(doc: LabelDocument, onBlocked?: () => void): Preflight {
  const [verb, setVerb] = useState<string | null>(null);

  const check = useCallback(
    (target: LabelDocument, nextVerb: string) => {
      const ok = barcodeProblems(target).length === 0;
      setVerb(ok ? null : nextVerb);
      if (!ok) onBlocked?.();
      return ok;
    },
    [onBlocked],
  );

  // Only worked out while something is blocked; encoding every barcode on
  // every edit would be wasted otherwise.
  const problems = useMemo(() => (verb ? barcodeProblems(doc) : []), [doc, verb]);
  const dismiss = useCallback(() => setVerb(null), []);

  return {
    check,
    warning: verb && problems.length > 0 ? { verb, problems } : null,
    dismiss,
  };
}

function shorten(value: string): string {
  return value.length > 24 ? `${value.slice(0, 23)}…` : value;
}

export function PreflightWarning({
  verb,
  problems,
  onSelect,
  onDismiss,
}: NonNullable<Preflight["warning"]> & {
  onSelect: (ids: string[]) => void;
  onDismiss: () => void;
}) {
  const t = useT();
  const first = problems[0]!;
  const many = problems.length > 1;
  const empty = first.value === "";
  const value = shorten(first.value);
  const message = first.message;

  return (
    <div className="warning" role="alert">
      <span>
        <strong>{verb}:</strong>{" "}
        {many
          ? empty
            ? t("print.preflight.manyEmpty", { count: problems.length, message })
            : t("print.preflight.many", { count: problems.length, value, message })
          : empty
            ? t("print.preflight.oneEmpty", { message })
            : t("print.preflight.one", { value, message })}
      </span>
      <button type="button" onClick={() => onSelect(problems.map((p) => p.elementId))}>
        {many ? t("print.preflight.selectThem") : t("print.preflight.selectIt")}
      </button>
      <button type="button" aria-label={t("print.preflight.dismiss")} onClick={onDismiss}>
        ×
      </button>
    </div>
  );
}
