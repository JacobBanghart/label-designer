/**
 * The command-line tool and its MCP server, run as a person or an agent runs
 * them: `node cli/label.mjs ...` in a child process, so these also cover the
 * plain-Node loading (cli/hooks.mjs) that Vite would otherwise hide.
 */

import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vite-plus/test";

import orderExample from "../examples/order-label.json?raw";
import priceCsv from "../examples/price-tags.csv?raw";
import { DEFAULT_ZPL_SETTINGS } from "../src/core/zpl.ts";
import { zplFile } from "../src/editor/exporters.ts";
import { parseLabelFile } from "../src/storage/local.ts";
import { decodeLabelLink } from "../src/storage/labelLink.ts";
import { nodeRasterizer } from "./tools.ts";

const dir = mkdtempSync(join(tmpdir(), "label-cli-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function cli(...args: string[]) {
  return spawnSync("node", ["cli/label.mjs", ...args], { encoding: "utf8" });
}

function file(name: string, content: string): string {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
}

const order = JSON.parse(orderExample) as { elements: Record<string, unknown>[] };
const ascii = (bytes: Buffer, n = 8) => bytes.subarray(0, n).toString("latin1");

describe("validate", () => {
  it("passes the examples, with their data, as CSV or a spreadsheet", () => {
    for (const args of [
      ["examples/order-label.json"],
      ["examples/price-tag-2x1.json", "--data", "examples/price-tags.csv"],
      ["examples/price-tag-2x1.json", "--data", "src/editor/spreadsheet/fixtures/products.xlsx"],
    ]) {
      const out = cli("validate", ...args);
      expect(out.status, out.stdout + out.stderr).toBe(0);
      expect(JSON.parse(out.stdout)).toMatchObject({ ok: true, errors: [] });
    }
  });

  it("names schema problems, bad barcodes, missing columns and off-label elements", () => {
    const label = file(
      "bad.json",
      JSON.stringify({
        ...order,
        colour: "red",
        elements: [
          ...order.elements,
          {
            id: "ean",
            kind: "barcode",
            x: 900,
            y: 10,
            widthPx: 400,
            heightPx: 200,
            rotation: 0,
            symbology: "ean13",
            value: "4006381333932",
            ecc: "M",
            showText: true,
          },
        ],
      }),
    );
    const out = cli("validate", label);
    expect(out.status).toBe(1);
    const result = JSON.parse(out.stdout) as { errors: string[]; warnings: string[] };
    expect(result.errors.join("\n")).toMatch(/schema: \$: unexpected property colour/);
    expect(result.errors.join("\n")).toMatch(/element ean: .*check digit/);
    expect(result.warnings.join("\n")).toMatch(/element ean is partly or wholly off the label/);

    const data = file("data.csv", "title\nMug\n");
    const tag = cli("validate", "examples/price-tag-2x1.json", "--data", data);
    expect(JSON.parse(tag.stdout).warnings.join("\n")).toMatch(/no column "price"/);
  });

  it("refuses what the editor's import refuses, saying why", () => {
    const out = cli("validate", file("x.json", '{"name":"x"}'));
    expect(out.status).toBe(1);
    expect(out.stderr).toMatch(/Not a label the app can open: .*"elements"/);
  });

  it("reads the label from stdin", () => {
    const out = spawnSync("node", ["cli/label.mjs", "validate", "-"], {
      input: orderExample,
      encoding: "utf8",
    });
    expect(out.status, out.stderr).toBe(0);
  });
});

describe("render", () => {
  it.each([
    ["png", "\x89PNG"],
    ["pdf", "%PDF"],
    ["zpl", "~SD"],
    ["tspl", "SIZE "],
    ["escpos", "\x1b@"],
  ])("writes %s", (format, magic) => {
    const out = join(dir, `order.${format}`);
    const run = cli("render", "examples/order-label.json", "--format", format, "--out", out);
    expect(run.status, run.stderr).toBe(0);
    expect(ascii(readFileSync(out), magic.length)).toBe(magic);
  });

  it("writes the same ZPL as the editor's export", async () => {
    const out = join(dir, "same.zpl");
    expect(cli("render", "examples/order-label.json", "--format", "zpl", "--out", out).status).toBe(
      0,
    );
    const parsed = parseLabelFile(orderExample);
    if (!parsed.ok) throw new Error(parsed.reason);
    const app = await zplFile(parsed.doc, DEFAULT_ZPL_SETTINGS, nodeRasterizer());
    expect(new Uint8Array(readFileSync(out))).toEqual(app);
  });

  it("renders one label per record of merge data, or the one asked for", () => {
    const args = ["examples/price-tag-2x1.json", "--data", "examples/price-tags.csv"];
    const rows = priceCsv.trim().split("\n").length - 1;
    const zpl = join(dir, "tags.zpl");
    expect(cli("render", ...args, "--format", "zpl", "--out", zpl).status).toBe(0);
    expect(readFileSync(zpl, "latin1").match(/\^XA/g)).toHaveLength(rows);
    const tspl = join(dir, "tags.tspl");
    expect(cli("render", ...args, "--format", "tspl", "--out", tspl).status).toBe(0);
    expect(readFileSync(tspl, "latin1").match(/\nPRINT 1,1\n/g)).toHaveLength(rows);
    const zip = join(dir, "tags.zip");
    expect(cli("render", ...args, "--format", "png", "--out", zip).status).toBe(0);
    expect(ascii(readFileSync(zip), 2)).toBe("PK");
    const one = join(dir, "tag-2.png");
    const run = cli("render", ...args, "--record", "2", "--format", "png", "--out", one);
    expect(run.stdout).toMatch(/1 label,/);

    const png = cli("render", ...args, "--format", "png", "--out", join(dir, "tags.png"));
    expect(png.status).toBe(1);
    expect(png.stderr).toMatch(/\.zip/);
  });

  it("converts the label to a 300 DPI printer's resolution with --dpi", () => {
    const out = join(dir, "order-300.png");
    const run = cli(
      "render",
      "examples/order-label.json",
      "--format",
      "png",
      "--out",
      out,
      "--dpi",
      "300",
    );
    expect(run.status, run.stderr).toBe(0);
    // A 4x6 at 300 DPI is 1200 x 1800; PNG keeps width and height at bytes 16-23.
    const png = readFileSync(out);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 1800]);
    expect(
      cli(
        "render",
        "examples/order-label.json",
        "--format",
        "png",
        "--out",
        join(dir, "x.png"),
        "--dpi",
        "600",
      ).stderr,
    ).toMatch(/"dpi" must be one of: 203, 300/);
  });

  it("never overwrites a file unless told to", () => {
    const out = file("taken.png", "mine");
    const run = cli("render", "examples/order-label.json", "--format", "png", "--out", out);
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/already exists/);
    expect(readFileSync(out, "utf8")).toBe("mine");
    expect(
      cli("render", "examples/order-label.json", "--format", "png", "--out", out, "--force").status,
    ).toBe(0);
    expect(ascii(readFileSync(out), 4)).toBe("\x89PNG");
  });

  it("writes nothing when a record's barcode would print as nothing", () => {
    const data = file("bad.csv", "name,price,sku\nMug,$9,SKU-1\nTowel,$14,ÄÖÜ-\u0001\n");
    const out = join(dir, "never.zpl");
    const run = cli(
      "render",
      "examples/price-tag-2x1.json",
      "--data",
      data,
      "--format",
      "zpl",
      "--out",
      out,
    );
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/Record 2, element/);
    expect(() => readFileSync(out)).toThrow();
  });
});

