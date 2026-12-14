import { spawnSync } from "node:child_process";
import { deflateRawSync } from "node:zlib";

import { describe, expect, it } from "vite-plus/test";

import orderExample from "../../examples/order-label.json?raw";
import {
  COMPRESSED_PREFIX,
  decodeLabelPayload,
  encodeLabelPayload,
  labelLinkPayload,
  MAX_LINK_JSON_BYTES,
  withoutLabelLink,
} from "./labelLink.ts";
import { parseLabelFile } from "./local.ts";

async function decoded(payload: string): Promise<string> {
  const result = await decodeLabelPayload(payload);
  if (!result.ok) throw new Error(`expected JSON, got ${result.problem}`);
  return result.json;
}

async function problem(payload: string): Promise<string> {
  const result = await decodeLabelPayload(payload);
  if (result.ok) throw new Error("expected a refusal");
  return result.problem;
}

describe("label link fragments", () => {
  it("finds the payload in #label=...", () => {
    expect(labelLinkPayload("#label=abc")).toBe("abc");
    expect(labelLinkPayload("label=z.abc")).toBe("z.abc");
    expect(labelLinkPayload("#other=1&label=abc")).toBe("abc");
  });

  it("ignores fragments that are not label links", () => {
    expect(labelLinkPayload("")).toBeNull();
    expect(labelLinkPayload("#")).toBeNull();
    expect(labelLinkPayload("#labels=abc")).toBeNull();
  });

  it("removes the label parameter and keeps any other", () => {
    expect(withoutLabelLink("#label=abc")).toBe("");
    expect(withoutLabelLink("#label=abc&x=1")).toBe("#x=1");
    expect(withoutLabelLink("")).toBe("");
  });
});

describe("label link payloads", () => {
  it("round-trips a design, compressed and plain", async () => {
    for (const compress of [true, false]) {
      const payload = await encodeLabelPayload(orderExample, compress);
      expect(payload.startsWith(COMPRESSED_PREFIX)).toBe(compress);
      expect(payload).toMatch(/^(z\.)?[A-Za-z0-9_-]+$/);
      expect(await decoded(payload)).toBe(orderExample);
    }
  });

  it("compresses: the 4x6 example's link is a fraction of its JSON", async () => {
    const payload = await encodeLabelPayload(orderExample);
    expect(payload.length).toBeLessThan(orderExample.length / 2);
  });

  it("reads what Node's zlib and Buffer write (the format, not just this code)", async () => {
    const plain = Buffer.from(orderExample).toString("base64url");
    const zipped = COMPRESSED_PREFIX + deflateRawSync(orderExample).toString("base64url");
    expect(await decoded(plain)).toBe(orderExample);
    expect(await decoded(zipped)).toBe(orderExample);
  });

  it("accepts standard padding", async () => {
    const json = '{"a":1}';
    const padded = Buffer.from(json).toString("base64").replace(/\+/g, "-").replace(/\//g, "_");
    expect(padded.endsWith("=")).toBe(true);
    expect(await decoded(padded)).toBe(json);
  });

  it("keeps non-ASCII text intact", async () => {
    const json = JSON.stringify({ name: "Größe 日本語 ✓" });
    expect(await decoded(await encodeLabelPayload(json))).toBe(json);
    expect(await decoded(await encodeLabelPayload(json, false))).toBe(json);
  });

  it("calls empty, cut-short and garbled payloads damaged", async () => {
    const zipped = await encodeLabelPayload(orderExample);
    expect(await problem("")).toBe("damaged");
    expect(await problem(COMPRESSED_PREFIX)).toBe("damaged");
    expect(await problem("not base64!")).toBe("damaged");
    expect(await problem("a")).toBe("damaged");
    expect(await problem(zipped.slice(0, zipped.length / 2))).toBe("damaged");
    expect(await problem(`${COMPRESSED_PREFIX}AAAA`)).toBe("damaged");
    // Bytes that are not UTF-8.
    expect(await problem(Buffer.from([0xff, 0xfe, 0xfd]).toString("base64url"))).toBe("damaged");
  });

  it("refuses JSON over the cap, plain or compressed", async () => {
    const big = JSON.stringify({ pad: "x".repeat(MAX_LINK_JSON_BYTES) });
    expect(await problem(Buffer.from(big).toString("base64url"))).toBe("tooLarge");
    expect(await problem(COMPRESSED_PREFIX + deflateRawSync(big).toString("base64url"))).toBe(
      "tooLarge",
    );
    await expect(encodeLabelPayload(big)).rejects.toThrow(RangeError);
  });

  it("stops inflating a small link that expands enormously", async () => {
    // 100 MB of zeros compresses to about 100 KB.
    const bomb = deflateRawSync(Buffer.alloc(100 * 1024 * 1024));
    expect(await problem(COMPRESSED_PREFIX + bomb.toString("base64url"))).toBe("tooLarge");
  });

  it("refuses an overlong payload without decoding it", async () => {
    expect(await problem("A".repeat(400_000))).toBe("tooLarge");
  });

  it("accepts JSON exactly at the cap", async () => {
    const at = JSON.stringify({ pad: "x".repeat(MAX_LINK_JSON_BYTES - 10) });
    expect(new TextEncoder().encode(at).length).toBe(MAX_LINK_JSON_BYTES);
    expect(await decoded(await encodeLabelPayload(at))).toBe(at);
    expect(await decoded(await encodeLabelPayload(at, false))).toBe(at);
  });
});

describe("a label link's design goes through the import check", () => {
  it("opens the example", async () => {
    const result = parseLabelFile(await decoded(await encodeLabelPayload(orderExample)));
    expect(result.ok && result.doc.name).toBe("Harbor Card Co. order");
  });

  it("refuses JSON that is not a design, with the import's reason", async () => {
    const result = parseLabelFile(await decoded(await encodeLabelPayload('{"name":"x"}')));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toMatch(/no "elements" list/);
  });
});

/* scripts/label-link.mjs is how docs/agents.md says to make a link. */
describe("scripts/label-link.mjs", () => {
  function run(...args: string[]): { status: number | null; stdout: string; stderr: string } {
    return spawnSync("node", ["scripts/label-link.mjs", ...args], { encoding: "utf8" });
  }

  it.each([[[]], [["--plain"]]])("prints a link the editor opens (%j)", async (flags) => {
    const out = run(
      "examples/order-label.json",
      "--origin",
      "https://labels.example.com",
      ...flags,
    );
    expect(out.status, out.stderr).toBe(0);
    const url = new URL(out.stdout.trim());
    expect(url.origin + url.pathname).toBe("https://labels.example.com/app");
    const json = await decoded(labelLinkPayload(url.hash)!);
    expect(JSON.parse(json)).toEqual(JSON.parse(orderExample));
  });

  it("refuses a file that is not a design", () => {
    const out = run("package.json");
    expect(out.status).toBe(1);
    expect(out.stderr).toMatch(/not a label design/);
  });
});
