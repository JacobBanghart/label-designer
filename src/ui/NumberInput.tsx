/**
 * A number field that lets you finish typing.
 *
 * The inspector shows stored values converted for display -- device pixels as
 * inches or millimetres, pixel font sizes as points -- and converting back
 * rounds to whole device pixels. Fed straight back into a controlled input,
 * that rewrote the field under the caret on every keystroke: typing "14" into
 * the point size committed "1" first, which clamped to the minimum and redrew
 * as "1.4", so the "4" landed after it; typing 1.25 in inches came out 1.202.
 *
 * While the field has focus it shows what was typed, committing each value
 * that parses. On blur it goes back to showing the stored value.
 *
 * It is a text field, not type="number": a number input takes only the
 * browser's own decimal separator, so someone used to "1,5" typed into a
 * field that silently rejected it. This one accepts a comma or a dot, shows
 * values with the current language's separator, and does the arrow-key
 * stepping a number input did (Shift for ten steps).
 */

import { useState, type InputHTMLAttributes, type KeyboardEvent } from "react";

import { decimalSeparator } from "../i18n/index.ts";
import { useLocale } from "../i18n/react.ts";

interface Props extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange" | "min" | "max" | "step"
> {
  /** Null shows an empty field (with the placeholder), e.g. a mixed selection. */
  value: number | null;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Arrow-key step; 1 if left out. */
  step?: number;
}

/**
 * The typed text as a number, or null while it is not one yet ("", "-").
 * A comma works as the decimal separator as well as a dot; when both appear
 * ("1.234,5", "1,234.5") the last one is the decimal separator and the other
 * groups thousands.
 */
export function parseNumberDraft(text: string): number | null {
  let s = text.replace(/\s/g, "").replace(/^−/, "-");
  if (s === "") return null;
  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma !== -1 && dot !== -1) {
    const [group, decimal] = comma > dot ? [".", ","] : [",", "."];
    s = s.split(group).join("").replace(decimal, ".");
  } else {
    s = s.replace(",", ".");
  }
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const value = Number(s);
  return Number.isFinite(value) ? value : null;
}

/** A value as the field shows it: no grouping, the language's decimal separator. */
export function showNumber(value: number, locale: string): string {
  const text = String(value);
  const separator = decimalSeparator(locale);
  return separator === "." ? text : text.replace(".", separator);
}

/** Decimal places in `n` as written, so stepping 0.05 does not show 0.15000000000000002. */
function decimals(n: number): number {
  const text = String(n);
  const at = text.indexOf(".");
  return at === -1 ? 0 : text.length - at - 1;
}

/** `value` moved by `steps` steps of `step`, clamped and rounded to the step's precision. */
export function stepValue(
  value: number,
  steps: number,
  step: number,
  min?: number,
  max?: number,
): number {
  const places = Math.max(decimals(step), decimals(value));
  const next = Number((value + steps * step).toFixed(Math.min(places, 10)));
  return Math.min(max ?? Infinity, Math.max(min ?? -Infinity, next));
}

export function NumberInput({
  value,
  onValueChange,
  onBlur,
  onKeyDown,
  min,
  max,
  step = 1,
  className,
  ...rest
}: Props) {
  const locale = useLocale();
  const [draft, setDraft] = useState<string | null>(null);

  const onArrow = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const from = parseNumberDraft(draft ?? "") ?? value ?? min ?? 0;
    const direction = event.key === "ArrowUp" ? 1 : -1;
    const next = stepValue(from, direction * (event.shiftKey ? 10 : 1), step, min, max);
    setDraft(showNumber(next, locale));
    onValueChange(next);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      role="spinbutton"
      aria-valuenow={value ?? undefined}
      aria-valuemin={min}
      aria-valuemax={max}
      className={className ? `number-input ${className}` : "number-input"}
      value={draft ?? (value === null ? "" : showNumber(value, locale))}
      onChange={(event) => {
        setDraft(event.target.value);
        const parsed = parseNumberDraft(event.target.value);
        if (parsed !== null) onValueChange(parsed);
      }}
      onKeyDown={onArrow}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}
