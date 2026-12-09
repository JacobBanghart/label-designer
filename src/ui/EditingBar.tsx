/**
 * The phone's editing bar: shown in place of the sidebar tabs while a panel
 * field has the on-screen keyboard (app.css), it says what is being edited and
 * offers Done, which puts the keyboard away. See editingContext.ts.
 *
 * Done acts on click but keeps focus where it is on press, so the field stays
 * focused -- and the bar on screen -- until the tap lands.
 */

import type { LabelDocument } from "../core/document.ts";
import { useT } from "../i18n/react.ts";
import { editingContext } from "./editingContext.ts";

interface Props {
  doc: LabelDocument;
  selectedIds: readonly string[];
  tab: string;
}

export function EditingBar({ doc, selectedIds, tab }: Props) {
  const t = useT();
  return (
    <div className="editing-bar">
      <span className="editing-bar-text">
        <span className="editing-bar-kicker">{t("app.editing")}</span>{" "}
        <span className="editing-bar-what">{editingContext(doc, selectedIds, tab)}</span>
      </span>
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          const active = document.activeElement;
          if (active instanceof HTMLElement) active.blur();
        }}
      >
        {t("app.done")}
      </button>
    </div>
  );
}
