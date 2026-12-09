/**
 * Laying labels out on a sheet: which slot each label of a run goes to, from
 * a chosen starting position, across as many sheets as it takes.
 *
 * Slots are numbered the way Avery and every label template number them:
 * left to right along the top row, then the next row down. Starting at a
 * later slot is how a partly used sheet gets used up: the labels already
 * peeled off are simply skipped on the first sheet.
 */

import type { SheetLayout } from "../core/label.ts";

export interface SheetSlot {
  /** 0-based, left to right then top to bottom. */
  index: number;
  row: number;
  column: number;
  /** The label's top-left corner on the page, in inches. */
  xIn: number;
  yIn: number;
}

export function slotsPerSheet(layout: SheetLayout): number {
  return layout.columns * layout.rows;
}

export function sheetSlots(layout: SheetLayout): SheetSlot[] {
  const slots: SheetSlot[] = [];
  for (let row = 0; row < layout.rows; row++) {
    for (let column = 0; column < layout.columns; column++) {
      slots.push({
        index: row * layout.columns + column,
        row,
        column,
        xIn: layout.leftIn + column * layout.pitchXIn,
        yIn: layout.topIn + row * layout.pitchYIn,
      });
    }
  }
  return slots;
}

/** One label on a sheet: which of the run's labels, in which slot. */
export interface Placement {
  label: number;
  slot: number;
}

/**
 * The run's `count` labels on sheets, the first starting at slot `start`
 * (0-based; clamped onto the sheet). Each sheet lists its placements in
 * slot order.
 */
export function imposeLabels(count: number, layout: SheetLayout, start = 0): Placement[][] {
  const perSheet = slotsPerSheet(layout);
  const first = Math.max(0, Math.min(perSheet - 1, Math.floor(start)));
  const sheets: Placement[][] = [];
  for (let label = 0; label < count; label++) {
    const position = first + label;
    const sheet = Math.floor(position / perSheet);
    (sheets[sheet] ??= []).push({ label, slot: position % perSheet });
  }
  return sheets;
}

/** How many sheets a run of `count` labels takes from slot `start`. */
export function sheetCount(count: number, layout: SheetLayout, start = 0): number {
  if (count <= 0) return 0;
  const perSheet = slotsPerSheet(layout);
  const first = Math.max(0, Math.min(perSheet - 1, Math.floor(start)));
  return Math.ceil((first + count) / perSheet);
}

/** Where the next run should start, after `count` labels from `start`: the first unused slot. */
export function nextStart(count: number, layout: SheetLayout, start = 0): number {
  const perSheet = slotsPerSheet(layout);
  const first = Math.max(0, Math.min(perSheet - 1, Math.floor(start)));
  return (first + count) % perSheet;
}

/** `items` placed on sheets from slot `start`: each with its slot's top-left, in inches. */
export function layOutSheets<T>(
  items: readonly T[],
  layout: SheetLayout,
  start = 0,
): { item: T; xIn: number; yIn: number }[][] {
  const slots = sheetSlots(layout);
  return imposeLabels(items.length, layout, start).map((sheet) =>
    sheet.map(({ label, slot }) => ({
      item: items[label]!,
      xIn: slots[slot]!.xIn,
      yIn: slots[slot]!.yIn,
    })),
  );
}
