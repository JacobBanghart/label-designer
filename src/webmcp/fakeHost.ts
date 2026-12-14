/**
 * An AgentHost for tests: the real editor reducer over an in-memory label,
 * recording what the tools asked of the editor.
 */

import type { LabelDocument } from "../core/document.ts";
import { EMPTY_DATASET, type Dataset } from "../core/merge.ts";
import { createHistory } from "../editor/history.ts";
import { createDocument } from "../editor/operations.ts";
import { editorReducer, type EditorState } from "../editor/store.ts";
import type { AgentHost, ExportFormat } from "./tools.ts";

export interface FakeHost extends AgentHost {
  state: EditorState;
  data: Dataset;
  opened: { json: string; csv: string | null }[];
  exported: ExportFormat[];
  notices: number;
}

export function fakeHost(doc: LabelDocument = createDocument("4x6")): FakeHost {
  const host: FakeHost = {
    state: { history: createHistory(doc), selectedIds: [] },
    data: EMPTY_DATASET,
    opened: [],
    exported: [],
    notices: 0,
    doc: () => host.state.history.present,
    dataset: () => host.data,
    dispatch: (action) => {
      host.state = editorReducer(host.state, action);
    },
    openLabel: (json, csv) => {
      host.opened.push({ json, csv });
    },
    setData: (dataset) => {
      host.data = dataset;
    },
    exportFile: async (format) => {
      host.exported.push(format);
    },
    notify: () => {
      host.notices++;
    },
    settle: async () => undefined,
  };
  return host;
}
