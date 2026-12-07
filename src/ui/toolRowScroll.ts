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