describe("images", () => {
  it("are only decoded from data: URIs, never fetched or read from a path", async () => {
    const { decodeImage } = nodeRasterizer();
    await expect(decodeImage!("http://127.0.0.1:9/x.png")).rejects.toThrow(/only data:/);
    await expect(decodeImage!("/etc/hostname")).rejects.toThrow(/only data:/);
    const label = file(
      "remote.json",
      JSON.stringify({
        ...order,
        elements: [
          {
            id: "logo",
            kind: "image",
            x: 0,
            y: 0,
            widthPx: 100,
            heightPx: 100,
            rotation: 0,
            src: "http://127.0.0.1:9/logo.png",
            halftone: "threshold",
            threshold: 128,
          },
        ],
      }),
    );
    expect(JSON.parse(cli("validate", label).stdout).errors.join("\n")).toMatch(
      /images must be data: URIs/,
    );
  });
});

describe("link", () => {
  it("makes a link the editor opens, with its data", async () => {
    const out = cli(
      "link",
      "examples/price-tag-2x1.json",
      "--data",
      "examples/price-tags.csv",
      "--origin",
      "https://labels.example.com",
    );
    expect(out.status, out.stderr).toBe(0);
    const url = new URL(out.stdout.trim());
    expect(url.origin + url.pathname).toBe("https://labels.example.com/app");
    expect(await decodeLabelLink(url.hash)).toMatchObject({ ok: true, csv: priceCsv });
  });

  it("turns a spreadsheet into CSV for the link", async () => {
    const out = cli(
      "link",
      "examples/order-label.json",
      "--data",
      "src/editor/spreadsheet/fixtures/products.xlsx",
    );
    const result = await decodeLabelLink(new URL(out.stdout.trim()).hash);
    expect(result?.ok && result.csv?.split("\n")[0]).toMatch(/^SKU,Name,Price/);
  });
});

