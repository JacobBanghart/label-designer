/**
 * docs/telemetry.md lists every printer stats event and field for people;
 * src/site/telemetryEvents.ts is the list the code enforces. They must say
 * the same thing.
 */

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vite-plus/test";

import { PRINT_ERROR_CODES } from "./core/printErrors.ts";
import {
  COMMON,
  EVENT_NAMES,
  EVENTS,
  EXCEPTION,
  EXCEPTION_EVENT,
  type FieldSpec,
} from "./site/telemetryEvents.ts";

const doc = readFileSync("docs/telemetry.md", "utf8");

/** The section under a "### " heading, up to the next heading. */
function section(heading: string): string {
  const start = doc.indexOf(`\n### ${heading}\n`);
  expect(start, heading).toBeGreaterThan(-1);
  const rest = doc.slice(start + heading.length + 6);
  const end = rest.search(/\n#{2,3} /);
  return end === -1 ? rest : rest.slice(0, end);
}

/** A table's rows, keyed by the first column's `code`. */
function rows(text: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const line of text.split("\n")) {
    const match = /^\|\s*`([^`]+)`\s*\|(.*)$/.exec(line);
    if (match) found.set(match[1]!, match[2]!);
  }
  return found;
}

function expectDocumented(heading: string, fields: Record<string, FieldSpec>) {
  const table = rows(section(heading));
  expect([...table.keys()].sort(), heading).toEqual(Object.keys(fields).sort());
  for (const [key, spec] of Object.entries(fields)) {
    const row = table.get(key)!;
    if (spec.kind === "enum" && key !== "stock" && key !== "error_code") {
      for (const value of spec.values) expect(row, `${heading} ${key}`).toContain(`\`${value}\``);
    }
    if (spec.kind === "int") {
      expect(row, `${heading} ${key}`).toContain(`${spec.min} to ${spec.max}`);
    }
  }
}

describe("docs/telemetry.md", () => {
  it("documents exactly the events and fields on the allowlist", () => {
    const headings = [...doc.matchAll(/^### `([^`]+)`$/gm)].map((m) => m[1]);
    expect(headings).toEqual([...EVENT_NAMES, EXCEPTION_EVENT]);
    for (const event of EVENT_NAMES) expectDocumented(`\`${event}\``, EVENTS[event]);
    expectDocumented("Sent with every event", COMMON);
  });

  it("documents every field of a crash report", () => {
    const table = rows(section("`$exception`"));
    expect([...table.keys()].sort()).toEqual(
      [
        "$exception_list",
        ...Object.keys(EXCEPTION.properties),
        "type",
        "value",
        "mechanism.type",
        "mechanism.handled",
        "mechanism.synthetic",
        "stacktrace.type",
        "platform",
        "filename",
        "function",
        "lineno",
        "colno",
        "in_app",
        "chunk_id",
      ].sort(),
    );
    for (const value of EXCEPTION.mechanism.values) {
      expect(table.get("mechanism.type")).toContain(`\`${value}\``);
    }
    for (const key of ["transport", "language"] as const) {
      for (const value of EXCEPTION.properties[key].values) {
        expect(table.get(key), key).toContain(`\`${value}\``);
      }
    }
    expect(table.get("value")).toContain("`message not sent`");
    expect(table.get("lineno")).toContain(`${EXCEPTION.lineno.min} to ${EXCEPTION.lineno.max}`);
    expect(table.get("colno")).toContain(`${EXCEPTION.colno.min} to ${EXCEPTION.colno.max}`);
    expect(section("`$exception`")).toContain(`at most ${EXCEPTION.maxFrames}`);
  });

  it("lists every error code", () => {
    const start = doc.indexOf("\n## Error codes\n");
    const table = rows(doc.slice(start, doc.indexOf("\n## ", start + 1)));
    expect([...table.keys()]).toEqual([...PRINT_ERROR_CODES]);
  });
});
