/**
 * ZPL through a Windows "Generic / Text Only" queue: the setup card and the
 * Printer tab section that turns it on. See transports/textqueue for how it
 * works and docs/windows.md for the risks. Not tested on a printer yet, and
 * it says so wherever it is offered.
 */

import { useState } from "react";

import { rich, useT } from "../i18n/react.ts";
import {
  isTextQueueEnabled,
  setTextQueueEnabled,
  TEXT_QUEUE_PRINTER,
} from "../transports/textqueue/index.ts";
import { DeviceSettings } from "./PrinterPanel.tsx";
import type { ToastOptions } from "./Toast.tsx";

/** The example queue name used throughout. */
export const TEXT_QUEUE_NAME = "Zebra RAW";

/** The one-time Windows setup, in the order Windows asks. */
export function TextQueueSteps() {
  const t = useT();
  const tags = {
    b: (text: string) => <b>{text}</b>,
    i: (text: string) => <i>{text}</i>,
    code: (text: string) => <code>{text}</code>,
  };
  return (
    <ol className="text-queue-steps">
      <li>{rich(t("print.textQueue.step1"), tags)}</li>
      <li>{rich(t("print.textQueue.step2"), tags)}</li>
      <li>{rich(t("print.textQueue.step3"), tags)}</li>
      <li>{rich(t("print.textQueue.step4", { name: TEXT_QUEUE_NAME }), tags)}</li>
    </ol>
  );
}

interface PanelProps {
  receiptStock: boolean;
  printableWidthMm: number;
  notify: (options: ToastOptions) => void;
  /** Prints the calibration label through the text queue. */
  onTestPrint: () => Promise<string | null>;
  /** Told when the route turns on or off, so Print follows it. */
  onChange: (on: boolean) => void;
}

/** The Printer tab's text queue section: what it is, the setup, the switch, ZPL settings. */
export function TextQueuePanel({
  receiptStock,
  printableWidthMm,
  notify,
  onTestPrint,
  onChange,
}: PanelProps) {
  const t = useT();
  const [on, setOn] = useState(isTextQueueEnabled);
  const [error, setError] = useState<string | null>(null);

  return (
    <section
      className="printer-panel text-queue"
      id="text-queue"
      aria-labelledby="text-queue-title"
    >
      <h2 id="text-queue-title">
        {t("print.textQueue.heading")}{" "}
        <span className="badge caution">{t("print.textQueue.untestedBadge")}</span>
      </h2>
      <p className="hint">{t("print.textQueue.intro")}</p>
      <details className="text-queue-setup" open={!on}>
        <summary>{t("print.textQueue.setUp")}</summary>
        <TextQueueSteps />
      </details>
      <label className="check">
        <input
          type="checkbox"
          checked={on}
          onChange={(event) => {
            const next = event.target.checked;
            setTextQueueEnabled(next);
            setOn(next);
            onChange(next);
          }}
        />
        {t("print.textQueue.enable")}
      </label>
      {on && (
        <>
          <p className="hint">
            {rich(t("print.textQueue.onHint", { name: TEXT_QUEUE_NAME }), {
              b: (text: string) => <b>{text}</b>,
            })}
          </p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <DeviceSettings
            device={TEXT_QUEUE_PRINTER}
            only="zpl"
            receiptStock={receiptStock}
            printableWidthMm={printableWidthMm}
            notify={notify}
            onTestPrint={async () => setError(await onTestPrint())}
          />
        </>
      )}
    </section>
  );
}
