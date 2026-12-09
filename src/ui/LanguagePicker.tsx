/**
 * The language picker, in the help dialog beside the about links. "Automatic"
 * follows the browser's languages (and is what a new visitor gets); any other
 * choice is saved in this browser. Switching re-renders the editor in place:
 * nothing about the open label changes.
 */

import { useId, useState } from "react";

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

export function LanguagePicker() {
  const t = useT();
  const locale = useLocale();
  const id = useId();
  const [choice, setChoice] = useState<Locale | null>(readLocaleChoice);
  const browser = detectLocale(navigator.languages);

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
      <select id={id} value={choice ?? "auto"} onChange={(event) => choose(event.target.value)}>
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
