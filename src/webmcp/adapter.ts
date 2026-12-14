/**
 * Offers the editor's tools (tools.ts) to an AI agent in the same browser
 * through WebMCP, the page-side tool API.
 *
 * WebMCP is a W3C community group draft (webmachinelearning/webmcp) that only
 * Chrome implements, in an origin trial or behind a flag, and its shape still
 * changes every few releases: navigator.modelContext became
 * document.modelContext (Chrome 150, the old name removed in 152),
 * registerTool() started returning a Promise (151), unregisterTool() gave way
 * to an AbortSignal (148), execute() gained a second argument (153). All of
 * that is handled here and nowhere else, so following the API is a change to
 * this one file. docs/agents-investigation.md has the state as of December
 * 2026.
 *
 * This file is loaded only when the browser has the API (src/ui/useWebMcp.ts);
 * everywhere else it costs nothing.
 */

import { runTool, TOOLS, type AgentHost } from "./tools.ts";

/** The part of a WebMCP tool descriptor this app uses. */
interface ModelContextTool {
  name: string;
  title?: string;
  description: string;
  inputSchema?: object;
  annotations?: { readOnlyHint?: boolean };
  execute(input: unknown, options?: unknown): Promise<string>;
}

/** The part of the browser's ModelContext this app uses. */
export interface ModelContextLike {
  registerTool(
    tool: ModelContextTool,
    options?: { signal?: AbortSignal },
  ): void | Promise<unknown> | { unregister?: () => void };
  /** Before Chrome 148. */
  unregisterTool?(name: string): void;
}

/** The browser's ModelContext, under its current name or its old one, or null. */
export function findModelContext(
  scope: { document?: unknown; navigator?: unknown } = globalThis,
): ModelContextLike | null {
  for (const owner of [scope.document, scope.navigator]) {
    const candidate =
      typeof owner === "object" && owner !== null
        ? (owner as { modelContext?: unknown }).modelContext
        : undefined;
    if (
      typeof candidate === "object" &&
      candidate !== null &&
      typeof (candidate as ModelContextLike).registerTool === "function"
    ) {
      return candidate as ModelContextLike;
    }
  }
  return null;
}

/**
 * Registers every tool with `context`, until `signal` aborts. Resolves when
 * all are registered; a tool the browser refuses is skipped, not fatal.
 */
export async function registerTools(
  context: ModelContextLike,
  host: AgentHost,
  signal: AbortSignal,
): Promise<string[]> {
  const registered: string[] = [];
  for (const tool of TOOLS) {
    if (signal.aborted) break;
    const descriptor: ModelContextTool = {
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: { readOnlyHint: tool.readOnly },
      // The spec serialises any JSON value; Chrome's examples return strings.
      // A string works under both.
      execute: async (input) => JSON.stringify(await runTool(tool.name, input, host)),
    };
    try {
      const handle = await context.registerTool(descriptor, { signal });
      registered.push(tool.name);
      // Older builds ignored the signal and needed an explicit unregister.
      signal.addEventListener(
        "abort",
        () => {
          if (handle && typeof handle === "object" && "unregister" in handle) {
            (handle as { unregister?: () => void }).unregister?.();
          } else context.unregisterTool?.(tool.name);
        },
        { once: true },
      );
    } catch {
      // A name clash with another script's tool, or the tools permission
      // policy refusing: the editor works the same without it.
    }
  }
  return registered;
}
