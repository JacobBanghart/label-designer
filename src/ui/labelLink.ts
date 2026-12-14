/**
 * Opens label links, `/app#label=<payload>` (src/storage/labelLink.ts), when
 * the editor starts with one and when one is pasted into an open tab (the
 * page does not reload for a new fragment, so that arrives as a hashchange).
 * A link may carry merge data too, `&data=<payload>`, as CSV.
 *
 * The fragment is removed as soon as it is read, before anything else
 * happens, so a reload, a bookmark or Back cannot open the label a second
 * time. Nothing here prints: the person checks the label and presses Print.
 */

import { useEffect, useRef } from "react";

import { t } from "../i18n/index.ts";
import {
  decodeLabelLink,
  labelLinkData,
  labelLinkPayload,
  MAX_LINK_JSON_BYTES,
  withoutLabelLink,
  type LinkPart,
  type LinkProblem,
} from "../storage/labelLink.ts";

/** Why a link could not be read, completing "Could not open the label in this link: ...". */
export function linkProblemText(
  problem: LinkProblem | "withoutLabel",
  part: LinkPart = "label",
): string {
  switch (problem) {
    case "damaged":
      return t("app.link.damaged");
    case "tooLarge":
      return part === "data"
        ? t("app.link.dataTooLarge", { kb: MAX_LINK_JSON_BYTES / 1024 })
        : t("app.link.tooLarge", { kb: MAX_LINK_JSON_BYTES / 1024 });
    case "unsupported":
      return t("app.link.unsupported");
    case "withoutLabel":
      return t("app.link.dataWithoutLabel");
  }
}

/**
 * Calls `open` with a label link's JSON and its data's CSV (null without
 * data), or `fail` with why it could not be read. Either callback may change
 * between renders; the latest is used.
 */
export function useLabelLink(
  open: (json: string, csv: string | null) => void,
  fail: (reason: string) => void,
): void {
  const openRef = useRef(open);
  const failRef = useRef(fail);
  openRef.current = open;
  failRef.current = fail;

  useEffect(() => {
    const read = () => {
      const hash = location.hash;
      if (labelLinkPayload(hash) === null && labelLinkData(hash) === null) return;
      history.replaceState(
        history.state,
        "",
        `${location.pathname}${location.search}${withoutLabelLink(hash)}`,
      );
      void decodeLabelLink(hash).then((result) => {
        if (result === null) return;
        if (result.ok) openRef.current(result.json, result.csv);
        else failRef.current(linkProblemText(result.problem, result.part));
      });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
}
