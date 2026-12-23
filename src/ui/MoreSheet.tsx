/**
 * The phone's "More" sheet: the label's name and settings, export, import and
 * help, laid out with labels in a sheet from the bottom of the screen.
 *
 * On a desktop these live in the toolbar. A phone's toolbar has room for the
 * name, Undo, Redo, Print and More; everything else used to unfold under it as
 * an unlabelled wrap of controls that pushed the label down. Here each control
 * has a name and a full-width row, and the sheet is a modal dialog, so it has
 * its own tab order and Escape or a tap outside closes it.
 *
 * A tap on the label's title opens the same sheet with the name field focused:
 * the title is ellipsized to fit the toolbar, and renaming happens here in a
 * field as wide as the screen. Under it are the header Labels menu's entries
 * (hidden on phones), so the title is also where you switch labels.
 */

import { useEffect, useId, useRef } from "react";

import type { LabelDocument } from "../core/document.ts";
import { DISPLAY_UNITS, type DisplayUnit } from "../core/units.ts";
import type { EditorAction } from "../editor/store.ts";
import { useT } from "../i18n/react.ts";
import type { ExportAction } from "./ExportMenu.tsx";
import { Modal } from "./Modal.tsx";
import { OrientationToggle } from "./OrientationToggle.tsx";
import { SizePicker } from "./SizePicker.tsx";

interface Props {
  doc: LabelDocument;
  dispatch: (action: EditorAction) => void;
  unit: DisplayUnit;
  onUnitChange: (unit: DisplayUnit) => void;
  copies: number;
  onCopiesChange: (copies: number) => void;
  exportActions: readonly ExportAction[];
  /** Switch, new, duplicate, all labels: the header Labels menu's entries. */
  labelActions: readonly ExportAction[];
  /** Opens the file picker; called from the tap, so the browser allows it. */
  onImport: () => void;
  onHelp: () => void;
  onFeedback: () => void;
  /** Opened from the title: start in the name field. */
  focusName: boolean;
  onClose: () => void;
}

export function MoreSheet({
  doc,
  dispatch,
  unit,
  onUnitChange,
  copies,
  onCopiesChange,
  exportActions,
  labelActions,
  onImport,
  onHelp,
  onFeedback,
  focusName,
  onClose,
}: Props) {
  const t = useT();
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);

  // A passive effect, so it runs after the dialog's own focus-on-open.
  useEffect(() => {
    if (!focusName) return;
    nameRef.current?.focus();
    nameRef.current?.select();
  }, [focusName]);

  /** Close first, then act: the action may open a dialog or a file picker of its own. */
  const then = (action: () => void | Promise<void>) => () => {
    onClose();
    void action();
  };

  return (
    <Modal title={t("app.more.title")} onClose={onClose} className="more-sheet">
      <label className="field">
        <span>{t("app.more.name")}</span>
        <input
          ref={nameRef}
          type="text"
          value={doc.name}
          autoComplete="off"
          enterKeyHint="done"
          // One visit to the field is one undo step, as in the toolbar.
          onFocus={() => dispatch({ type: "beginGesture" })}
          onChange={(event) =>
            dispatch({ type: "rename", name: event.target.value, transient: true })
          }
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // Or the Enter goes on to click the title button that focus returns
            // to, which opens the sheet again.
            event.preventDefault();
            onClose();
          }}
        />
      </label>

      <h3 id={`${id}-labels`}>{t("app.more.labels")}</h3>
      <div className="more-sheet-actions" role="group" aria-labelledby={`${id}-labels`}>
        {labelActions.map((action) => (
          <button key={action.id} type="button" onClick={then(action.run)}>
            <span className="more-sheet-action">{action.label}</span>
            <span className="more-sheet-hint">{action.hint}</span>
          </button>
        ))}
      </div>

      <h3>{t("app.more.thisLabel")}</h3>
      <div className="more-sheet-grid">
        {/* The toolbar's own picker, Custom size dialog and all. */}
        <div className="field more-sheet-size">
          <SizePicker
            id={`${id}-size`}
            doc={doc}
            unit={unit}
            onPreset={(sizeId) => dispatch({ type: "setSize", sizeId })}
            onStock={(size) => dispatch({ type: "setStock", size })}
          />
        </div>
        <div className="field">
          <span>{t("app.more.orientation")}</span>
          <OrientationToggle
            doc={doc}
            onChange={(orientation) => dispatch({ type: "setOrientation", orientation })}
          />
        </div>
        <label className="field">
          <span>{t("app.units")}</span>
          <select
            value={unit}
            onChange={(event) => onUnitChange(event.target.value as DisplayUnit)}
          >
            {DISPLAY_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t("app.copies")}</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={99}
            value={copies}
            onChange={(event) => onCopiesChange(Math.max(1, Number(event.target.value) || 1))}
          />
        </label>
      </div>

      <h3 id={`${id}-export`}>{t("app.export")}</h3>
      <div className="more-sheet-actions" role="group" aria-labelledby={`${id}-export`}>
        {exportActions.map((action) => (
          <button key={action.id} type="button" onClick={then(action.run)}>
            <span className="more-sheet-action">{action.label}</span>
            <span className="more-sheet-hint">{action.hint}</span>
          </button>
        ))}
      </div>

      <h3 id={`${id}-file`}>{t("app.more.fileAndHelp")}</h3>
      <div className="more-sheet-actions" role="group" aria-labelledby={`${id}-file`}>
        <button type="button" onClick={then(onImport)}>
          <span className="more-sheet-action">{t("app.more.import")}</span>
          <span className="more-sheet-hint">{t("app.more.importHint")}</span>
        </button>
        <button type="button" onClick={then(onHelp)}>
          <span className="more-sheet-action">{t("app.more.help")}</span>
          <span className="more-sheet-hint">{t("app.more.helpHint")}</span>
        </button>
        <button type="button" onClick={then(onFeedback)}>
          <span className="more-sheet-action">{t("app.feedback.button")}</span>
          <span className="more-sheet-hint">{t("app.feedback.buttonTitle")}</span>
        </button>
      </div>
    </Modal>
  );
}

/**
 * The label's name on a phone's toolbar: ellipsized to the room there is, and
 * a tap opens the More sheet's name field to rename it.
 */
export function PhoneTitle({ name, onOpen }: { name: string; onOpen: () => void }) {
  const t = useT();
  const shown = name || t("app.untitled");
  return (
    <button
      type="button"
      className="phone-title"
      onClick={onOpen}
      aria-label={t("app.phoneTitle", { name: shown })}
      title={shown}
    >
      <span>{shown}</span>
    </button>
  );
}
