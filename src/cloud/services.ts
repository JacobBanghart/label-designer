/**
 * The cloud storage a build can sync labels with (docs/cloud-sync.md): Google
 * Drive and Dropbox, each only when the build names an app registered with it
 * (SITE_GOOGLE_CLIENT_ID, SITE_DROPBOX_APP_KEY).
 *
 * Each keeps one file, and is asked for the narrowest access it has: Google's
 * drive.file (only files this app made) and Dropbox's app folder. Plain
 * `fetch` to their public APIs, with no script of theirs on the page.
 */

import type { CloudConfig } from "../site/buildFlags.ts";
import { SHARED_FILE_NAME, StoreError, type SharedFile, type StoreProblem } from "./store.ts";

export type CloudServiceId = "google" | "dropbox";

export interface CloudService {
  id: CloudServiceId;
  /** Its own name, the same in every language. */
  name: string;
  clientId: string;
  /** The page that asks the person, without the parameters signIn.ts adds. */
  signInUrl: string;
  /** What the person is asked to allow. */
  scope: string;
  /**
   * How it hands over access. "code": a one-time code, exchanged at `tokenUrl`
   * with a secret made here (PKCE). "token": directly, in the fragment, for
   * Google, whose code exchange asks a website for a secret it can't keep.
   */
  grant: { kind: "code"; tokenUrl: string } | { kind: "token" };
  /** The saved file, or null when there is none yet. */
  read: (token: string) => Promise<SharedFile | null>;
  /** Replaces `previous`, or makes the file. "conflict" when it changed since. */
  write: (token: string, text: string, previous: SharedFile | null) => Promise<void>;
}

async function call(url: string, token: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
  } catch {
    throw new StoreError("network");
  }
  if (response.status === 401) throw new StoreError("signIn");
  return response;
}

const DRIVE = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
/** Marks the file as ours, so it is found again after the person renames or moves it. */
const DRIVE_MARK = { key: "nobslabels", value: "library" };

async function driveCall(url: string, token: string, init?: RequestInit): Promise<Response> {
  const response = await call(url, token, init);
  if (response.ok) return response;
  const body = await response.text().catch(() => "");
  throw new StoreError(/storageQuotaExceeded/.test(body) ? "full" : "refused");
}

function googleDrive(clientId: string): CloudService {
  return {
    id: "google",
    name: "Google Drive",
    clientId,
    signInUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    scope: "https://www.googleapis.com/auth/drive.file",
    grant: { kind: "token" },
    async read(token) {
      const query = new URLSearchParams({
        q: `appProperties has { key='${DRIVE_MARK.key}' and value='${DRIVE_MARK.value}' } and trashed = false`,
        orderBy: "modifiedTime desc",
        pageSize: "1",
        fields: "files(id,version)",
      });
      const list = (await (await driveCall(`${DRIVE}?${query}`, token)).json()) as {
        files?: { id: string; version: string }[];
      };
      const file = list.files?.[0];
      if (!file) return null;
      const content = await driveCall(`${DRIVE}/${encodeURIComponent(file.id)}?alt=media`, token);
      return { text: await content.text(), id: file.id, version: file.version };
    },
    async write(token, text, previous) {
      if (previous?.id) {
        const id = encodeURIComponent(previous.id);
        // Drive has no "only if unchanged", so look again right before writing.
        const now = (await (await driveCall(`${DRIVE}/${id}?fields=version`, token)).json()) as {
          version?: string;
        };
        if (now.version !== previous.version) throw new StoreError("conflict");
        await driveCall(`${DRIVE_UPLOAD}/${id}?uploadType=media&fields=id`, token, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: text,
        });
        return;
      }
      const boundary = `labels-${crypto.randomUUID()}`;
      const about = JSON.stringify({
        name: SHARED_FILE_NAME,
        mimeType: "application/json",
        appProperties: { [DRIVE_MARK.key]: DRIVE_MARK.value },
      });
      const part = (body: string) =>
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n`;
      await driveCall(`${DRIVE_UPLOAD}?uploadType=multipart&fields=id`, token, {
        method: "POST",
        headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
        body: `${part(about)}${part(text)}--${boundary}--`,
      });
    },
  };
}

const DROPBOX_CONTENT = "https://content.dropboxapi.com/2/files";
/** In the app's own folder, Apps/<app name>, which is all it can see. */
const DROPBOX_PATH = `/${SHARED_FILE_NAME}`;

/** Dropbox answers 409 for every refusal of a file, and says which in the body. */
async function dropboxProblem(response: Response): Promise<StoreProblem | "missing"> {
  const body = await response.text().catch(() => "");
  if (response.status !== 409) return "refused";
  if (body.includes("not_found")) return "missing";
  if (body.includes("insufficient_space")) return "full";
  return body.includes("conflict") ? "conflict" : "refused";
}

function dropbox(clientId: string): CloudService {
  return {
    id: "dropbox",
    name: "Dropbox",
    clientId,
    signInUrl: "https://www.dropbox.com/oauth2/authorize",
    scope: "files.content.read files.content.write",
    grant: { kind: "code", tokenUrl: "https://api.dropboxapi.com/oauth2/token" },
    async read(token) {
      const response = await call(`${DROPBOX_CONTENT}/download`, token, {
        method: "POST",
        headers: { "Dropbox-API-Arg": JSON.stringify({ path: DROPBOX_PATH }) },
      });
      if (!response.ok) {
        const problem = await dropboxProblem(response);
        if (problem === "missing") return null;
        throw new StoreError(problem);
      }
      const about = JSON.parse(response.headers.get("Dropbox-API-Result") ?? "{}") as {
        rev?: string;
      };
      // Without it the file can't be replaced safely.
      if (!about.rev) throw new StoreError("refused");
      return { text: await response.text(), version: about.rev };
    },
    async write(token, text, previous) {
      const response = await call(`${DROPBOX_CONTENT}/upload`, token, {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "Dropbox-API-Arg": JSON.stringify({
            path: DROPBOX_PATH,
            mode: previous ? { ".tag": "update", update: previous.version } : "add",
            autorename: false,
            strict_conflict: true,
            mute: true,
          }),
        },
        body: text,
      });
      if (response.ok) return;
      const problem = await dropboxProblem(response);
      throw new StoreError(problem === "missing" ? "conflict" : problem);
    },
  };
}

/** The services this build offers, in the order they are shown. */
export function cloudServices(config: CloudConfig): CloudService[] {
  return [
    ...(config.google ? [googleDrive(config.google)] : []),
    ...(config.dropbox ? [dropbox(config.dropbox)] : []),
  ];
}

export const CLOUD_SERVICES: readonly CloudService[] = cloudServices(__CLOUD__);
