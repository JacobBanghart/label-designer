/** A place outside this browser that holds the shared copy: a folder, or a cloud service. */

/** Why reading or writing it failed, for the message shown. */
export type StoreProblem =
  /** Not signed in, or no longer: sign in again. */
  | "signIn"
  /** The person, or the browser, said no. */
  | "denied"
  /** The file changed while it was being merged. */
  | "conflict"
  /** No space left there. */
  | "full"
  /** No answer: offline, or blocked by an extension or a network. */
  | "network"
  /** The folder isn't there any more. */
  | "missing"
  /** Anything else. */
  | "refused";

export class StoreError extends Error {
  readonly problem: StoreProblem;
  constructor(problem: StoreProblem) {
    super(problem);
    this.name = "StoreError";
    this.problem = problem;
  }
}

/** The file as it was read, with what is needed to replace exactly that version. */
export interface SharedFile {
  text: string;
  /** Google: the file's id. */
  id?: string;
  /** The version read. */
  version: string;
}

export interface SharedStore {
  /** Names what this browser remembers of its last sync there. */
  id: string;
  /** The saved file, or null when there is none yet. */
  read: () => Promise<SharedFile | null>;
  /** Replaces `previous`, or makes the file. "conflict" when it changed since. */
  write: (text: string, previous: SharedFile | null) => Promise<void>;
}

/** The file's name, wherever it is. */
export const SHARED_FILE_NAME = "No BS Labels.json";
