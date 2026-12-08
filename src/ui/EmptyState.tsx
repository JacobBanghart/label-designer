/**
 * What a blank label shows: a few tips, templates, and a PDF import.
 *
 * A blank canvas tells a first-time user nothing about what the app can do or
 * where to start. This floats over the empty label until the first element is
 * added, and steps aside while a drawing tool is active so it never gets in the
 * way of drawing on the label.
 *
 * On a phone it docks to the bottom of the screen, over the panel, instead of
 * floating over the label: the stage there is too short for the card and the
 * label both, and the card hid the top of the label.
 *
 * Its close button (or Escape inside it) puts it away for this label, on any
 * screen: for anyone who would rather start on the bare label, or wants the
 * phone panel underneath. Another label shows it again.
 */

import { useRef, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import type { MergeRecord } from "../core/merge.ts";
import { sampleRecord } from "../editor/mergeData.ts";
import type { EditorAction } from "../editor/store.ts";
import { applyTemplate, TEMPLATES, type LabelTemplate } from "../editor/templates.ts";
import { asLabelTemplate, type UserTemplate } from "../storage/userTemplates.ts";
import { elementCount, sizeDescription } from "./libraryModel.ts";
import { useDockedCardHeight } from "./useDockedCardHeight.ts";

interface Props {
  doc: LabelDocument;
  dispatch: (action: EditorAction) => void;
  /**
   * Merge variables a template binds to, to offer in the Data tab, with a first
   * row holding what the template shows -- so Add row and the record stepper
   * are there from the start rather than a Data tab with no way forward.
   */
  onVariables: (names: readonly string[], sample: MergeRecord) => void;
  onImportFiles: (files: FileList) => void | Promise<void>;
  /** Templates the user saved (Labels menu → Save as template), listed first. */
  userTemplates?: readonly UserTemplate[];
  onDeleteTemplate?: (id: string) => void;
}

export function EmptyState({
  doc,
  dispatch,
  onVariables,
  onImportFiles,
  userTemplates = [],
  onDeleteTemplate,
}: Props) {
  const pdfRef = useRef<HTMLInputElement>(null);
  /** The label it was closed on; a different label shows it again. */
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  useDockedCardHeight(cardRef);
  if (closedFor === doc.id) return null;

  function use(template: LabelTemplate) {
    const applied = applyTemplate(doc, template);
    dispatch({ type: "replace", doc: applied });
    if (template.variables.length) {
      onVariables(template.variables, sampleRecord(applied, template.variables));
    }
  }

  return (
    <section
      ref={cardRef}
      className="empty-state"
      aria-labelledby="empty-state-title"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        setClosedFor(doc.id);
      }}
    >
      <button
        type="button"
        className="empty-state-close"
        aria-label="Close templates"
        title="Close"
        onClick={() => setClosedFor(doc.id)}
      >
        &times;
      </button>
      <h2 id="empty-state-title">This label is empty</h2>
      <ul className="empty-tips">
        <li>
          Press <kbd>T</kbd> to type text, or <kbd>R</kbd> and click or drag on the label for a box.
        </li>
        <li>Drop or paste an image or PDF straight onto the label.</li>
        <li>
          Press <kbd>?</kbd> for every shortcut. Scroll to pan, <kbd>Ctrl</kbd>+scroll to zoom.
        </li>
      </ul>

      <h3>Start from a template</h3>
      {userTemplates.length > 0 && (
        <ul className="template-list user-templates" aria-label="Your templates">
          {userTemplates.map((saved) => {
            const template = asLabelTemplate(
              saved,
              `${sizeDescription(saved.doc)} · ${elementCount(saved.doc)}`,
            );
            return (
              <li key={saved.id}>
                <button type="button" className="template-pick" onClick={() => use(template)}>
                  <span className="template-name">{template.name}</span>
                  <span className="template-hint">Yours · {template.description}</span>
                </button>
                {onDeleteTemplate && (
                  <button
                    type="button"
                    className="template-delete"
                    aria-label={`Delete template “${template.name}”`}
                    title="Delete template"
                    onClick={() => onDeleteTemplate(saved.id)}
                  >
                    &times;
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="template-list">
        {TEMPLATES.map((template) => (
          <button key={template.id} type="button" onClick={() => use(template)}>
            <span className="template-name">{template.name}</span>
            <span className="template-hint">{template.description}</span>
          </button>
        ))}
      </div>

      <button type="button" className="empty-import" onClick={() => pdfRef.current?.click()}>
        Import a PDF label&hellip;
      </button>
      <input
        ref={pdfRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={async (event) => {
          if (event.target.files?.length) await onImportFiles(event.target.files);
          event.target.value = "";
        }}
      />
    </section>
  );
}
