/**
 * The keyboard shortcuts list, opened with "?" or the toolbar's "?" button.
 *
 * Rendered from the same list the README's table is checked against, so the
 * two cannot drift apart.
 */

import { useEffect } from "react";

import { Modal } from "./Modal.tsx";
import { keyParts, SHORTCUTS, type ShortcutSection } from "./shortcuts.ts";

const SECTIONS: readonly ShortcutSection[] = [
  "Edit",
  "Select",
  "Move & arrange",
  "Tools",
  "View & help",
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="Keyboard shortcuts"
      onClose={onClose}
      className="preview-modal-inner shortcuts-dialog"
    >
      <div className="shortcuts-grid">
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
