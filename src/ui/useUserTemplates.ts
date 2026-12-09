/**
 * The user's saved templates as React state, with the notices that go with
 * saving and deleting them. Saving reports a full store instead of failing
 * silently; deleting offers Undo, like deleting a label.
 */

import { t } from "../i18n/index.ts";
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
    ? t("library.templates.updated", { name })
    : t("library.templates.saved", { name });
}

export function useUserTemplates(notify: (options: ToastOptions) => void): UserTemplates {
  const [templates, setTemplates] = useState<readonly UserTemplate[]>(loadUserTemplates);

  const save = useCallback(
    (doc: LabelDocument) => {
      if (doc.elements.length === 0) {
        notify({ message: t("library.templates.empty") });
        return;
      }
      try {
        const result = saveUserTemplate(doc);
        setTemplates(result.templates);
        notify({ message: savedTemplateMessage(result.saved.doc.name, result.replaced) });
      } catch (err) {
        notify({ message: err instanceof Error ? err.message : t("library.templates.saveFailed") });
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
        message: t("library.templates.deleted", { name: removed.template.doc.name }),
        action: {
          label: t("library.undo"),
          run: () => {
            try {
              setTemplates(restoreUserTemplate(removed.template, removed.index));
            } catch (err) {
              notify({
                message: err instanceof Error ? err.message : t("library.templates.restoreFailed"),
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
