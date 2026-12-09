/**
 * Keys that step a closed <select> from one option to the next.
 *
 * On Windows, Linux and ChromeOS, arrowing (or typing a letter) on a closed
 * select changes its value at once, firing `change` for every option passed.
 * An option that opens a dialog ("Custom size…", "Browse label stock…") then
 * opened it the moment the keyboard reached it, and the option after it could
 * not be reached at all: WCAG 3.2.2, a change of context on input. Such an
 * option waits for Enter or Space when it was arrived at by one of these keys
 * (see `selectChoiceAction`); a click, or a choice confirmed in the open list,
 * still acts at once.
 */
export function isSelectNavigationKey(event: {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}): boolean {
  // Alt+Down opens the list rather than stepping through it.
  if (event.altKey || event.ctrlKey || event.metaKey) return false;
  if (/^(Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown)$/.test(event.key)) return true;
  // Type-ahead: a printable character jumps to the option it starts.
  return event.key.length === 1 && event.key !== " ";
}

/** Keys that confirm an option the select was left on (see isSelectNavigationKey). */
export function isSelectConfirmKey(key: string): boolean {
  return key === "Enter" || key === " ";
}
