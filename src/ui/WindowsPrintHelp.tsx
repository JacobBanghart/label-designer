/**
 * What to do on Windows, where the browser cannot print to a USB printer
 * directly. Shown in the USB setup dialog on Windows, and in place of a raw
 * "Access denied" when a connect or a print runs into Windows' driver.
 *
 * The options, best first: the print dialog with the printer's own driver
 * (works today for every printer), a serial port (for printers that have
 * one), and for ZPL printers a Generic / Text Only queue. Never a driver swap
 * (Zadig / WinUSB): it makes direct USB work by stopping the printer working
 * everywhere else. docs/windows.md is the long version.
 */

import { rich, useT } from "../i18n/react.ts";

interface Props {
  /** The paper size to set in the driver, as the checklist words it. */
  paperSize: string;
  /** Windows refused a printer just now, rather than this being advice up front. */
  blocked?: boolean;
  /** Print this label through the system dialog. */
  onPrintDialog?: () => void;
  /** Pick a serial port; absent where the browser has no Web Serial. */
  onConnectSerial?: () => void;
  /** Open the text queue setup, for ZPL printers. */
  onTextQueue?: () => void;
}

export function WindowsPrintHelp({
  paperSize,
  blocked,
  onPrintDialog,
  onConnectSerial,
  onTextQueue,
}: Props) {
  const t = useT();
  const b = { b: (text: string) => <b>{text}</b> };
  return (
    <div className="windows-help">
      {blocked ? (
        <p>{rich(t("print.windows.blocked"), { b: (text) => <strong>{text}</strong> })}</p>
      ) : (
        <p>{t("print.windows.intro")}</p>
      )}
      <ol className="windows-help-options">
        <li>
          <h3>{t("print.windows.driverHeading")}</h3>
          <p>{rich(t("print.windows.driver", { paper: paperSize }), b)}</p>
          {onPrintDialog && (
            <button type="button" className="primary" onClick={onPrintDialog}>
              {t("print.windows.printDialog")}
            </button>
          )}
        </li>
        {onConnectSerial && (
          <li>
            <h3>{t("print.serial.heading")}</h3>
            <p>{t("print.windows.serial")}</p>
            <button type="button" onClick={onConnectSerial}>
              {t("print.setup.serialConnect")}
            </button>
          </li>
        )}
        {onTextQueue && (
          <li>
            <h3>
              {t("print.windows.zplHeading")}{" "}
              <span className="badge caution">{t("print.textQueue.untestedBadge")}</span>
            </h3>
            <p>{t("print.windows.zpl")}</p>
            <button type="button" onClick={onTextQueue}>
              {t("print.windows.textQueue")}
            </button>
          </li>
        )}
      </ol>
      <p className="hint">{t("print.windows.noZadig")}</p>
    </div>
  );
}
