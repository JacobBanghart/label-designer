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
 */

import { useState, type InputHTMLAttributes } from "react";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> {
  /** Null shows an empty field (with the placeholder), e.g. a mixed selection. */
  value: number | null;
  onValueChange: (value: number) => void;
}

/** The typed text as a number, or null while it is not one yet ("", "-"). */
export function parseNumberDraft(text: string): number | null {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export function NumberInput({ value, onValueChange, onBlur, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      {...rest}
      type="number"
      value={draft ?? (value === null ? "" : String(value))}
      onChange={(event) => {
        setDraft(event.target.value);
        const parsed = parseNumberDraft(event.target.value);
        if (parsed !== null) onValueChange(parsed);
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}
