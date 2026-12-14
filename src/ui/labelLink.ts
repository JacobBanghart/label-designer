/**
 * Opens label links, `/app#label=<payload>` (src/storage/labelLink.ts), when
 * the editor starts with one and when one is pasted into an open tab (the
 * page does not reload for a new fragment, so that arrives as a hashchange).
 *
 * The fragment is removed as soon as it is read, before anything else
 * happens, so a reload, a bookmark or Back cannot open the label a second
 * time. Nothing here prints: the person checks the label and presses Print.
 */

import { useEffect, useRef } from "react";

import { t } from "../i18n/index.ts";
import {
  decodeLabelPayload,
  labelLinkPayload,
  MAX_LINK_JSON_BYTES,
  withoutLabelLink,
  type LinkProblem,
} from "../storage/labelLink.ts";

/** Why a link could not be read, completing "Could not open the label in this link: ...". */
export function linkProblemText(problem: LinkProblem): string {
  switch (problem) {
    case "damaged":
      return t("app.link.damaged");
    case "tooLarge":
      return t("app.link.tooLarge", { kb: MAX_LINK_JSON_BYTES / 1024 });
    case "unsupported":
      return t("app.link.unsupported");
  }
}

/**
 * Calls `open` with a label link's JSON, or `fail` with why it could not be
 * read. Either callback may change between renders; the latest is used.
 */
export function useLabelLink(open: (json: string) => void, fail: (reason: string) => void): void {
  const openRef = useRef(open);
  const failRef = useRef(fail);
  openRef.current = open;
  failRef.current = fail;

  useEffect(() => {
    const read = () => {
      const payload = labelLinkPayload(location.hash);
      if (payload === null) return;
      history.replaceState(
        history.state,
        "",
        `${location.pathname}${location.search}${withoutLabelLink(location.hash)}`,
      );
      void decodeLabelPayload(payload).then((result) => {
        if (result.ok) openRef.current(result.json);
        else failRef.current(linkProblemText(result.problem));
      });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
}
