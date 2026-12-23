/**
 * Variables and mail merge.
 *
 * Two jobs in one panel, because they are two halves of one idea:
 *
 *   1. define the variables -- by hand, or from a CSV's or spreadsheet's
 *      column headings
 *   2. step through the records, seeing the actual label each one produces
 *
 * Manual variables exist so this is useful with no file at all: naming a couple
 * of fields and typing values per label is the common case for a handful of
 * storage bins or a few game boxes. A CSV is the same feature with the typing
 * done elsewhere.
 *
 * Problems are surfaced per record and counted across the whole dataset,
 * because the point of holding every row is to find the bad one BEFORE the roll
 * has been printed.
 */

import { useMemo, useRef, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import { boundNames, missingNames, type Dataset, type MergeRecord } from "../core/merge.ts";
import {
  DATA_ACCEPT,
  insertRecord,
  readDataFile,
  removeRecord,
  replacedMessage,
  type PickSheet,
} from "../editor/mergeData.ts";
import { rich, useT } from "../i18n/react.ts";
import { countAction } from "../site/usageStats.ts";
import { NumberInput } from "./NumberInput.tsx";
import { RunProblemsList, useRunProblems } from "./RunProblemsList.tsx";
import type { ReplaceDataset } from "./useDatasetUndo.ts";
import { filterRecordRows, recordRows, ROW_LIST_LIMIT, ROW_LIST_THRESHOLD } from "./recordRows.ts";

interface Props {
  /** A file was read into the label's data. */
  onImported: (dataset: Dataset) => void;
  doc: LabelDocument;
  dataset: Dataset;
  onDatasetChange: (dataset: Dataset) => void;
  /**
   * For changes that throw data away -- clearing, replacing it from a file,
   * removing a variable, deleting a record. The host makes them undoable;
   * `message` says what happened, for the notice that offers the undo.
   */
  onDatasetReplace: ReplaceDataset;
  /** Asks which sheet of a workbook with several to import. */
  pickSheet?: PickSheet;
  /** Index of the record being previewed. */
  recordIndex: number;
  onRecordIndexChange: (index: number) => void;
  /** Switch to the Design tab, where fields are bound. */
  onShowDesign: () => void;
  /** Put a text box reading this variable on the label, and select it. */
  onInsertVariable: (name: string) => void;
}

export function MergePanel({
  doc,
  dataset,
  onDatasetChange,
  onDatasetReplace,
  pickSheet,
  recordIndex,
  onRecordIndexChange,
  onShowDesign,
  onInsertVariable,
  onImported,
}: Props) {
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const bound = boundNames(doc);
  const missing = missingNames(doc, dataset);
  // The same list the export dialog and the print confirmation show.
  const problems = useRunProblems(doc, dataset);
  const current = dataset.records[recordIndex];
  const [rowQuery, setRowQuery] = useState("");
  const [problemsOnly, setProblemsOnly] = useState(false);
  const listed = dataset.records.length > ROW_LIST_THRESHOLD;
  const rows = useMemo(
    () => (listed ? recordRows(dataset, problems.blocking, problems.soft) : []),
    [listed, dataset, problems],
  );
  const shownRows = filterRecordRows(rows, dataset, rowQuery, problemsOnly);
  const problemCount = rows.filter((r) => r.errors + r.warnings > 0).length;

  function importCsv(file: File) {
    setError(null);
    countAction("import", "data");
    void readDataFile(file, { pickSheet, locale: navigator.language }).then((result) => {
      if (!result.ok) {
        if (!("cancelled" in result)) setError(result.error);
        return;
      }
      // Re-importing used to replace existing data without a word.
      if (dataset.names.length > 0 || dataset.records.length > 0) {
        onDatasetReplace(result.dataset, replacedMessage(dataset, result.dataset, file.name));
      } else {
        onDatasetChange(result.dataset);
      }
      onRecordIndexChange(0);
      onImported(result.dataset);
    });
  }

  function deleteRecord(index: number) {
    const record = dataset.records[index];
    if (!record) return;
    // Undo puts the one record back, keeping edits made to others since.
    onDatasetReplace(
      removeRecord(dataset, index),
      t("data.panel.deletedRecord", { row: index + 1 }),
      {
        restore: (current) => insertRecord(current, index, record),
        index,
      },
    );
    onRecordIndexChange(Math.max(0, Math.min(index, dataset.records.length - 2)));
  }

  function addVariable() {
    const name = newName.trim();
    if (name === "" || dataset.names.includes(name)) return;
    // A manual variable needs a row to hold its value, so seed one if the
    // dataset is empty. Without this, typing a name produces a variable that
    // can be bound but never given a value.
    const records = dataset.records.length > 0 ? dataset.records : [{}];
    onDatasetChange({
      names: [...dataset.names, name],
      records: records.map((record) => ({ ...record, [name]: record[name] ?? "" })),
    });
    setNewName("");
  }

  function removeVariable(name: string) {
    onDatasetReplace(
      {
        names: dataset.names.filter((n) => n !== name),
        records: dataset.records.map((record) => {
          const next = { ...record };
          delete next[name];
          return next;
        }),
      },
      t("data.panel.removedVariable", { name }),
    );
  }

  function setValue(name: string, value: string) {
    onDatasetChange({
      ...dataset,
      records: dataset.records.map((record, i) =>
        i === recordIndex ? { ...record, [name]: value } : record,
      ),
    });
  }

  function addRecord() {
    const blank: MergeRecord = Object.fromEntries(dataset.names.map((n) => [n, ""]));
    onDatasetChange({ ...dataset, records: [...dataset.records, blank] });
    onRecordIndexChange(dataset.records.length);
  }

  return (
    <div className="merge-panel">
      <h2>{t("data.panel.variables")}</h2>

      <div className="field-row">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          title={t("data.panel.importTitle")}
        >
          {t("data.panel.import")}
        </button>
        {dataset.names.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onDatasetReplace(
                { names: [], records: [] },
                t("data.panel.cleared", {
                  variables: dataset.names.length,
                  rows: dataset.records.length,
                }),
              );
              onRecordIndexChange(0);
            }}
          >
            {t("data.panel.clear")}
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={DATA_ACCEPT}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) importCsv(file);
            event.target.value = "";
          }}
        />
      </div>

      {error && <p className="warning">{error}</p>}

      <div className="field-row">
        <input
          type="text"
          placeholder={t("data.panel.newVariable")}
          aria-label={t("data.panel.newVariable")}
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addVariable();
            }
          }}
        />
        <button type="button" onClick={addVariable} disabled={newName.trim() === ""}>
          {t("data.panel.add")}
        </button>
      </div>

      {dataset.names.length === 0 ? (
        <p className="hint">{t("data.panel.emptyHint")}</p>
      ) : (
        <ul className="variable-list">
          {dataset.names.map((name) => (
            <li key={name}>
              <code>{name}</code>
              {bound.includes(name) ? (
                <span className="badge">{t("data.panel.inUse")}</span>
              ) : (
                <span className="badge muted">{t("data.panel.unused")}</span>
              )}
              <button
                type="button"
                className="variable-insert"
                aria-label={t("data.panel.insertLabel", { name })}
                title={t("data.panel.insertTitle", { name })}
                onClick={() => onInsertVariable(name)}
              >
                {t("data.panel.insert")}
              </button>
              <button
                type="button"
                aria-label={t("data.panel.removeLabel", { name })}
                onClick={() => removeVariable(name)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {missing.length > 0 && (
        <p className="warning">{t("data.panel.missing", { names: missing.join(", ") })}</p>
      )}

      {dataset.names.length > 0 && (
        <p className="hint bind-hint">
          {rich(t("data.panel.bindHint"), {
            link: (text) => (
              <button type="button" className="link" onClick={onShowDesign}>
                {text}
              </button>
            ),
          })}
        </p>
      )}

      {/* Variables with no rows used to leave no way to add one. */}
      {dataset.names.length > 0 && dataset.records.length === 0 && (
        <div className="record-empty">
          <p className="hint">{t("data.panel.noRows")}</p>
          <button type="button" onClick={addRecord}>
            {t("data.panel.addRow")}
          </button>
        </div>
      )}

      {dataset.records.length > 0 && (
        <>
          <h2>{t("data.panel.mailMerge")}</h2>

          <div className="record-stepper">
            <button
              type="button"
              onClick={() => onRecordIndexChange(Math.max(0, recordIndex - 1))}
              disabled={recordIndex === 0}
              aria-label={t("data.panel.previous")}
            >
              ‹
            </button>
            <span>
              <NumberInput
                aria-label={t("data.panel.goTo")}
                min={1}
                max={dataset.records.length}
                step={1}
                value={recordIndex + 1}
                onValueChange={(value) => {
                  if (Number.isInteger(value) && value >= 1 && value <= dataset.records.length) {
                    onRecordIndexChange(value - 1);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />{" "}
              {t("data.panel.ofTotal", { total: dataset.records.length })}
            </span>
            <button
              type="button"
              onClick={() =>
                onRecordIndexChange(Math.min(dataset.records.length - 1, recordIndex + 1))
              }
              disabled={recordIndex >= dataset.records.length - 1}
              aria-label={t("data.panel.next")}
            >
              ›
            </button>
          </div>

          {current && (
            <div className="record-fields">
              {dataset.names.map((name) => (
                <label className="field" key={name}>
                  <span>{name}</span>
                  <input
                    type="text"
                    value={current[name] ?? ""}
                    onChange={(event) => setValue(name, event.target.value)}
                  />
                </label>
              ))}
              <div className="record-actions">
                <button type="button" onClick={addRecord}>
                  {t("data.panel.addRow")}
                </button>
                <button
                  type="button"
                  className="record-delete"
                  onClick={() => deleteRecord(recordIndex)}
                >
                  {t("data.panel.deleteRecord", { row: recordIndex + 1 })}
                </button>
              </div>
            </div>
          )}

          {listed && (
            <section className="record-list" aria-label={t("data.panel.allRecords")}>
              <h2>{t("data.panel.allRecords")}</h2>
              <div className="record-list-tools">
                <input
                  type="search"
                  placeholder={t("data.panel.filterRows")}
                  aria-label={t("data.panel.filterRecords")}
                  value={rowQuery}
                  onChange={(event) => setRowQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && rowQuery) {
                      event.preventDefault();
                      event.stopPropagation();
                      setRowQuery("");
                    }
                  }}
                />
                {problemCount > 0 && (
                  <button
                    type="button"
                    aria-pressed={problemsOnly}
                    className={problemsOnly ? "active" : ""}
                    onClick={() => setProblemsOnly((on) => !on)}
                  >
                    {t("data.panel.problems", { count: problemCount })}
                  </button>
                )}
              </div>
              {shownRows.length === 0 ? (
                <p className="hint">{t("data.panel.noMatch")}</p>
              ) : (
                <ul className="record-rows">
                  {shownRows.slice(0, ROW_LIST_LIMIT).map((row) => (
                    <li key={row.index}>
                      <button
                        type="button"
                        aria-current={row.index === recordIndex ? "true" : undefined}
                        onClick={() => onRecordIndexChange(row.index)}
                      >
                        <span className="record-row-number">{row.index + 1}</span>
                        <span className="record-row-summary">{row.summary}</span>
                        {row.errors > 0 ? (
                          <span className="badge danger">{t("data.panel.wontPrint")}</span>
                        ) : row.warnings > 0 ? (
                          <span className="badge caution">{t("data.panel.check")}</span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {shownRows.length > ROW_LIST_LIMIT && (
                <p className="hint">
                  {t("data.panel.showing", { shown: ROW_LIST_LIMIT, total: shownRows.length })}
                </p>
              )}
            </section>
          )}

          <RunProblemsList problems={problems} onJumpToRow={onRecordIndexChange} />
        </>
      )}
    </div>
  );
}
