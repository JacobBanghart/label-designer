/**
 * The anonymous printer stats' notice and switch (src/site/telemetry.ts).
 * Only drawn on a build that sends stats (TELEMETRY_BUILD): on any other copy
 * there is nothing to announce or turn off.
 *
 * The notice is shown once, in the canvas's corner with the other notices,
 * until it is closed or one of its actions is used. The switch lives in the
 * Printer tab, beside the other printing preferences.
 */

import { useCallback, useState } from "react";

import { rich, useT } from "../i18n/react.ts";
import { TELEMETRY_DOC_URL } from "../site/links.ts";
import {
  privacySignal,
  readTelemetryChoice,
  storeTelemetryChoice,
  TELEMETRY_NOTICE_KEY,
} from "../site/telemetry.ts";
import { usePersistentFlag } from "./usePersistentFlag.ts";

export interface TelemetryChoice {
  /** The person's choice: on unless turned off. */
  on: boolean;
  setOn: (on: boolean) => void;
  /** The browser sends Global Privacy Control: off whatever the choice. */
  blocked: boolean;
}

const NEVER: TelemetryChoice = { on: false, setOn: () => {}, blocked: true };

/**
 * The choice, shared by the notice and the switch so they never disagree. In
 * a build without stats it is a constant "off" that reads nothing; the
 * condition is the same on every render, so the hooks below always run, or
 * never, as React requires.
 */
export function useTelemetryChoice(): TelemetryChoice {
  if (!__TELEMETRY__) return NEVER;
  return useStoredChoice();
}

function useStoredChoice(): TelemetryChoice {
  const [on, setOnState] = useState(readTelemetryChoice);
  const setOn = useCallback((next: boolean) => {
    setOnState(next);
    storeTelemetryChoice(next);
  }, []);
  const blocked = privacySignal(
    typeof navigator === "undefined"
      ? undefined
      : (navigator as { globalPrivacyControl?: unknown }),
  );
  return { on, setOn, blocked };
}

export function PrinterStatsNotice({
  choice,
  onTurnedOff,
}: {
  choice: TelemetryChoice;
  /** Says where the switch is, once the notice is gone. */
  onTurnedOff: () => void;
}) {
  const t = useT();
  const [seen, setSeen] = usePersistentFlag(TELEMETRY_NOTICE_KEY, false);
  // Nothing is sent, so there is nothing to announce.
  if (seen || choice.blocked || !choice.on) return null;
  return (
    <aside className="toast intro-card stats-notice" aria-label={t("app.stats.noticeLabel")}>
      <span className="toast-message">
        {t("app.stats.notice")}{" "}
        <a href={TELEMETRY_DOC_URL} target="_blank" rel="noopener" onClick={() => setSeen(true)}>
          {t("app.stats.whatsSent")}
        </a>
      </span>
      <button
        type="button"
        className="toast-action"
        onClick={() => {
          choice.setOn(false);
          setSeen(true);
          onTurnedOff();
        }}
      >
        {t("app.stats.turnOff")}
      </button>
      <button
        type="button"
        className="toast-close"
        aria-label={t("app.stats.close")}
        title={t("app.close")}
        onClick={() => setSeen(true)}
      >
        ×
      </button>
    </aside>
  );
}

export function PrinterStatsSetting({ choice }: { choice: TelemetryChoice }) {
  const t = useT();
  return (
    <section className="printer-panel" aria-labelledby="printer-stats-title" id="printer-stats">
      <h2 id="printer-stats-title">{t("app.stats.heading")}</h2>
      <label className="check">
        <input
          type="checkbox"
          checked={choice.on && !choice.blocked}
          disabled={choice.blocked}
          onChange={(event) => choice.setOn(event.target.checked)}
        />
        {t("app.stats.toggle")}
      </label>
      <p className="hint">
        {choice.blocked
          ? t("app.stats.gpc")
          : rich(t("app.stats.hint"), {
              link: (text) => (
                <a href={TELEMETRY_DOC_URL} target="_blank" rel="noopener">
                  {text}
                </a>
              ),
            })}
      </p>
    </section>
  );
}
