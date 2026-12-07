/**
 * The phone's tool row scrolls sideways. These say which of its edges have
 * more tools beyond them, and how far a tap on an edge's chevron moves it.
 */

export interface ScrollBox {
  scrollLeft: number;
  clientWidth: number;
  scrollWidth: number;
}

/**
 * Whether there is more to see before the start and past the end.
 *
 * A pixel or two of slack: scroll positions are fractional on high-density
 * screens, and a row scrolled fully to the end can stop a hair short of it.
 */
export function overflowEdges(box: ScrollBox, slack = 2): { start: boolean; end: boolean } {
  const { scrollLeft, clientWidth, scrollWidth } = box;
  return {
    start: scrollLeft > slack,
    end: scrollLeft + clientWidth < scrollWidth - slack,
  };
}

/**
 * How far one tap on a chevron scrolls: most of a row's width, so the tools
 * that were cut off at the edge come fully into view with a little overlap to
 * keep your place.
 */
export function scrollStep(clientWidth: number): number {
  return Math.max(1, Math.round(clientWidth * 0.7));
}

/** The strip each chevron takes at its edge, in CSS px (see app.css). */
export const CHEVRON_PX = 40;

/**
 * How much of the row to hide at each edge, in px from that edge, so no tool
 * is ever seen cut in half: at an edge with more beyond it, the row stops
 * after the last tool that fits whole before the chevron (and starts at the
 * first whole one after a start chevron), leaving the chevron clear space.
 *
 * `chips` are the tools' horizontal extents relative to the row's visible
 * left edge, in order.
 */
export function edgeCuts(
  chips: readonly { left: number; right: number }[],
  clientWidth: number,
  edges: { start: boolean; end: boolean },
): { start: number; end: number } {
  let start = 0;
  let end = 0;
  if (edges.end) {
    const limit = clientWidth - CHEVRON_PX;
    let lastWhole = 0;
    for (const chip of chips) if (chip.right <= limit) lastWhole = Math.max(lastWhole, chip.right);
    end = Math.max(CHEVRON_PX, clientWidth - lastWhole);
  }
  if (edges.start) {
    let firstWhole = clientWidth;
    for (const chip of chips) {
      if (chip.left >= CHEVRON_PX) firstWhole = Math.min(firstWhole, chip.left);
    }
    start = Math.max(CHEVRON_PX, firstWhole);
  }
  // Never hide the whole row, however narrow it gets.
  if (start + end >= clientWidth) return { start: 0, end: 0 };
  return { start: Math.round(start), end: Math.round(end) };
}

/**
 * Where a chevron tap scrolls the row to: the first tool hidden past the end
 * chevron becomes the first whole one after the start chevron, or going back,
 * the last tool hidden before the start chevron becomes the last whole one
 * before the end chevron. A fixed step could jump a tool clean past both
 * edges, so it was never seen whole. Falls back to scrollStep.
 */
export function chevronScrollLeft(
  chips: readonly { left: number; right: number }[],
  box: ScrollBox,
  direction: 1 | -1,
): number {
  const gap = 8;
  const max = Math.max(0, box.scrollWidth - box.clientWidth);
  let target: number | null = null;
  if (direction === 1) {
    const hidden = chips.find((chip) => chip.right > box.clientWidth - CHEVRON_PX);
    if (hidden) target = box.scrollLeft + hidden.left - CHEVRON_PX - gap;
  } else {
    const hidden = chips.filter((chip) => chip.left < CHEVRON_PX).pop();
    if (hidden) target = box.scrollLeft + hidden.right - (box.clientWidth - CHEVRON_PX - gap);
  }
  if (target === null || (direction === 1 ? target <= box.scrollLeft : target >= box.scrollLeft)) {
    target = box.scrollLeft + direction * scrollStep(box.clientWidth);
  }
  return Math.round(Math.min(max, Math.max(0, target)));
}
