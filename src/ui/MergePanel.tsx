/**
 * Variables and mail merge.
 *
 * Two jobs in one panel, because they are two halves of one idea:
 *
 *   1. define the variables -- by hand, or from a CSV's column headings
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
import {
  boundNames,
  missingNames,
  validateDataset,
  type Dataset,
  type MergeRecord,
} from "../core/merge.ts";
import { insertRecord, readCsvFile, removeRecord, replacedMessage } from "../editor/mergeData.ts";
import { NumberInput } from "./NumberInput.tsx";
import type { ReplaceDataset } from "./useDatasetUndo.ts";
import { recordWarnings } from "./RecordWarnings.tsx";
import { filterRecordRows, recordRows, ROW_LIST_LIMIT, ROW_LIST_THRESHOLD } from "./recordRows.ts";

interface Props {
  doc: LabelDocument;
  dataset: Dataset;
  onDatasetChange: (dataset: Dataset) => void;
  /**
   * For changes that throw data away -- clearing, replacing it from a file,
   * removing a variable, deleting a record. The host makes them undoable;
   * `message` says what happened, for the notice that offers the undo.
   */
  onDatasetReplace: ReplaceDataset;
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
  recordIndex,
  onRecordIndexChange,
  onShowDesign,
  onInsertVariable,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const bound = boundNames(doc);
  const missing = missingNames(doc, dataset);
  const problems = useMemo(() => validateDataset(doc, dataset), [doc, dataset]);
  const problemRows = new Set(problems.map((p) => p.row));
  const current = dataset.records[recordIndex];
  const [rowQuery, setRowQuery] = useState("");
  const [problemsOnly, setProblemsOnly] = useState(false);
  const listed = dataset.records.length > ROW_LIST_THRESHOLD;
  // Measuring every record's text is not free; only redone when something changes.
  const warnings = useMemo(
    () => (listed ? recordWarnings(doc, dataset) : []),
    [listed, doc, dataset],
  );
  const rows = useMemo(
    () => (listed ? recordRows(dataset, problems, warnings) : []),
    [listed, dataset, problems, warnings],
  );
  const shownRows = filterRecordRows(rows, dataset, rowQuery, problemsOnly);
  const problemCount = rows.filter((r) => r.errors + r.warnings > 0).length;

  function importCsv(file: File) {
    setError(null);
    void readCsvFile(file).then((result) => {
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Re-importing used to replace existing data without a word.
      if (dataset.names.length > 0 || dataset.records.length > 0) {
        onDatasetReplace(result.dataset, replacedMessage(dataset, result.dataset, file.name));
      } else {
        onDatasetChange(result.dataset);
      }
      onRecordIndexChange(0);
    });
  }

  function deleteRecord(index: number) {
    const record = dataset.records[index];
    if (!record) return;
    // Undo puts the one record back, keeping edits made to others since.
    onDatasetReplace(removeRecord(dataset, index), `Deleted record ${index + 1}.`, {
      restore: (current) => insertRecord(current, index, record),
      index,
    });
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
      `Removed variable “${name}” and its values.`,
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
      <h2>Variables</h2>

      <div className="field-row">
        <button type="button" onClick={() => fileRef.current?.click()}>
          Import CSV
        </button>
        {dataset.names.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onDatasetReplace(
                { names: [], records: [] },
                `Cleared ${plural(dataset.names.length, "variable")} and ${plural(dataset.records.length, "row")}.`,
              );
              onRecordIndexChange(0);
            }}
          >
            Clear
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv,text/plain"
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
          placeholder="New variable name"
          aria-label="New variable name"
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
          Add
        </button>
      </div>

      {dataset.names.length === 0 ? (
        <p className="hint">
          Add a variable, or import a CSV (or drop one on the label) to use its column headings.
          Then set any text or barcode to read from it.
        </p>
      ) : (
        <ul className="variable-list">
          {dataset.names.map((name) => (
            <li key={name}>
              <code>{name}</code>
              {bound.includes(name) ? (
                <span className="badge">in use</span>
              ) : (
                <span className="badge muted">unused</span>
              )}
              <button
                type="button"
                className="variable-insert"
                aria-label={`Insert ${name} on the label`}
                title={`Add a text box that reads ${name}, in free space on the label`}
                onClick={() => onInsertVariable(name)}
              >
                Insert
              </button>
              <button
                type="button"
                aria-label={`Remove ${name}`}
                onClick={() => removeVariable(name)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {missing.length > 0 && (
        <p className="warning">
          Bound but not in the data: {missing.join(", ")}. Those elements keep their own value.
        </p>
      )}

      {dataset.names.length > 0 && (
        <p className="hint bind-hint">
          Insert puts a variable on the label. To bind something already there, select it and pick a
          column under Source in Design.{" "}
          <button type="button" className="link" onClick={onShowDesign}>
            Go to Design
          </button>
        </p>
      )}

      {/* Variables with no rows used to leave no way to add one. */}
      {dataset.names.length > 0 && dataset.records.length === 0 && (
        <div className="record-empty">
          <p className="hint">No rows yet. Add one, or import a CSV.</p>
          <button type="button" onClick={addRecord}>
            Add row
          </button>
        </div>
      )}

      {dataset.records.length > 0 && (
        <>
          <h2>Mail merge</h2>

          <div className="record-stepper">
            <button
              type="button"
              onClick={() => onRecordIndexChange(Math.max(0, recordIndex - 1))}
              disabled={recordIndex === 0}
              aria-label="Previous record"
            >
              ‹
            </button>
            <span>
              <NumberInput
                aria-label="Go to record number"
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
              of {dataset.records.length}
            </span>
            <button
              type="button"
              onClick={() =>
                onRecordIndexChange(Math.min(dataset.records.length - 1, recordIndex + 1))
              }
              disabled={recordIndex >= dataset.records.length - 1}
              aria-label="Next record"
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
                  Add row
                </button>
                <button
                  type="button"
                  className="record-delete"
                  onClick={() => deleteRecord(recordIndex)}
                >
                  Delete record {recordIndex + 1}
                </button>
              </div>
            </div>
          )}

          {listed && (
            <section className="record-list" aria-label="All records">
              <h2>All records</h2>
              <div className="record-list-tools">
                <input
                  type="search"
                  placeholder="Filter records"
                  aria-label="Filter records"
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
                    Problems ({problemCount})
                  </button>
                )}
              </div>
              {shownRows.length === 0 ? (
                <p className="hint">No records match.</p>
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
                          <span className="badge danger">won&rsquo;t print</span>
                        ) : row.warnings > 0 ? (
                          <span className="badge caution">check</span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {shownRows.length > ROW_LIST_LIMIT && (
                <p className="hint">
                  Showing {ROW_LIST_LIMIT} of {shownRows.length}. Filter to find the rest.
                </p>
              )}
            </section>
          )}

          {problems.length > 0 && (
            <div className="warning">
              <strong>
                {problemRows.size} of {dataset.records.length} records will not print.
              </strong>
              <ul>
                {problems.slice(0, 5).map((problem, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => onRecordIndexChange(problem.row)}>
                      Row {problem.row + 1}
                    </button>
                    : {problem.message}
                  </li>
                ))}
              </ul>
              {problems.length > 5 && <p>…and {problems.length - 5} more.</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
