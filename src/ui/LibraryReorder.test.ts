import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { LibraryRowEnd, ReorderToggle } from "./LibraryReorder.tsx";

const noop = () => {};

function rowEnd(reordering: boolean, moves = { up: true, down: true }) {
  return renderToStaticMarkup(
    createElement(LibraryRowEnd, {
      reordering,
      name: "Shipping",
      moves,
      onMove: noop,
      onDelete: noop,
    }),
  );
}

function toggle(reordering: boolean) {
  return renderToStaticMarkup(createElement(ReorderToggle, { reordering, onToggle: noop }));
}

describe("a label row's last control", () => {
  it("is delete alone while browsing", () => {
    const html = rowEnd(false);
    expect(html).toContain('aria-label="Delete Shipping"');
    expect(html).not.toContain("Move Shipping");
  });

  it("is Move up / Move down in Reorder mode, in the tab order, with no delete", () => {
    const html = rowEnd(true);
    expect(html).toContain('aria-label="Move Shipping up"');
    expect(html).toContain('aria-label="Move Shipping down"');
    expect(html).not.toContain("Delete Shipping");
    expect(html).not.toContain('tabindex="-1"');
  });

  it("disables the way a row at the end cannot go", () => {
    const html = rowEnd(true, { up: false, down: true });
    expect(html).toMatch(
      /<button[^>]*disabled=""[^>]*aria-label="Move Shipping up"|<button[^>]*aria-label="Move Shipping up"[^>]*disabled=""/,
    );
  });
});

describe("the Reorder button", () => {
  it("reads Reorder, not pressed, while browsing", () => {
    const html = toggle(false);
    expect(html).toContain('aria-pressed="false"');
    expect(html).toMatch(/<span>Reorder<\/span><span class="off">Done<\/span>/);
  });

  it("reads Done, pressed, in Reorder mode", () => {
    const html = toggle(true);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toMatch(/<span class="off">Reorder<\/span><span>Done<\/span>/);
  });
});
