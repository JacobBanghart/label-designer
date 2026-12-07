import { useLayoutEffect, type RefObject } from "react";

/**
 * Publish a docked card's height to the app body as --docked-card-height.
 *
 * On a phone the empty label's template card docks to the foot of the screen,
 * over the bottom sheet. The sheet takes exactly the card's height while it is
 * there (app.css), so the canvas fits the space above the card and nothing of
 * the panel underneath -- the Layers heading used to -- peeks out above it.
 */
export function useDockedCardHeight(card: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = card.current;
    const body = element?.closest<HTMLElement>(".body");
    if (!element || !body) return;
    const sync = () =>
      body.style.setProperty("--docked-card-height", `${Math.ceil(element.offsetHeight)}px`);
    sync();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(sync);
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      body.style.removeProperty("--docked-card-height");
    };
  });
}
