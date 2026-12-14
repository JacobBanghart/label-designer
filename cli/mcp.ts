/// <reference types="node" />
/**
 * A Model Context Protocol server on stdin/stdout, for an agent running on
 * the person's own machine: `node cli/label.mjs mcp`. It offers the tools in
 * tools.ts, plus the label schema.
 *
 * Hand-written JSON-RPC 2.0, one message per line, which is all the stdio
 * transport is: initialize, ping, tools/list and tools/call. The official SDK
 * would add a dependency (and its own) for about this much code.
 *
 * It only writes files. There is no print tool and nothing here opens a
 * network connection; sending a file to a printer stays the person's call.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import {
  makeLabelLink,
  RENDER_FORMATS,
  renderLabel,
  ToolError,
  validateLabel,
  type LinkInput,
  type RenderInput,
} from "./tools.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = "0.1.0";
/** Newest first; the client's choice is used when it is one of these. */
const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const LABEL_PROPERTIES = {
  label: {
    type: ["object", "string"],
    description:
      "The label document (see get_label_schema), as an object or JSON text. Or give labelFile.",
  },
  labelFile: { type: "string", description: "Path to a label .json file, instead of label." },
  csv: {
    type: "string",
    description:
      "Optional merge data as CSV: a header row of column names, then one row per label. Elements bind to columns with `binding`.",
  },
  dataFile: {
    type: "string",
    description: "Optional merge data file instead of csv: .csv, .xlsx, .xlsm or .ods.",
  },
} as const;

interface McpTool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: Record<string, boolean>;
  run(args: Record<string, unknown>): Promise<unknown>;
}

export const MCP_TOOLS: readonly McpTool[] = [
  {
    name: "get_label_schema",
    title: "Get the label schema",
    description:
      "The JSON Schema for No BS Labels label documents, with the rules that matter: positions and sizes are printer dots at the label's dpi (a 4x6 at 203 DPI is 812 x 1218), elements are drawn in order, check digits are verified not added.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async run() {
      return {
        ok: true,
        schema: JSON.parse(
          readFileSync(join(ROOT, "public/schema/label-document.v1.json"), "utf8"),
        ) as unknown,
        guide: "https://github.com/JacobBanghart/label-designer/blob/main/docs/agents.md",
      };
    },
  },
  {
    name: "validate_label",
    title: "Validate a label",
    description:
      "Check a label document (and optional merge data) the way the editor does: the import check, the published schema, every barcode for every record, and elements off the label. Returns errors and warnings.",
    inputSchema: { type: "object", properties: { ...LABEL_PROPERTIES } },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: (args) => validateLabel(args),
  },
  {
    name: "render_label",
    title: "Render a label to a file",
    description: `Render a label to a file on this machine, exactly as the editor would print it: ${RENDER_FORMATS.join(", ")}. png is 1-bit at printer resolution; pdf is a page the size of the label; zpl, tspl and escpos are printer command files. With merge data, one label per row in one file (png: a .zip of PNGs), or set record for one. Refuses if any barcode would print as nothing. Never prints and never overwrites unless overwrite is true.`,
    inputSchema: {
      type: "object",
      properties: {
        ...LABEL_PROPERTIES,
        format: { enum: [...RENDER_FORMATS] },
        outFile: {
          type: "string",
          description: "Path to write, relative to the server's working directory.",
        },
        overwrite: { type: "boolean", description: "Replace outFile if it exists." },
        record: {
          type: "integer",
          minimum: 1,
          description: "With merge data, only this row (1 = the first).",
        },
        dpi: {
          enum: [203, 300],
          description:
            "The printer's resolution. The label is converted to it as the editor does; default the label's own dpi.",
        },
      },
      required: ["format", "outFile"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    run: (args) => renderLabel(args as unknown as RenderInput),
  },
  {
    name: "make_label_link",
    title: "Make a label link",
    description:
      "A link that opens the label (and its merge data) in the No BS Labels editor in the person's browser, where they check it and press Print. Nothing is uploaded: the label travels in the part after #.",
    inputSchema: {
      type: "object",
      properties: {
        ...LABEL_PROPERTIES,
        origin: {
          type: "string",
          description: "The copy of the app to open; default https://nobslabels.com.",
        },
        plain: { type: "boolean", description: "Uncompressed (longer) link." },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: (args) => makeLabelLink(args as LinkInput),
  },
];

type Id = string | number | null;

interface Request {
  jsonrpc: "2.0";
  id?: Id;
  method: string;
  params?: Record<string, unknown>;
}

function reply(id: Id, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}

function error(id: Id, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

/** The response to one message, or null for a notification. */
export async function handleMessage(message: unknown): Promise<object | null> {
  if (typeof message !== "object" || message === null || Array.isArray(message)) {
    return error(null, -32600, "Invalid request");
  }
  const request = message as Partial<Request>;
  const id = request.id ?? null;
  const isNotification = !("id" in request);
  if (request.jsonrpc !== "2.0" || typeof request.method !== "string") {
    return isNotification ? null : error(id, -32600, "Invalid request");
  }
  const params = (request.params ?? {}) as Record<string, unknown>;

  switch (request.method) {
    case "initialize": {
      const asked = params.protocolVersion;
      const protocolVersion =
        typeof asked === "string" && PROTOCOL_VERSIONS.includes(asked)
          ? asked
          : PROTOCOL_VERSIONS[0];
      return reply(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "nobs-labels", title: "No BS Labels", version: VERSION },
        instructions:
          "Make thermal printer labels: write a label document (get_label_schema), check it with validate_label, then render_label to a file or make_label_link for the person to open, check and print. These tools never print.",
      });
    }
    case "ping":
      return reply(id, {});
    case "tools/list":
      return reply(id, {
        tools: MCP_TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({
          name,
          title,
          description,
          inputSchema,
          annotations,
        })),
      });
    case "tools/call": {
      const tool = MCP_TOOLS.find((candidate) => candidate.name === params.name);
      if (!tool) return error(id, -32602, `Unknown tool: ${String(params.name)}`);
      const args =
        typeof params.arguments === "object" && params.arguments !== null
          ? (params.arguments as Record<string, unknown>)
          : {};
      try {
        const result = (await tool.run(args)) as Record<string, unknown>;
        // A label with errors is a finding (ok: false), not a failed call.
        return reply(id, {
          content: [{ type: "text", text: JSON.stringify(result) }],
          structuredContent: result,
          isError: false,
        });
      } catch (thrown) {
        const text =
          thrown instanceof ToolError
            ? thrown.message
            : `Unexpected error: ${thrown instanceof Error ? thrown.message : String(thrown)}`;
        return reply(id, { content: [{ type: "text", text }], isError: true });
      }
    }
    default:
      if (isNotification) return null;
      return error(id, -32601, `Method not found: ${request.method}`);
  }
}

/** Serves MCP over a stream pair until the input ends. */
export async function serveStdio(
  input: NodeJS.ReadableStream,
  output: NodeJS.WritableStream,
): Promise<void> {
  const lines = createInterface({ input, crlfDelay: Infinity });
  for await (const line of lines) {
    if (line.trim() === "") continue;
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      output.write(`${JSON.stringify(error(null, -32700, "Parse error"))}\n`);
      continue;
    }
    const response = await handleMessage(message);
    if (response) output.write(`${JSON.stringify(response)}\n`);
  }
}
