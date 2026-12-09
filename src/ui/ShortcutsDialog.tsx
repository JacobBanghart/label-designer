/**
 * The keyboard shortcuts list, opened with "?" or the toolbar's "?" button.
 *
 * Rendered from the same list the README's table is checked against, so the
 * two cannot drift apart.
 */

import { useEffect } from "react";

import { AboutLinks } from "./AboutLinks.tsx";
import { Modal } from "./Modal.tsx";
import { keyParts, SHORTCUTS, type ShortcutSection } from "./shortcuts.ts";
import { TOUCH_GESTURES } from "./touchHelp.ts";
import { useCoarsePointer } from "./useCoarsePointer.ts";

const SECTIONS: readonly ShortcutSection[] = [
  "Edit",
  "Select",
  "Move & arrange",
  "Tools",
  "View & help",
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  // On a touch screen the gestures come first; the keys still apply to a
  // tablet with a keyboard.
  const coarse = useCoarsePointer();
  return (
    <Modal
      title={coarse ? "Gestures and shortcuts" : "Keyboard shortcuts"}
      onClose={onClose}
      className="preview-modal-inner shortcuts-dialog"
    >
      <div className="shortcuts-grid">
        {coarse && (
          <table className="shortcuts-table">
            <caption>Touch</caption>
            <tbody>
              {TOUCH_GESTURES.map(({ gesture, action }) => (
                <tr key={gesture}>
                  <th scope="row">{gesture}</th>
                  <td>{action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {SECTIONS.map((section) => (
          <table key={section} className="shortcuts-table">
            <caption>{section}</caption>
            <tbody>
              {SHORTCUTS.filter((s) => s.section === section).map((shortcut) => (
                <tr key={shortcut.keys}>
                  <th scope="row">
                    {keyParts(shortcut.keys).map((part, index) =>
                      part.key ? <kbd key={index}>{part.text}</kbd> : part.text,
                    )}
                  </th>
                  <td>{shortcut.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
      <AboutLinks />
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
