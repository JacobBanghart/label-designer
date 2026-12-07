import { describe, expect, it } from "vite-plus/test";

import { SCHEMA_VERSION, type LabelDocument } from "../core/document.ts";
import { DPI } from "../core/units.ts";
import type { Library } from "../storage/library.ts";
import { createShapeElement } from "../editor/operations.ts";
import {
  filterEntries,
  libraryRows,
  relativeTime,
  rowsWithDeleted,
  sizeDescription,
  switcherEntries,
  trashMeta,
} from "./libraryModel.ts";

function doc(id: string, name = id): LabelDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    name,
    sizeId: "4x6",
    orientation: "portrait",
    dpi: DPI,
    elements: [],
  };
}

function libraryOf(...entries: [LabelDocument, number][]): Library {
  return Object.fromEntries(
    entries.map(([d, updatedAt], order) => [d.id, { doc: d, updatedAt, order }]),
  );
}

describe("sizeDescription", () => {
  it("names the stock the way the Size menu does, never by internal id", () => {
    expect(sizeDescription({ sizeId: "round108", orientation: "portrait", dpi: 203 })).toBe(
      '1.08" round',
    );
    expect(sizeDescription({ sizeId: "2x1", orientation: "portrait", dpi: 203 })).toBe(
      '2" x 1" wide',
    );
  });

  it("puts the width first as the label sits, so a 4x6 turned wide reads 6 x 4", () => {
    expect(sizeDescription({ sizeId: "4x6", orientation: "landscape", dpi: 203 })).toBe(
      '6" x 4" wide',
    );
    expect(sizeDescription({ sizeId: "4x6", orientation: "portrait", dpi: 203 })).toBe(
      '4" x 6" tall',
    );
    expect(sizeDescription({ sizeId: "2x1", orientation: "landscape", dpi: 203 })).toBe(
      '1" x 2" tall',
    );
  });

  it("names custom stock by its size, with rounded corners and a DPI other than 203", () => {
    expect(
      sizeDescription({
        sizeId: "custom",
        customSize: { shape: "rect", widthIn: 50 / 25.4, heightIn: 30 / 25.4 },
        orientation: "portrait",
        dpi: 300,
      }),
    ).toBe("50 x 30 mm wide, 300 DPI");
    expect(
      sizeDescription({
        sizeId: "custom",
        customSize: { shape: "rect", widthIn: 3, heightIn: 5, cornerRadiusIn: 0.1 },
        orientation: "landscape",
        dpi: 203,
      }),
    ).toBe('5" x 3" wide, rounded corners');
  });
});

describe("libraryRows", () => {
  it("shows the open label as it is now, not as last autosaved", () => {
    const saved = { ...doc("a"), elements: [createShapeElement(doc("a"), "rect")] };
    const live = { ...saved, name: "Renamed", elements: [] };
    const rows = libraryRows(libraryOf([saved, 1], [doc("b"), 1]), live);
    expect(rows.map((r) => [r.doc.name, r.doc.elements.length])).toEqual([
      ["Renamed", 0],
      ["b", 0],
    ]);
  });
});

describe("filterEntries", () => {
  const rows = libraryRows(
    libraryOf(
      [doc("a", "Shipping label"), 1],
      [doc("b", "Product — candle"), 1],
      [doc("c", ""), 1],
    ),
    doc("z"),
  );

  it("matches every word of the query, ignoring case", () => {
    expect(filterEntries(rows, "SHIP").map((r) => r.doc.id)).toEqual(["a"]);
    expect(filterEntries(rows, "candle product").map((r) => r.doc.id)).toEqual(["b"]);
    expect(filterEntries(rows, "label").map((r) => r.doc.id)).toEqual(["a", "c"]);
  });

  it("returns everything for a blank query", () => {
    expect(filterEntries(rows, "  ")).toHaveLength(3);
  });
});

describe("switcherEntries", () => {
  it("lists every label in list order while they fit", () => {
    const library = libraryOf([doc("a"), 3], [doc("b"), 1], [doc("c"), 2]);
    expect(switcherEntries(library, doc("b")).map((r) => r.doc.id)).toEqual(["a", "b", "c"]);
  });

  it("past the limit, keeps the most recently changed and the open one, in list order", () => {
    const library = libraryOf(
      [doc("a"), 1],
      [doc("b"), 50],
      [doc("c"), 2],
      [doc("d"), 40],
      [doc("e"), 30],
    );
    expect(switcherEntries(library, doc("a"), 3).map((r) => r.doc.id)).toEqual(["a", "b", "d"]);
  });
});

describe("trash text", () => {
  const now = 10 * 60 * 60 * 1000;
  it("says when a label was deleted and what it held", () => {
    const item = {
      entry: {
        doc: { ...doc("a"), elements: [createShapeElement(doc("a"), "rect")] },
        updatedAt: 0,
        order: 0,
      },
      dataset: { names: ["n"], records: [{ n: "1" }, { n: "2" }] },
      deletedAt: now - 5 * 60 * 1000,
    };
    expect(trashMeta(item, now)).toBe("deleted 5m ago · 1 element · 2 records");
    expect(trashMeta({ ...item, dataset: { names: [], records: [] } }, now)).toBe(
      "deleted 5m ago · 1 element",
    );
  });

  it("rounds relative time coarsely", () => {
    expect(relativeTime(now - 20_000, now)).toBe("just now");
    expect(relativeTime(now - 3 * 3600_000, now)).toBe("3h ago");
    expect(relativeTime(now - 2 * 86_400_000, now)).toBe("2d ago");
  });
});

describe("rowsWithDeleted", () => {
  const entries = libraryRows(libraryOf([doc("a"), 1], [doc("c"), 3]), doc("a"));
  const deleted = { id: "b", name: "b", index: 1 };
  const kinds = (rows: ReturnType<typeof rowsWithDeleted>) =>
    rows.map((r) => (r.kind === "label" ? r.entry.doc.id : `deleted:${r.row.id}`));

  it("holds the deleted label's row where it was, so the next row stays put", () => {
    expect(kinds(rowsWithDeleted(entries, deleted, false))).toEqual(["a", "deleted:b", "c"]);
  });

  it("drops the held row once the label is back", () => {
    const back = libraryRows(libraryOf([doc("a"), 1], [doc("b"), 2], [doc("c"), 3]), doc("a"));
    expect(kinds(rowsWithDeleted(back, deleted, false))).toEqual(["a", "b", "c"]);
  });

  it("does not hold a row in a filtered list, or past the end", () => {
    expect(kinds(rowsWithDeleted(entries, deleted, true))).toEqual(["a", "c"]);
    expect(kinds(rowsWithDeleted(entries, { ...deleted, index: 9 }, false))).toEqual([
      "a",
      "c",
      "deleted:b",
    ]);
  });
});
