/**
 * "Where does this content come from?" -- the one control shared by text and
 * barcode inspectors.
 *
 * The stated worry about merge features is people not understanding their
 * variables or how they interact. The answer here is that a variable is never
 * typed as syntax into a text box: it is picked from a list, and the moment it
 * is picked the field shows the value from the record currently being
 * previewed. There is no placeholder language to learn and nothing that renders
 * as literal `{{name}}` on a printed label because of a typo.
 */

import { useId, type ReactNode } from "react";

import { lookup, type MergeRecord } from "../core/merge.ts";
import { useT } from "../i18n/react.ts";

/** The record the canvas is previewing, and where it sits in the data. */
export interface PreviewRecord {
  record: MergeRecord;
  index: number;
  count: number;
}

/**
 * What a bound field prints for the previewed record.
 *
 * The element's own value is only the fallback for a record that lacks the
 * column. Showing it in the inspector while the canvas shows the record's value
 * ("Fallback" beside a label reading "Widget") made the two disagree about
 * what will print.
 */
export function boundValue(
  binding: string,
  fallback: string,
  preview: PreviewRecord | undefined,
): { text: string; fromData: boolean } {
  const found = preview ? lookup(preview.record, binding) : undefined;
  return found === undefined
    ? { text: fallback, fromData: false }
    : { text: found, fromData: true };
}

interface Props {
  /** Variable names available to bind to. */
  variables: readonly string[];
  /** Currently bound variable, if any. */
  binding: string | undefined;
  onChange: (binding: string | undefined) => void;
  valueLabel: string;
  value: string;
  onValueChange: (value: string) => void;
  /** Render the literal input as a textarea, for multi-line text. */
  multiline?: boolean;
  /** The record being previewed, whose value a bound field shows. */
  preview?: PreviewRecord;
  /**
   * Shown instead of the plain value box while not bound to a column: a form
   * that writes the value, such as a QR code's Wi-Fi fields.
   */
  literalEditor?: ReactNode;
}

const LITERAL = "";

export function BindingField({
  variables,
  binding,
  onChange,
  valueLabel,
  value,
  onValueChange,
  multiline = false,
  preview,
  literalEditor,
}: Props) {
  const hintId = useId();
  const t = useT();
  const bound = binding !== undefined && binding !== "";
  // A binding can outlive the dataset it came from -- the design is saved, the
  // CSV is not. Say so rather than silently showing it as fine.
  const orphaned = bound && !variables.includes(binding);
  const shown = bound ? boundValue(binding, value, preview) : { text: value, fromData: false };

  return (
    <>
      {variables.length > 0 && (
        <label className="field">
          <span>{t("inspector.binding.source")}</span>
          <select
            value={bound ? binding : LITERAL}
            onChange={(event) =>
              onChange(event.target.value === LITERAL ? undefined : event.target.value)
            }
          >
            <option value={LITERAL}>{t("inspector.binding.fixed")}</option>
            {variables.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            {orphaned && (
              <option value={binding}>
                {t("inspector.binding.notInData", { column: binding })}
              </option>
            )}
          </select>
        </label>
      )}

      {!bound && literalEditor ? (
        literalEditor
      ) : (
        <label className="field">
          <span>
            {bound
              ? t("inspector.binding.boundLabel", { label: valueLabel, column: binding })
              : valueLabel}
          </span>
          {multiline ? (
            <textarea
              rows={3}
              value={shown.text}
              readOnly={bound}
              aria-describedby={bound ? hintId : undefined}
              onChange={(event) => onValueChange(event.target.value)}
            />
          ) : (
            <input
              type="text"
              value={shown.text}
              readOnly={bound}
              aria-describedby={bound ? hintId : undefined}
              onChange={(event) => onValueChange(event.target.value)}
            />
          )}
          {bound && (
            <small id={hintId}>
              {orphaned
                ? t("inspector.binding.noColumn", { column: binding })
                : shown.fromData && preview
                  ? t("inspector.binding.fromData", {
                      index: preview.index + 1,
                      count: preview.count,
                    })
                  : t("inspector.binding.noValue", { column: binding })}
            </small>
          )}
        </label>
      )}
    </>
  );
}
