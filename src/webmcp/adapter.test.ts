import { describe, expect, it } from "vite-plus/test";

import { findModelContext, registerTools, type ModelContextLike } from "./adapter.ts";
import { fakeHost } from "./fakeHost.ts";
import { TOOLS } from "./tools.ts";

type Registered = Parameters<ModelContextLike["registerTool"]>[0];

/** A ModelContext as Chrome 151+ has it: a Promise back, unregistered by the signal. */
function fakeContext() {
  const tools = new Map<string, Registered>();
  const context: ModelContextLike = {
    async registerTool(tool, options) {
      if (tools.has(tool.name)) throw new DOMException("taken", "InvalidStateError");
      tools.set(tool.name, tool);
      options?.signal?.addEventListener("abort", () => tools.delete(tool.name));
    },
  };
  return { context, tools };
}

describe("finding the browser's ModelContext", () => {
  it("prefers document.modelContext and falls back to navigator.modelContext", () => {
    const current = fakeContext().context;
    const old = fakeContext().context;
    expect(findModelContext({ document: { modelContext: current }, navigator: {} })).toBe(current);
    expect(findModelContext({ document: {}, navigator: { modelContext: old } })).toBe(old);
  });

  it("finds nothing in a browser without WebMCP, or with something else by that name", () => {
    expect(findModelContext({ document: {}, navigator: {} })).toBeNull();
    expect(findModelContext({ document: { modelContext: {} } })).toBeNull();
    expect(findModelContext({})).toBeNull();
  });
});

describe("registering the tools", () => {
  it("registers every tool with its schema and a read-only hint", async () => {
    const { context, tools } = fakeContext();
    const names = await registerTools(context, fakeHost(), new AbortController().signal);
    expect(names).toEqual(TOOLS.map((tool) => tool.name));
    expect(tools.get("get_label")?.annotations).toEqual({ readOnlyHint: true });
    expect(tools.get("add_text")?.annotations).toEqual({ readOnlyHint: false });
    expect(tools.get("add_text")?.inputSchema).toBe(
      TOOLS.find((t) => t.name === "add_text")!.inputSchema,
    );
  });

  it("runs a tool for the agent and hands back JSON text", async () => {
    const { context, tools } = fakeContext();
    const host = fakeHost();
    await registerTools(context, host, new AbortController().signal);
    const out = await tools.get("add_text")!.execute({ text: "Hello" }, { signal: undefined });
    expect(JSON.parse(out)).toMatchObject({ ok: true });
    expect(host.doc().elements).toHaveLength(1);
    const bad = await tools.get("add_text")!.execute({}, undefined);
    expect(JSON.parse(bad)).toMatchObject({ ok: false, error: '"text" is required.' });
  });

  it("takes the tools away when the signal aborts", async () => {
    const { context, tools } = fakeContext();
    const controller = new AbortController();
    await registerTools(context, fakeHost(), controller.signal);
    controller.abort();
    expect(tools.size).toBe(0);
  });

  it("unregisters by name in older builds that ignore the signal", async () => {
    const tools = new Set<string>();
    const context: ModelContextLike = {
      registerTool: (tool) => void tools.add(tool.name),
      unregisterTool: (name) => void tools.delete(name),
    };
    const controller = new AbortController();
    await registerTools(context, fakeHost(), controller.signal);
    expect(tools.size).toBe(TOOLS.length);
    controller.abort();
    expect(tools.size).toBe(0);
  });

  it("skips a tool the browser refuses and registers the rest", async () => {
    const { context, tools } = fakeContext();
    await context.registerTool(
      { name: "get_label", description: "someone else's", execute: async () => "" },
      {},
    );
    const names = await registerTools(context, fakeHost(), new AbortController().signal);
    expect(names).not.toContain("get_label");
    expect(names).toHaveLength(TOOLS.length - 1);
    expect(tools.get("get_label")?.description).toBe("someone else's");
  });
});
