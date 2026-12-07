/**
 * The checklist, shown once before a print goes to the system dialog.
 *
 * The status message used to repeat "Set scale to 100%" after printing -- by
 * which time the dialog had been and gone. This asks before the dialog opens,
 * once a session, until "Don't show this again" is ticked; the Printer tab can
 * turn it back on. When the run is big enough to confirm anyway, this is that
 * confirm too, so a print never stacks two dialogs.
 */

import { useCallback, useRef, useState, type ReactNode } from "react";

import { Modal } from "./Modal.tsx";
import { PrintChecklist } from "./PrintChecklist.tsx";
import type { PrintChecklistInput } from "./printChecklist.ts";
import { usePersistentFlag } from "./usePersistentFlag.ts";

export const REMINDER_OFF_KEY = "label-designer:print-reminder-off";

interface Question {
  title: string;
  detail?: string;
  /** Extra content under the detail, such as merge-run warnings. */
  body?: ReactNode;
  confirmLabel: string;
  checklist: PrintChecklistInput;
}

interface Pending extends Question {
  resolve: (ok: boolean) => void;
}

export interface PrintReminder {
  /** Whether the next dialog print should show the reminder. */
  due: () => boolean;
  ask: (question: Question) => Promise<boolean>;
  /** Close an open reminder as if cancelled, e.g. to jump to a record. */
  cancel: () => void;
  /** Whether the automatic reminder is on, for the Printer tab's switch. */
  enabled: boolean;
  setEnabled: (on: boolean) => void;
  dialog: React.ReactNode;
}

export function usePrintReminder(): PrintReminder {
  const [off, setOff] = usePersistentFlag(REMINDER_OFF_KEY, false);
  const offRef = useRef(off);
  offRef.current = off;
  const shown = useRef(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [dontShow, setDontShow] = useState(false);

  const due = useCallback(() => !offRef.current && !shown.current, []);

  const ask = useCallback(
    (question: Question) =>
      new Promise<boolean>((resolve) => {
        shown.current = true;
        setDontShow(false);
        setPending((previous) => {
          previous?.resolve(false);
          return { ...question, resolve };
        });
      }),
    [],
  );

  const cancel = useCallback(() => {
    setPending((current) => {
      current?.resolve(false);
      return null;
    });
  }, []);

  const answer = (ok: boolean) => {
    if (dontShow) setOff(true);
    pending?.resolve(ok);
    setPending(null);
  };

  const dialog = pending && (
    <Modal
      className="confirm-dialog print-reminder"
      labelledBy="print-reminder-title"
      onClose={() => answer(false)}
    >
      <div className="confirm-dialog-inner">
        <h2 id="print-reminder-title">{pending.title}</h2>
        {pending.detail && <p>{pending.detail}</p>}
        {pending.body}
        <PrintChecklist {...pending.checklist} />
        <label className="check">
          <input
            type="checkbox"
            checked={dontShow}
            onChange={(event) => setDontShow(event.target.checked)}
          />
          Don&rsquo;t show this again
        </label>
        <div className="confirm-dialog-actions">
          <button type="button" onClick={() => answer(false)}>
            Cancel
          </button>
          <button type="button" className="primary" onClick={() => answer(true)}>
            {pending.confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );

  return {
    due,
    ask,
    cancel,
    enabled: !off,
    setEnabled: (on: boolean) => {
      setOff(!on);
      if (on) shown.current = false;
    },
    dialog,
  };
}
