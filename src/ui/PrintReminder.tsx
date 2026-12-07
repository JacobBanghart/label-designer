/**
 * Whether to show the print checklist before a print goes to the system
 * dialog.
 *
 * The status message used to repeat "Set scale to 100%" after printing -- by
 * which time the dialog had been and gone. The checklist is shown before the
 * dialog opens instead, once a session, until "Don't show this again" is
 * ticked; the Printer tab can turn it back on. It is shown in the print
 * confirmation (see PrintFlow.tsx), so a print never stacks two dialogs.
 */

import { useCallback, useRef } from "react";

import { usePersistentFlag } from "./usePersistentFlag.ts";

export const REMINDER_OFF_KEY = "label-designer:print-reminder-off";

export interface PrintReminder {
  /** Whether the next dialog print should show the checklist. */
  due: () => boolean;
  /** The checklist has been shown this session. */
  markShown: () => void;
  /** Whether the automatic reminder is on, for the Printer tab's switch. */
  enabled: boolean;
  setEnabled: (on: boolean) => void;
}

export function usePrintReminder(): PrintReminder {
  const [off, setOff] = usePersistentFlag(REMINDER_OFF_KEY, false);
  const offRef = useRef(off);
  offRef.current = off;
  const shown = useRef(false);

  const due = useCallback(() => !offRef.current && !shown.current, []);
  const markShown = useCallback(() => {
    shown.current = true;
  }, []);

  return {
    due,
    markShown,
    enabled: !off,
    setEnabled: (on: boolean) => {
      setOff(!on);
      if (on) shown.current = false;
    },
  };
}
