/**
 * Offers the editor's tools to an AI agent running in this browser, through
 * WebMCP (src/webmcp), when the browser has it. Today that is Chrome with the
 * WebMCP flag or origin trial; everywhere else this does nothing, and the
 * tools' code is never loaded (it is a separate chunk).
 *
 * The tools act on the open label through `host`, which may change every
 * render; the latest is always used. There is no print tool.
 */

import { useEffect, useRef } from "react";

import type { AgentHost } from "../webmcp/tools.ts";

/** Whether the browser offers WebMCP at all, without loading anything. */
export function hasWebMcp(scope: { document?: object; navigator?: object } = globalThis): boolean {
  return (
    (scope.document !== undefined && "modelContext" in scope.document) ||
    (scope.navigator !== undefined && "modelContext" in scope.navigator)
  );
}

export function useWebMcp(host: AgentHost): void {
  const latest = useRef(host);
  latest.current = host;

  useEffect(() => {
    if (!hasWebMcp()) return;
    const controller = new AbortController();
    const proxy: AgentHost = {
      doc: () => latest.current.doc(),
      dataset: () => latest.current.dataset(),
      dispatch: (action) => latest.current.dispatch(action),
      openLabel: (json, csv) => latest.current.openLabel(json, csv),
      setData: (dataset) => latest.current.setData(dataset),
      exportFile: (format) => latest.current.exportFile(format),
      notify: () => latest.current.notify(),
      settle: () => latest.current.settle(),
    };
    void import("../webmcp/adapter.ts").then(({ findModelContext, registerTools }) => {
      const context = findModelContext();
      if (context && !controller.signal.aborted) {
        void registerTools(context, proxy, controller.signal);
      }
    });
    return () => controller.abort();
  }, []);
}
