/**
 * The keyboard shortcuts list, opened with "?" or the toolbar's "?" button.
 *
 * Rendered from the same list the table in docs/keyboard.md is checked against, so the
 * two cannot drift apart.
 */

import { useEffect } from "react";

import { type MessageId } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";
import { AboutLinks } from "./AboutLinks.tsx";
import { LanguagePicker } from "./LanguagePicker.tsx";
import { Modal } from "./Modal.tsx";
import { keyParts, SHORTCUTS, type ShortcutSection } from "./shortcuts.ts";
import { TOUCH_GESTURES } from "./touchHelp.ts";
import { useCoarsePointer } from "./useCoarsePointer.ts";

const SECTIONS: readonly [ShortcutSection, MessageId][] = [
  ["Edit", "canvas.help.section.edit"],
  ["Select", "canvas.help.section.select"],
  ["Move & arrange", "canvas.help.section.move"],
  ["Tools", "canvas.help.section.tools"],
  ["View & help", "canvas.help.section.view"],
];

export function ShortcutsDialog({
  onClose,
  onFeedback,
}: {
  onClose: () => void;
  onFeedback: () => void;
}) {
  // On a touch screen the gestures come first; the keys still apply to a
  // tablet with a keyboard.
  const coarse = useCoarsePointer();
  const t = useT();
  return (
    <Modal
      title={t(coarse ? "canvas.help.titleTouch" : "canvas.help.titleKeys")}
      onClose={onClose}
      className="preview-modal-inner shortcuts-dialog"
    >
      <div className="shortcuts-grid">
        {coarse && (
          <table className="shortcuts-table">
            <caption>{t("canvas.help.touch")}</caption>
            <tbody>
              {TOUCH_GESTURES.map(({ id }) => (
                <tr key={id}>
                  <th scope="row">{t(`canvas.gesture.${id}.gesture` as const)}</th>
                  <td>{t(`canvas.gesture.${id}.action` as const)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {SECTIONS.map(([section, name]) => (
          <table key={section} className="shortcuts-table">
            <caption>{t(name)}</caption>
            <tbody>
              {SHORTCUTS.filter((s) => s.section === section).map((shortcut) => (
                <tr key={shortcut.id}>
                  <th scope="row">
                    {keyParts(t(`canvas.shortcut.${shortcut.id}.keys` as const)).map(
                      (part, index) => (part.key ? <kbd key={index}>{part.text}</kbd> : part.text),
                    )}
                  </th>
                  <td>{t(`canvas.shortcut.${shortcut.id}.action` as const)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
      <LanguagePicker />
      <AboutLinks onFeedback={onFeedback} />
    </Modal>
  );
}

/**
 * Open the dialog on "?" -- Shift+/ on most layouts, so the key value is
 * matched rather than the physical key. Defers to form fields like every other
 * single-key shortcut here, so a "?" can still be typed into a label.
 */
export function useShortcutsKey(open: () => void) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "?" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (target?.isContentEditable) return;
      event.preventDefault();
      open();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);
}
