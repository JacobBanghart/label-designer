/**
 * Feedback: the button under the canvas and in the help dialog, and a card
 * that asks once, after the first print or export that worked. The survey
 * itself is in src/site/feedback.ts; a copy built without one opens the
 * project's GitHub issues and never asks.
 */

import { useCallback, useState } from "react";

import { t } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";
import { HAS_SURVEY, openFeedback } from "../site/feedback.ts";
import { ISSUES_URL } from "../site/links.ts";
import type { ToastOptions } from "./Toast.tsx";
import { usePersistentFlag } from "./usePersistentFlag.ts";

export const FEEDBACK_ASKED_KEY = "label-designer:feedback-asked";

const openIssues = () => void window.open(ISSUES_URL, "_blank", "noopener");

export interface Feedback {
  open: () => void;
  /** Ask how it went, unless this browser has been asked before. */
  askOnce: () => void;
  asking: boolean;
  /** Put the question away for good. */
  dismiss: () => void;
}

export function useFeedback(notify: (toast: ToastOptions) => void): Feedback {
  const [asked, setAsked] = usePersistentFlag(FEEDBACK_ASKED_KEY, false);
  const [worked, setWorked] = useState(false);

  const dismiss = useCallback(() => setAsked(true), [setAsked]);
  const askOnce = useCallback(() => setWorked(true), []);
  const open = useCallback(() => {
    setAsked(true);
    if (!HAS_SURVEY) {
      openIssues();
      return;
    }
    void openFeedback().then((opened) => {
      if (opened) return;
      notify({
        message: t("app.feedback.failed"),
        action: { label: t("app.feedback.github"), run: openIssues },
      });
    });
  }, [setAsked, notify]);

  return { open, askOnce, asking: HAS_SURVEY && worked && !asked, dismiss };
}

export function FeedbackAsk({ feedback }: { feedback: Feedback }) {
  const t = useT();
  return (
    <aside className="toast intro-card" aria-label={t("app.feedback.askLabel")}>
      <span className="toast-message">{t("app.feedback.ask")}</span>
      <button type="button" className="toast-action" onClick={feedback.open}>
        {t("app.feedback.give")}
      </button>
      <button
        type="button"
        className="toast-close"
        aria-label={t("app.feedback.close")}
        title={t("app.close")}
        onClick={feedback.dismiss}
      >
        ×
      </button>
    </aside>
  );
}
