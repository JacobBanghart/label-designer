/**
 * The stock library: every named stock, found by part number, brand, use or
 * size, and filtered by shelf (thermal rolls, DYMO, Brother, Letter and A4
 * sheets). Opened from the Size menu's "Browse label stock…".
 *
 * The Size menu itself stays short -- a dozen everyday sizes -- because a
 * native select of forty part numbers is unusable; this is where the long
 * tail lives, searchable.
 */

import { useId, useMemo, useState } from "react";

import type { LabelSize, LabelSizeId } from "../core/label.ts";
import { Modal } from "./Modal.tsx";
import { FAMILIES, searchStock, stockSizeText, type FamilyFilter } from "./stockSearch.ts";

interface Props {
  current: string;
  onPick: (sizeId: LabelSizeId) => void;
  onClose: () => void;
}

function sheetNote(size: LabelSize): string | null {
  if (!size.sheet) return null;
  return `${size.sheet.paper === "a4" ? "A4" : "US Letter"} sheet`;
}

export function StockLibraryDialog({ current, onPick, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState<FamilyFilter>("all");
  const results = useMemo(() => searchStock(query, family), [query, family]);
  const id = useId();

  return (
    <Modal className="stock-library" labelledBy={`${id}-title`} onClose={onClose}>
      <div className="stock-library-inner">
        <h2 id={`${id}-title`}>Label stock</h2>
        <input
          type="search"
          className="stock-search"
          placeholder="Search: 5160, DK-1201, 30252, address, 4x6…"
          aria-label="Search label stock"
          aria-controls={`${id}-results`}
          value={query}
          autoFocus
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && results[0]) {
              event.preventDefault();
              onPick(results[0].id);
            }
          }}
        />
        <div className="stock-families" role="group" aria-label="Kind of stock">
          {FAMILIES.map((f) => (
            <button
              key={f.id}
              type="button"
              className={family === f.id ? "active" : ""}
              aria-pressed={family === f.id}
              title={f.hint}
              onClick={() => setFamily(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <ul className="stock-results" id={`${id}-results`} aria-live="polite">
          {results.length === 0 && (
            <li className="hint">
              Nothing matches. Measure your labels and use Custom size… instead.
            </li>
          )}
          {results.map((size) => (
            <li key={size.id}>
              <button
                type="button"
                aria-current={size.id === current ? "true" : undefined}
                onClick={() => onPick(size.id)}
              >
                <span className="stock-name">
                  {size.brand && size.brand !== "Zebra" ? size.label : size.use}
                </span>
                <span className="stock-size">{stockSizeText(size)}</span>
                <span className="stock-use">
                  {size.brand && size.brand !== "Zebra" ? size.use : (size.examples ?? "")}
                  {sheetNote(size) && <span className="badge">{sheetNote(size)}</span>}
                  {size.continuous && <span className="badge muted">continuous</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="hint">
          Sheets print through the print dialog onto US Letter or A4 label sheets. Sizes are the
          makers&rsquo; published ones; check a new stock with a test print first.
        </p>
        <div className="size-dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}
