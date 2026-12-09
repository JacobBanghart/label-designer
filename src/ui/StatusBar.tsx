/**
 * One status message, styled by severity, with a dismiss button.
 *
 * Both live regions are always in the DOM, empty when idle. A screen reader
 * only announces changes to a region it already knows about; mounting the
 * region together with its text is announced inconsistently or not at all.
 */

import type { MessageId } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";
import { liveness, type StatusMessage, type StatusSeverity } from "./status.ts";

interface Props {
  message: StatusMessage | null;
  onDismiss: () => void;
}

const LABELS: Record<StatusSeverity, MessageId> = {
  info: "app.status.info",
  success: "app.status.success",
  warning: "app.status.warning",
  error: "app.status.error",
};

export function StatusBar({ message, onDismiss }: Props) {
  const level = message ? liveness(message.severity) : null;

  return (
    <>
      <div className="status-region" role="status" aria-live="polite">
        {message && level === "polite" && <Pill message={message} onDismiss={onDismiss} />}
      </div>
      <div className="status-region" role="alert" aria-live="assertive">
        {message && level === "assertive" && <Pill message={message} onDismiss={onDismiss} />}
      </div>
    </>
  );
}

function Pill({ message, onDismiss }: { message: StatusMessage; onDismiss: () => void }) {
  const t = useT();
  return (
    <div className={`status-pill status-${message.severity}`}>
      <span className="status-icon" aria-hidden="true">
        {ICONS[message.severity]}
      </span>
      <span className="visually-hidden">{t(LABELS[message.severity])}: </span>
      <span className="status-text">{message.text}</span>
      <button
        type="button"
        className="status-dismiss"
        onClick={onDismiss}
        aria-label={t("app.status.dismiss")}
        title={t("app.status.dismissTitle")}
      >
        &times;
      </button>
    </div>
  );
}

const ICONS: Record<StatusSeverity, string> = {
  info: "i",
  success: "✓",
  warning: "!",
  error: "!",
};
