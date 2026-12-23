/**
 * Templates the user saved from their own labels.
 *
 * Offered beside the built-in ones wherever a label starts empty (the empty
 * state, and so every New label), and applied the same way: the template's
 * size and orientation replace the label's, converted to the label's DPI by
 * applyTemplate. Kept in localStorage beside the library, with the same quota
 * handling: a save that does not fit evicts the recently-deleted labels first
 * and otherwise fails loudly with StorageFullError rather than silently.
 *
 * A template keeps the id of the label it was saved from, so saving the same
 * label again updates its template instead of piling up near-copies.
 */

import { t } from "../i18n/index.ts";
import type { LabelDocument } from "../core/document.ts";
import { boundNames } from "../core/merge.ts";
import { nextId } from "../editor/operations.ts";
import type { LabelTemplate } from "../editor/templates.ts";
import { StorageFullError } from "./library.ts";
import { migrate } from "./local.ts";
import { writeEvictingTrash } from "./trash.ts";

export const TEMPLATES_KEY = "label-designer:templates";

export interface UserTemplate {
  id: string;
  /** The label it was saved from; saving that label again replaces this. */
  sourceId: string;
  /** Epoch millis of the last save. */
  savedAt: number;
  /** Merge variables its elements bind to, offered in the Data tab on use. */
  variables: readonly string[];
  /** The design, as saved. Its name is the template's name. */
  doc: LabelDocument;
}

/** Stored templates in order; any that fail validation are dropped, not fatal. */
export function parseUserTemplates(raw: unknown): UserTemplate[] {
  if (!Array.isArray(raw)) return [];
  const templates: UserTemplate[] = [];
  for (const value of raw as unknown[]) {
    if (typeof value !== "object" || value === null) continue;
    const item = value as Partial<UserTemplate>;
    const doc = migrate(item.doc);
    if (!doc || typeof item.id !== "string") continue;
    templates.push({
      id: item.id,
      sourceId: typeof item.sourceId === "string" ? item.sourceId : doc.id,
      savedAt: typeof item.savedAt === "number" ? item.savedAt : 0,
      variables: Array.isArray(item.variables)
        ? item.variables.filter((v): v is string => typeof v === "string")
        : boundNames(doc),
      doc,
    });
  }
  return templates;
}

export function loadUserTemplates(): UserTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    return raw ? parseUserTemplates(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function write(templates: readonly UserTemplate[]): boolean {
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
    return true;
  } catch {
    return false;
  }
}

function store(templates: readonly UserTemplate[]): void {
  if (!writeEvictingTrash(() => write(templates))) throw new StorageFullError();
}

export interface SaveResult {
  templates: UserTemplate[];
  saved: UserTemplate;
  /** True when it replaced the template saved earlier from the same label. */
  replaced: boolean;
}

/**
 * Save `doc` as a template, replacing the one saved from the same label if
 * there is one (in its place in the list), otherwise adding it at the end.
 * Throws StorageFullError when it cannot be stored.
 */
export function saveUserTemplate(doc: LabelDocument, now = Date.now()): SaveResult {
  const templates = loadUserTemplates();
  const at = templates.findIndex((t) => t.sourceId === doc.id);
  const saved: UserTemplate = {
    id: at === -1 ? nextId("template") : templates[at]!.id,
    sourceId: doc.id,
    savedAt: now,
    variables: boundNames(doc),
    doc: { ...doc, name: doc.name.trim() || t("library.templates.untitled") },
  };
  const next = at === -1 ? [...templates, saved] : templates.with(at, saved);
  store(next);
  return { templates: next, saved, replaced: at !== -1 };
}

/** Remove a template. Returns the rest, and the removed one and its position for an undo. */
export function deleteUserTemplate(id: string): {
  templates: UserTemplate[];
  removed: { template: UserTemplate; index: number } | null;
} {
  const templates = loadUserTemplates();
  const index = templates.findIndex((t) => t.id === id);
  if (index === -1) return { templates, removed: null };
  const rest = templates.filter((t) => t.id !== id);
  write(rest);
  return { templates: rest, removed: { template: templates[index]!, index } };
}

/** Put a deleted template back where it was. Throws StorageFullError. */
export function restoreUserTemplate(template: UserTemplate, index: number): UserTemplate[] {
  const templates = loadUserTemplates().filter((t) => t.id !== template.id);
  const next = [...templates.slice(0, index), template, ...templates.slice(index)];
  store(next);
  return next;
}

/**
 * A user template in the built-in templates' shape, so applyTemplate treats
 * both alike. Each build mints fresh element ids and a fresh document id, as
 * the built-ins do: two labels made from one template must not share ids.
 */
export function asLabelTemplate(template: UserTemplate, description: string): LabelTemplate {
  return {
    id: template.id,
    name: template.doc.name,
    description,
    variables: template.variables,
    build: () => ({
      ...template.doc,
      id: nextId("doc"),
      elements: template.doc.elements.map((el) => ({ ...el, id: nextId(el.kind) })),
    }),
  };
}
