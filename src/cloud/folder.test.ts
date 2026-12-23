import { describe, expect, it } from "vite-plus/test";

import { canKeepFolder, folderStore, folderVersion, mayUse, type Folder } from "./folder.ts";
import { SHARED_FILE_NAME } from "./store.ts";

const named = (name: string) => new DOMException("", name);

/** A folder on disk, as the browser hands one to a page. */
function fakeFolder(options: { permission?: PermissionState; fail?: string } = {}) {
  const disk = { file: null as { text: string; at: number } | null, gone: false, clock: 1 };
  const folder = {
    name: "Labels",
    queryPermission: async () => options.permission ?? "granted",
    requestPermission: async () => "granted",
    getFileHandle: async (name: string, { create = false } = {}) => {
      expect(name).toBe(SHARED_FILE_NAME);
      if (disk.gone || (!disk.file && !create)) throw named("NotFoundError");
      return {
        getFile: async () =>
          new File([disk.file!.text], name, { lastModified: disk.file!.at }) as File,
        createWritable: async () => {
          if (options.fail) throw named(options.fail);
          let text = "";
          return {
            write: async (part: string) => void (text += part),
            close: async () => void (disk.file = { text, at: ++disk.clock }),
          };
        },
      };
    },
  } as unknown as Folder;
  return { disk, folder };
}

describe("folderStore", () => {
  it("makes the file, reads it and replaces it", async () => {
    const { disk, folder } = fakeFolder();
    const store = folderStore(folder);
    expect(await store.read()).toBeNull();
    await store.write("one", null);
    const file = await store.read();
    expect(file?.text).toBe("one");
    await store.write("two", file);
    expect(disk.file?.text).toBe("two");
  });

  it("doesn't write over a file that changed, or appeared, since it was read", async () => {
    const { disk, folder } = fakeFolder();
    const store = folderStore(folder);
    disk.file = { text: "theirs", at: 5 };
    await expect(store.write("mine", null)).rejects.toMatchObject({ problem: "conflict" });
    const read = await store.read();
    disk.file = { text: "newer", at: 6 };
    await expect(store.write("mine", read)).rejects.toMatchObject({ problem: "conflict" });
    expect(disk.file.text).toBe("newer");
  });

  it("says why it could not write", async () => {
    for (const [fail, problem] of [
      ["NotAllowedError", "denied"],
      ["QuotaExceededError", "full"],
      ["InvalidStateError", "refused"],
    ] as const) {
      const { folder } = fakeFolder({ fail });
      await expect(folderStore(folder).write("x", null)).rejects.toMatchObject({ problem });
    }
    const { disk, folder } = fakeFolder();
    disk.gone = true;
    await expect(folderStore(folder).write("x", null)).rejects.toMatchObject({
      problem: "missing",
    });
  });

  it("tells one state of the file from the next", async () => {
    const { disk, folder } = fakeFolder();
    expect(await folderVersion(folder)).toBeNull();
    disk.file = { text: "a", at: 5 };
    const before = await folderVersion(folder);
    disk.file = { text: "b", at: 6 };
    expect(await folderVersion(folder)).not.toBe(before);
  });
});

describe("mayUse", () => {
  it("asks only when told to", async () => {
    const { folder } = fakeFolder({ permission: "prompt" });
    expect(await mayUse(folder, false)).toBe(false);
    expect(await mayUse(folder, true)).toBe(true);
  });
});

describe("canKeepFolder", () => {
  it("is for browsers with a folder picker, not on phones", () => {
    const page = { showDirectoryPicker: () => {} };
    expect(canKeepFolder(page, {})).toBe(true);
    expect(canKeepFolder(page, { userAgentData: { mobile: false } })).toBe(true);
    expect(canKeepFolder(page, { userAgentData: { mobile: true } })).toBe(false);
    expect(canKeepFolder({}, {})).toBe(false);
  });
});
