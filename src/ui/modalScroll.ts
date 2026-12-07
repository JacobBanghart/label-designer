/**
 * Which edges of a scrolling dialog have more content past them, for the
 * fade that says so (see Modal.tsx and the "scroll cue" rules in app.css).
 *
 * A long dialog -- the print confirmation with its problems and checklist on
 * a phone, the shortcuts list -- gave no sign that its actions or the rest of
 * the list were below the fold.
 */

/** Slack for subpixel scroll positions, so a dialog at the end reads as at the end. */
const EPSILON_PX = 2;

/** "up", "down", "up down", or "" when everything is in view. */
export function scrollCue(scrollTop: number, scrollHeight: number, clientHeight: number): string {
  const cues: string[] = [];
  if (scrollTop > EPSILON_PX) cues.push("up");
  if (scrollHeight - clientHeight - scrollTop > EPSILON_PX) cues.push("down");
  return cues.join(" ");
}
