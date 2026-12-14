/// <reference types="node" />
/**
 * The command line: `node cli/label.mjs <command> ...`. Each command is one of
 * the tools in tools.ts; `mcp` serves the same tools to an agent over stdio.
 * Writes files only; never prints to a printer or opens a connection.
 */

import {
  makeLabelLink,
  RENDER_FORMATS,
  renderLabel,
  ToolError,
  validateLabel,
  type LabelInput,
  type RenderFormat,
} from "./tools.ts";

export const USAGE = `No BS Labels command-line tool. Writes files; never prints.

usage:
  node cli/label.mjs validate <label.json|-> [--data FILE]
  node cli/label.mjs render <label.json|-> --format FORMAT --out FILE
                     [--data FILE] [--record N] [--dpi 203|300] [--force]
  node cli/label.mjs link <label.json|-> [--data FILE] [--origin URL] [--plain]
  node cli/label.mjs mcp

  FORMAT  ${RENDER_FORMATS.join(", ")}
  --data  merge data: .csv, .xlsx, .xlsm or .ods; one label per row
  --record N  with --data, only row N (1 = the first)
  --dpi   the printer's resolution; the label is converted to it as the
          editor does (default: the label's own dpi)
  --force  replace --out if it exists
  --origin  the copy of the app a link opens (default https://nobslabels.com)
  --plain  an uncompressed link
  mcp     an MCP server on stdin/stdout with the same tools

validate prints JSON and exits 1 if the label has errors.
`;

interface Parsed {
  command: string | undefined;
  file: string | undefined;
  flags: Map<string, string | true>;
}

const VALUED = new Set(["--data", "--format", "--out", "--record", "--origin", "--dpi"]);
const BOOLEAN = new Set(["--force", "--plain"]);

function parse(args: readonly string[]): Parsed {
  const flags = new Map<string, string | true>();
  const positional: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (VALUED.has(arg)) {
      const value = args[++i];
      if (value === undefined) throw new ToolError(`${arg} needs a value.`);
      flags.set(arg, value);
    } else if (BOOLEAN.has(arg)) flags.set(arg, true);
    else if (arg.startsWith("--") && arg !== "-") throw new ToolError(`Unknown option ${arg}.`);
    else positional.push(arg);
  }
  if (positional.length > 2) throw new ToolError(`Unexpected argument ${positional[2]}.`);
  return { command: positional[0], file: positional[1], flags };
}

function input(parsed: Parsed): LabelInput {
  if (parsed.file === undefined) throw new ToolError("Give a label file, or - for stdin.");
  const data = parsed.flags.get("--data");
  return {
    labelFile: parsed.file,
    ...(typeof data === "string" ? { dataFile: data } : {}),
  };
}

/** Runs the command line; resolves to the exit code. */
export async function main(args: readonly string[]): Promise<number> {
  try {
    const parsed = parse(args);
    switch (parsed.command) {
      case "validate": {
        const result = await validateLabel(input(parsed));
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        return result.ok ? 0 : 1;
      }
      case "render": {
        const format = parsed.flags.get("--format");
        const out = parsed.flags.get("--out");
        if (typeof format !== "string") throw new ToolError("render needs --format.");
        if (typeof out !== "string") throw new ToolError("render needs --out FILE.");
        const record = parsed.flags.get("--record");
        const dpi = parsed.flags.get("--dpi");
        const result = await renderLabel({
          ...input(parsed),
          format: format as RenderFormat,
          outFile: out,
          overwrite: parsed.flags.has("--force"),
          ...(typeof record === "string" ? { record: Number(record) } : {}),
          ...(typeof dpi === "string" ? { dpi: Number(dpi) } : {}),
        });
        process.stdout.write(
          `${result.file} (${result.format}, ${result.labels} label${result.labels === 1 ? "" : "s"}, ${result.bytes} bytes)\n`,
        );
        return 0;
      }
      case "link": {
        const origin = parsed.flags.get("--origin");
        const result = await makeLabelLink({
          ...input(parsed),
          ...(typeof origin === "string" ? { origin } : {}),
          plain: parsed.flags.has("--plain"),
        });
        process.stdout.write(`${result.link}\n`);
        return 0;
      }
      case "mcp": {
        const { serveStdio } = await import("./mcp.ts");
        await serveStdio(process.stdin, process.stdout);
        return 0;
      }
      case undefined:
      case "help":
      case "-h":
        process.stdout.write(USAGE);
        return parsed.command === undefined ? 1 : 0;
      default:
        throw new ToolError(`Unknown command ${parsed.command}. Try: node cli/label.mjs help`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`label: ${message}\n`);
    return 1;
  }
}
