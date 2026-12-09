/**
 * The user's saved templates as React state, with the notices that go with
 * saving and deleting them. Saving reports a full store instead of failing
 * silently; deleting offers Undo, like deleting a label.
 */

import { useCallback, useState } from "react";

import type { LabelDocument } from "../core/document.ts";
import {
  deleteUserTemplate,
  loadUserTemplates,
  restoreUserTemplate,
  saveUserTemplate,
  type UserTemplate,
} from "../storage/userTemplates.ts";
import type { ToastOptions } from "./Toast.tsx";

export interface UserTemplates {
  templates: readonly UserTemplate[];
  save: (doc: LabelDocument) => void;
  remove: (id: string) => void;
  /** Read the templates from storage again, after something else wrote them (a backup import). */
  reload: () => void;
}

/** The notice for a save, so its wording is testable. */
export function savedTemplateMessage(name: string, replaced: boolean): string {
  return replaced
    ? `Updated the template “${name}”.`
    : `Saved “${name}” as a template. It is offered on every new, empty label.`;
}

export function useUserTemplates(notify: (options: ToastOptions) => void): UserTemplates {
  const [templates, setTemplates] = useState<readonly UserTemplate[]>(loadUserTemplates);

  const save = useCallback(
    (doc: LabelDocument) => {
      if (doc.elements.length === 0) {
        notify({ message: "This label is empty. Add something to it first, then save it." });
        return;
      }
      try {
        const result = saveUserTemplate(doc);
        setTemplates(result.templates);
        notify({ message: savedTemplateMessage(result.saved.doc.name, result.replaced) });
      } catch (err) {
        notify({ message: err instanceof Error ? err.message : "Could not save the template." });
      }
    },
    [notify],
  );

  const remove = useCallback(
    (id: string) => {
      const { templates: rest, removed } = deleteUserTemplate(id);
      setTemplates(rest);
      if (!removed) return;
      notify({
        message: `Deleted the template “${removed.template.doc.name}”.`,
        action: {
          label: "Undo",
          run: () => {
            try {
              setTemplates(restoreUserTemplate(removed.template, removed.index));
            } catch (err) {
              notify({
                message: err instanceof Error ? err.message : "Could not restore the template.",
              });
            }
          },
        },
      });
    },
    [notify],
  );

  const reload = useCallback(() => setTemplates(loadUserTemplates()), []);

  return { templates, save, remove, reload };
}
