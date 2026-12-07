import { describe, expect, it } from "vite-plus/test";

import { labelSwitcherActions } from "./LabelSwitcher.tsx";
import { savedTemplateMessage } from "./useUserTemplates.ts";
import { createDocument } from "../editor/operations.ts";

describe("savedTemplateMessage", () => {
  it("says where a new template will turn up, and that a resave updated it", () => {
    expect(savedTemplateMessage("Jar", false)).toBe(
      "Saved “Jar” as a template. It is offered on every new, empty label.",
    );
    expect(savedTemplateMessage("Jar", true)).toBe("Updated the template “Jar”.");
  });
});

describe("Labels menu", () => {
  it("offers Save as template after Duplicate when wired", () => {
    const base = {
      library: {},
      live: createDocument(),
      onOpen: () => {},
      onNew: () => {},
      onDuplicate: () => {},
      onShowAll: () => {},
    };
    const ids = (actions: { id: string }[]) => actions.map((a) => a.id);
    expect(ids(labelSwitcherActions(base))).not.toContain("save-template");
    const withSave = ids(labelSwitcherActions({ ...base, onSaveTemplate: () => {} }));
    expect(withSave.indexOf("save-template")).toBe(withSave.indexOf("duplicate") + 1);
  });
});
