import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { cloudServices, type CloudService } from "./services.ts";
import { StoreError } from "./store.ts";

const [drive, dropbox] = cloudServices({ google: "g", dropbox: "d" }) as [
  CloudService,
  CloudService,
];

interface Call {
  url: string;
  init: RequestInit;
}

/** Answers each fetch in turn, and records what was asked. */
function answers(...responses: (Response | Error)[]): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift();
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
  return calls;
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });
const problem = (promise: Promise<unknown>) =>
  promise.then(
    () => "none",
    (error: unknown) => (error instanceof StoreError ? error.problem : "other"),
  );
const header = (call: Call, name: string) => (call.init.headers as Record<string, string>)[name];

afterEach(() => vi.unstubAllGlobals());

describe("cloudServices", () => {
  it("offers only the services the build names", () => {
    expect(cloudServices({ google: null, dropbox: null })).toEqual([]);
    expect(cloudServices({ google: null, dropbox: "d" }).map((s) => s.name)).toEqual(["Dropbox"]);
  });
});

describe("Google Drive", () => {
  it("finds its file by its mark, and reads it", async () => {
    const calls = answers(json({ files: [{ id: "f1", version: "7" }] }), new Response("{}"));
    expect(await drive.read("tok")).toEqual({ text: "{}", id: "f1", version: "7" });
    expect(new URL(calls[0]!.url).searchParams.get("q")).toContain("appProperties has");
    expect(header(calls[0]!, "Authorization")).toBe("Bearer tok");
    expect(calls[1]!.url).toContain("/f1?alt=media");
  });

  it("has no file yet", async () => {
    answers(json({ files: [] }));
    expect(await drive.read("tok")).toBeNull();
  });

  it("makes the file, marked, the first time", async () => {
    const calls = answers(json({ id: "f1" }));
    await drive.write("tok", '{"a":1}', null);
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.init.body).toContain('"appProperties":{"nobslabels":"library"}');
    expect(calls[0]!.init.body).toContain('{"a":1}');
  });

  it("replaces only the version it read", async () => {
    const file = { text: "", id: "f1", version: "7" };
    const calls = answers(json({ version: "7" }), json({ id: "f1" }));
    await drive.write("tok", "{}", file);
    expect(calls[1]!.init.method).toBe("PATCH");

    const stale = answers(json({ version: "8" }));
    expect(await problem(drive.write("tok", "{}", file))).toBe("conflict");
    expect(stale).toHaveLength(1);
  });

  it("says why it failed", async () => {
    answers(new TypeError("offline"));
    expect(await problem(drive.read("tok"))).toBe("network");
    answers(json({}, 401));
    expect(await problem(drive.read("tok"))).toBe("signIn");
    answers(json({ error: { errors: [{ reason: "storageQuotaExceeded" }] } }, 403));
    expect(await problem(drive.write("tok", "{}", null))).toBe("full");
  });
});

describe("Dropbox", () => {
  const result = { "Dropbox-API-Result": JSON.stringify({ rev: "r1" }) };
  const refusal = (summary: string) => json({ error_summary: summary }, 409);
  const mode = (call: Call) =>
    (JSON.parse(header(call, "Dropbox-API-Arg")!) as { mode: unknown }).mode;

  it("reads the file and its revision", async () => {
    answers(new Response("{}", { headers: result }));
    expect(await dropbox.read("tok")).toEqual({ text: "{}", version: "r1" });
  });

  it("has no file yet", async () => {
    answers(refusal("path/not_found/.."));
    expect(await dropbox.read("tok")).toBeNull();
  });

  it("makes the file, or replaces only the revision it read", async () => {
    const calls = answers(json({}), json({}));
    await dropbox.write("tok", "{}", null);
    await dropbox.write("tok", "{}", { text: "", version: "r1" });
    expect(mode(calls[0]!)).toBe("add");
    expect(mode(calls[1]!)).toEqual({ ".tag": "update", update: "r1" });
  });

  it("says why it failed", async () => {
    answers(refusal("path/conflict/file/.."));
    expect(await problem(dropbox.write("tok", "{}", null))).toBe("conflict");
    answers(refusal("path/insufficient_space/.."));
    expect(await problem(dropbox.write("tok", "{}", null))).toBe("full");
    answers(json({}, 500));
    expect(await problem(dropbox.read("tok"))).toBe("refused");
    answers(new Response("{}"));
    expect(await problem(dropbox.read("tok"))).toBe("refused");
  });
});
