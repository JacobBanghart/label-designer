import { describe, expect, it } from "vite-plus/test";

import { HOSTING_KEY, parseHosting, readStoredHosting, resolveHosting } from "./hosting.ts";

describe("parseHosting", () => {
  it("names the sponsor from the contract's exact body", () => {
    expect(parseHosting('{"sponsor":"ferrix"}')).toBe("ferrix");
    expect(parseHosting('  {"sponsor": "ferrix", "extra": 1}\n')).toBe("ferrix");
  });

  it("is no sponsor for the SPA fallback's index.html", () => {
    expect(parseHosting("<!doctype html><html><head></head></html>")).toBeNull();
  });

  it("is no sponsor for garbage, other JSON, or an unknown sponsor", () => {
    for (const body of [
      "",
      "not json",
      "{",
      "null",
      "42",
      '"ferrix"',
      '["ferrix"]',
      "{}",
      '{"sponsor":null}',
      '{"sponsor":"Ferrix"}',
      '{"sponsor":"someone-else"}',
      '{"sponsor":["ferrix"]}',
    ]) {
      expect(parseHosting(body), body).toBeNull();
    }
  });
});

function memoryStorage(initial: Record<string, string> = {}) {
  const values = { ...initial };
  return {
    values,
    getItem: (key: string) => values[key] ?? null,
    setItem: (key: string, value: string) => {
      values[key] = value;
    },
  };
}

const respond =
  (status: number, body = "") =>
  () =>
    Promise.resolve({
      ok: status >= 200 && status < 300,
      status,
      text: () => Promise.resolve(body),
    });

describe("resolveHosting", () => {
  it("shows the sponsor the server names, and remembers it", async () => {
    const storage = memoryStorage();
    const sponsor = await resolveHosting({ fetch: respond(200, '{"sponsor":"ferrix"}'), storage });
    expect(sponsor).toBe("ferrix");
    expect(storage.values[HOSTING_KEY]).toBe("ferrix");
  });

  it("asks past every cache", async () => {
    let init: RequestInit | undefined;
    await resolveHosting({
      fetch: (_url, given) => {
        init = given;
        return respond(404)();
      },
      storage: null,
    });
    expect(init?.cache).toBe("no-store");
  });

  it("forgets a sponsor when the file is gone or is the SPA fallback page", async () => {
    for (const fetch of [respond(404), respond(410), respond(200, "<!doctype html>")]) {
      const storage = memoryStorage({ [HOSTING_KEY]: "ferrix" });
      expect(await resolveHosting({ fetch, storage })).toBeNull();
      expect(storage.values[HOSTING_KEY]).toBe("none");
    }
  });

  it("keeps the last answer offline or when the host errors", async () => {
    const offline = () => Promise.reject(new TypeError("Failed to fetch"));
    const unreadable = () =>
      Promise.resolve({ ok: true, status: 200, text: () => Promise.reject(new Error("aborted")) });
    for (const fetch of [offline, unreadable, respond(500), respond(503)]) {
      const storage = memoryStorage({ [HOSTING_KEY]: "ferrix" });
      expect(await resolveHosting({ fetch, storage })).toBe("ferrix");
      expect(storage.values[HOSTING_KEY]).toBe("ferrix");
    }
  });

  it("is no sponsor offline with nothing remembered, or with storage unavailable", async () => {
    const offline = () => Promise.reject(new TypeError("Failed to fetch"));
    expect(await resolveHosting({ fetch: offline, storage: memoryStorage() })).toBeNull();
    expect(await resolveHosting({ fetch: offline, storage: null })).toBeNull();
    const throwing = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    expect(await resolveHosting({ fetch: offline, storage: throwing })).toBeNull();
    expect(
      await resolveHosting({ fetch: respond(200, '{"sponsor":"ferrix"}'), storage: throwing }),
    ).toBe("ferrix");
  });
});

describe("readStoredHosting", () => {
  it("reads only a known sponsor", () => {
    expect(readStoredHosting(memoryStorage({ [HOSTING_KEY]: "ferrix" }))).toBe("ferrix");
    expect(readStoredHosting(memoryStorage({ [HOSTING_KEY]: "none" }))).toBeNull();
    expect(readStoredHosting(memoryStorage({ [HOSTING_KEY]: "<html>" }))).toBeNull();
    expect(readStoredHosting(memoryStorage())).toBeNull();
  });
});