describe("the MCP server", () => {
  /** Sends `messages` to `node cli/label.mjs mcp` and collects its replies. */
  async function session(messages: readonly unknown[]): Promise<Record<string, any>[]> {
    const child = spawn("node", ["cli/label.mjs", "mcp"], { cwd: process.cwd() });
    let out = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => (out += chunk));
    for (const message of messages) {
      child.stdin.write(`${typeof message === "string" ? message : JSON.stringify(message)}\n`);
    }
    child.stdin.end();
    await new Promise((resolve) => child.on("close", resolve));
    return out
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Record<string, any>);
  }

  const call = (id: number, name: string, args: unknown) => ({
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: { name, arguments: args },
  });

  it("initializes, lists its tools, and has no print tool", async () => {
    const [init, list] = await session([
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t" } },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
    ]);
    expect(init!.result).toMatchObject({
      protocolVersion: "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "nobs-labels" },
    });
    const names = (list!.result.tools as { name: string }[]).map((tool) => tool.name);
    expect(names).toEqual([
      "get_label_schema",
      "validate_label",
      "render_label",
      "make_label_link",
    ]);
    expect(names.join(" ")).not.toMatch(/print/);
  });

  it("validates, renders and links, with the label given inline", async () => {
    const out = join(dir, "mcp.zpl");
    const label = JSON.parse(orderExample) as unknown;
    const [validated, rendered, linked, schema] = await session([
      call(1, "validate_label", { label }),
      call(2, "render_label", { label, format: "zpl", outFile: out }),
      call(3, "make_label_link", { labelFile: "examples/price-tag-2x1.json", csv: priceCsv }),
      call(4, "get_label_schema", {}),
    ]);
    expect(validated!.result.structuredContent).toMatchObject({ ok: true, errors: [] });
    expect(rendered!.result).toMatchObject({ isError: false, structuredContent: { file: out } });
    expect(readFileSync(out, "latin1")).toContain("^XA");
    const link = linked!.result.structuredContent.link as string;
    expect(await decodeLabelLink(new URL(link).hash)).toMatchObject({ ok: true, csv: priceCsv });
    expect(schema!.result.structuredContent.schema.$id).toMatch(/label-document\.v1\.json$/);
  });

  it("reports a refusal as a tool error and bad messages as JSON-RPC errors", async () => {
    const [refused, unknownTool, unknownMethod, garbled] = await session([
      call(1, "render_label", { label: { name: "x" }, format: "png", outFile: join(dir, "n.png") }),
      call(2, "print_label", {}),
      { jsonrpc: "2.0", id: 3, method: "resources/list" },
      "{not json",
    ]);
    expect(refused!.result.isError).toBe(true);
    expect(refused!.result.content[0].text).toMatch(/Not a label the app can open/);
    expect(unknownTool!.error.code).toBe(-32602);
    expect(unknownMethod!.error.code).toBe(-32601);
    expect(garbled!.error.code).toBe(-32700);
  });
});
