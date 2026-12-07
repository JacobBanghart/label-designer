/**
 * The header's "Labels" menu: switch to another label, or make a new one,
 * without leaving whatever the sidebar is showing.
 *
 * The split: this menu is the quick switcher -- each label with its 1-bit
 * thumbnail and when it last changed, as in the list -- and managing labels
 * (filter, reorder, delete, recently deleted) is the sidebar's Labels tab,
 * which "Manage labels…" opens.
 * Hidden on phone widths, where the toolbar has no room and the Labels tab is
 * always on screen under the canvas.
 */

import type { LabelDocument } from "../core/document.ts";
import type { Library } from "../storage/library.ts";
import { ExportMenu, type ExportAction } from "./ExportMenu.tsx";
import { LibraryThumb } from "./LibraryThumb.tsx";
import {
  elementCount,
  relativeTime,
  sizeDescription,
  switcherEntries,
  UNTITLED,
} from "./libraryModel.ts";
import { thumbKey } from "./thumbnails.ts";

interface Props {
  library: Library;
  live: LabelDocument;
  onOpen: (doc: LabelDocument) => void;
  onNew: () => void;
  onDuplicate: () => void;
  /** Keep this design as a template for new labels. */
  onSaveTemplate?: () => void;
  /** Show the full list in the sidebar. */
  onShowAll: () => void;
}

export function LabelSwitcher(props: Props) {
  return (
    <div className="label-switcher">
      <ExportMenu
        label="Labels"
        ariaLabel="Labels: switch, new, duplicate or manage"
        actions={labelSwitcherActions(props)}
      />
    </div>
  );
}

/**
 * The menu's entries: the labels used most, then New, Duplicate and All. Also
 * the phone's title sheet (MoreSheet.tsx), where the header menu is hidden.
 */
export function labelSwitcherActions({
  library,
  live,
  onOpen,
  onNew,
  onDuplicate,
  onSaveTemplate,
  onShowAll,
}: Props): ExportAction[] {
  const entries = switcherEntries(library, live);
  const total = Object.keys(library).length;

  return [
    ...entries.map(({ doc, updatedAt }) => ({
      id: `open-${doc.id}`,
      label: doc.name || UNTITLED,
      // The same line as the Labels tab's row, and the same cached thumbnail.
      hint: [
        doc.id === live.id ? "Open now" : null,
        sizeDescription(doc),
        elementCount(doc),
        updatedAt > 0 ? relativeTime(updatedAt) : null,
      ]
        .filter(Boolean)
        .join(" · "),
      icon: <LibraryThumb doc={doc} cacheKey={thumbKey(doc, updatedAt)} />,
      run: () => onOpen(doc),
    })),
    { id: "new", label: "New label", hint: "Blank, at this size", run: onNew },
    {
      id: "duplicate",
      label: "Duplicate this label",
      hint: `A copy of “${live.name || UNTITLED}”, with its data`,
      run: onDuplicate,
    },
    ...(onSaveTemplate
      ? [
          {
            id: "save-template",
            label: "Save as template",
            hint: "Offer this design, size and all, on every new label",
            run: onSaveTemplate,
          },
        ]
      : []),
    {
      id: "all",
      label: total > entries.length ? `Manage all ${total} labels…` : "Manage labels…",
      hint: "Reorder, delete and recently deleted, in the Labels tab",
      run: onShowAll,
    },
  ];
}
