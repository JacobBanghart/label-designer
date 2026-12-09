/**
 * The language picker, in the help dialog beside the about links. "Automatic"
 * follows the browser's languages (and is what a new visitor gets); any other
 * choice is saved in this browser. Switching re-renders the editor in place:
 * nothing about the open label changes.
 *
 * Arrowing through the closed list does not switch at every step (which
 * re-translated the whole editor under a screen reader per key press, WCAG
 * 3.2.2): the language stepped onto applies on Enter or Space, or when focus
 * leaves the picker; Escape keeps the current one. A click on an option, or
 * a choice confirmed in the open list, applies at once. As the Size menu.
 */

import { useId, useRef, useState } from "react";

import {
  detectLocale,
  getLocale,
  isLocale,
  LOCALE_NAMES,
  LOCALES,
  setLocale,
  type Locale,
} from "../i18n/index.ts";
import { readLocaleChoice, saveLocaleChoice } from "../i18n/preference.ts";
import { useLocale, useT } from "../i18n/react.ts";
import { TRANSLATIONS_URL } from "../site/links.ts";
import { isSelectConfirmKey, isSelectNavigationKey } from "./selectKeys.ts";

export function LanguagePicker() {
  const t = useT();
  const locale = useLocale();
  const id = useId();
  const [choice, setChoice] = useState<Locale | null>(readLocaleChoice);
  const browser = detectLocale(navigator.languages);
  /** The option the keyboard stepped onto, not yet applied. */
  const [pending, setPending] = useState<string | null>(null);
  /** The key being handled steps the closed select (see selectKeys.ts). */
  const stepping = useRef(false);
  const current = choice ?? "auto";

  const choose = (value: string) => {
    const next = isLocale(value) ? value : null;
    setChoice(next);
    saveLocaleChoice(next);
    const target = next ?? browser;
    if (target !== getLocale()) {
      void setLocale(target).catch(() => {
        // The catalog did not load (offline on a build that lacks it): stay put.
      });
    }
  };

  return (
    <div className="language-picker">
      <label htmlFor={id}>{t("common.language")}</label>
      <select
        id={id}
        value={pending ?? current}
        onKeyDown={(event) => {
          if (pending !== null && isSelectConfirmKey(event.key)) {
            event.preventDefault();
            setPending(null);
            choose(pending);
            return;
          }
          if (pending !== null && event.key === "Escape") setPending(null);
          stepping.current = isSelectNavigationKey(event);
        }}
        onKeyUp={() => {
          stepping.current = false;
        }}
        onBlur={() => {
          if (pending === null) return;
          setPending(null);
          choose(pending);
        }}
        onChange={(event) => {
          const value = event.target.value;
          const stepped = stepping.current;
          stepping.current = false;
          if (stepped) {
            setPending(value === current ? null : value);
            return;
          }
          setPending(null);
          choose(value);
        }}
      >
        <option value="auto">{t("common.language.auto", { name: LOCALE_NAMES[browser] })}</option>
        {LOCALES.map((option) => (
          <option key={option} value={option} lang={option}>
            {LOCALE_NAMES[option]}
          </option>
        ))}
      </select>
      {locale !== "en" && (
        <p className="language-note">
          {t("common.language.note")}{" "}
          <a href={TRANSLATIONS_URL} target="_blank" rel="noopener">
            {t("common.language.fix")}
          </a>
        </p>
      )}
    </div>
  );
}
