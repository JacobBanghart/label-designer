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

import { sizeExamples, sizeUse, type LabelSize, type LabelSizeId } from "../core/label.ts";
import { t } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";
import { Modal } from "./Modal.tsx";
import { FAMILIES, searchStock, stockSizeText, type FamilyFilter } from "./stockSearch.ts";

interface Props {
  current: string;
  onPick: (sizeId: LabelSizeId) => void;
  onClose: () => void;
}

function sheetNote(size: LabelSize): string | null {
  if (!size.sheet) return null;
  return size.sheet.paper === "a4" ? t("library.stock.sheetA4") : t("library.stock.sheetLetter");
}

export function StockLibraryDialog({ current, onPick, onClose }: Props) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState<FamilyFilter>("all");
  const results = useMemo(() => searchStock(query, family), [query, family]);
  const id = useId();

  return (
    <Modal className="stock-library" labelledBy={`${id}-title`} onClose={onClose}>
      <div className="stock-library-inner">
        <h2 id={`${id}-title`}>{t("library.stock.title")}</h2>
        <input
          type="search"
          className="stock-search"
          placeholder={t("library.stock.searchPlaceholder")}
          aria-label={t("library.stock.searchLabel")}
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
        <div className="stock-families" role="group" aria-label={t("library.stock.families")}>
          {FAMILIES.map((f) => (
            <button
              key={f.id}
              type="button"
              className={family === f.id ? "active" : ""}
              aria-pressed={family === f.id}
              title={f.hint && t(f.hint)}
              onClick={() => setFamily(f.id)}
            >
              {t(f.label)}
            </button>
          ))}
        </div>
        <ul className="stock-results" id={`${id}-results`} aria-live="polite">
          {results.length === 0 && <li className="hint">{t("library.stock.noMatch")}</li>}
          {results.map((size) => (
            <li key={size.id}>
              <button
                type="button"
                aria-current={size.id === current ? "true" : undefined}
                onClick={() => onPick(size.id)}
              >
                <span className="stock-name">
                  {size.brand && size.brand !== "Zebra" ? size.label : sizeUse(size)}
                </span>
                <span className="stock-size">{stockSizeText(size)}</span>
                <span className="stock-use">
                  {size.brand && size.brand !== "Zebra"
                    ? sizeUse(size)
                    : (sizeExamples(size) ?? "")}
                  {sheetNote(size) && <span className="badge">{sheetNote(size)}</span>}
                  {size.continuous && (
                    <span className="badge muted">{t("library.stock.continuous")}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="hint">{t("library.stock.hint")}</p>
        <div className="size-dialog-actions">
          <button type="button" onClick={onClose}>
            {t("library.cancel")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
