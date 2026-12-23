/**
 * The Sync buttons (src/cloud): sign in if this tab isn't, sync, and say what
 * happened. Signing in leaves the page, so a sync that needs it carries on
 * when the editor opens again on the way back.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { CLOUD_SERVICES, type CloudService } from "../cloud/services.ts";
import {
  dropToken,
  finishSignIn,
  heldToken,
  startSignIn,
  type SignInReturn,
} from "../cloud/signIn.ts";
import type { MergePlan } from "../cloud/merge.ts";
import { StoreError, type SharedFile, type StoreProblem } from "../cloud/store.ts";
import { SharedFileError, syncWith, type SyncResult } from "../cloud/sync.ts";
import { t, type MessageId } from "../i18n/index.ts";
import { countAction } from "../site/usageStats.ts";
import { StorageFullError } from "../storage/library.ts";
import type { ShowStatus } from "./status.ts";

const PROBLEM: Record<StoreProblem, MessageId> = {
  signIn: "library.cloud.refused",
  denied: "library.cloud.denied",
  conflict: "library.cloud.conflict",
  full: "library.cloud.full",
  network: "library.cloud.network",
  missing: "library.cloud.refused",
  refused: "library.cloud.refused",
};

/** What went wrong, for the status bar. */
export function cloudProblemText(error: unknown, service: string): string {
  if (error instanceof StoreError) return t(PROBLEM[error.problem], { service });
  if (error instanceof SharedFileError) {
    return t("library.cloud.unreadable", { service, error: error.message });
  }
  if (error instanceof StorageFullError) return error.message;
  return t("library.cloud.refused", { service });
}

/** What a sync changed here, a sentence for each; none when it changed nothing. */
export function syncChanges({ plan }: SyncResult): string[] {
  const { added, updated, copied, removed } = plan.labels;
  const parts: string[] = [];
  if (added.length > 0) parts.push(t("library.cloud.added", { count: added.length }));
  if (updated.length > 0) parts.push(t("library.cloud.updated", { count: updated.length }));
  if (removed.length > 0) parts.push(t("library.cloud.removed", { count: removed.length }));
  if (copied.length > 0) parts.push(t("library.cloud.copied", { count: copied.length }));
  return parts;
}

/** What a sync did, for the notice. */
export function syncMessage(result: SyncResult, service: string): string {
  const done = t("library.cloud.done", { service, count: result.total });
  return [done, ...syncChanges(result)].join(" ");
}

interface Options {
  /** The answer the browser came back with, when the editor opened on the way back. */
  signInReturn: SignInReturn | null;
  /** Save the newest edits; false when they can't be. */
  flush: () => boolean;
  openId: () => string;
  /** Show what the sync changed in storage. */
  onMerged: (plan: MergePlan) => void;
  showStatus: ShowStatus;
  clearStatus: () => void;
  notify: (message: string) => void;
}

export interface CloudSync {
  services: readonly CloudService[];
  busy: boolean;
  sync: (service: CloudService) => void;
}

export function useCloudSync(options: Options): CloudSync {
  const latest = useRef(options);
  latest.current = options;
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  /** `tokenOf` gives access, or null after leaving for the sign-in page. */
  const run = useCallback(async (service: CloudService, tokenOf: () => Promise<string | null>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    const { showStatus, clearStatus, notify } = latest.current;
    try {
      showStatus("info", t("library.cloud.syncing", { service: service.name }), { sticky: true });
      const token = await tokenOf();
      if (token === null) return;
      const store = {
        id: service.id,
        read: () => service.read(token),
        write: (text: string, previous: SharedFile | null) => service.write(token, text, previous),
      };
      const result = await syncWith(
        store,
        () => (latest.current.flush() ? latest.current.openId() : null),
        (plan) => latest.current.onMerged(plan),
      );
      clearStatus();
      // Null: the newest edits could not be saved, which is already on screen.
      if (!result) return;
      notify(syncMessage(result, service.name));
    } catch (error) {
      if (error instanceof StoreError && error.problem === "signIn") dropToken(service.id);
      latest.current.showStatus("error", cloudProblemText(error, service.name));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  const sync = useCallback(
    (service: CloudService) => {
      countAction(service.id === "google" ? "sync_google" : "sync_dropbox");
      void run(service, async () => {
        const held = heldToken(service.id);
        if (held) return held;
        if (!latest.current.flush()) return null;
        await startSignIn(service);
        return null;
      });
    },
    [run],
  );

  // Back from the sign-in page: once, with the answer main.tsx took.
  const answered = useRef(false);
  useEffect(() => {
    const answer = latest.current.signInReturn;
    const service = CLOUD_SERVICES.find((each) => each.id === answer?.service);
    if (!answer || !service || answered.current) return;
    answered.current = true;
    void run(service, () => finishSignIn(service, answer));
  }, [run]);

  return { services: CLOUD_SERVICES, busy, sync };
}

/** "Google Drive or Dropbox", in the current language. */
export function cloudServiceNames(services: readonly CloudService[], locale: string): string {
  return new Intl.ListFormat(locale, { type: "disjunction" }).format(
    services.map((service) => service.name),
  );
}
