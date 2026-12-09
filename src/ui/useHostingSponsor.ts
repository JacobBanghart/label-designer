/**
 * Who sponsors hosting this copy, if anyone (src/site/hosting.ts): the last
 * known answer straight away, then the server's, asked once per page load.
 */

import { useEffect, useState } from "react";

import { type HostingSponsor, loadHosting, readStoredHosting } from "../site/hosting.ts";

export function useHostingSponsor(): HostingSponsor | null {
  const [sponsor, setSponsor] = useState(() => readStoredHosting());
  useEffect(() => {
    let live = true;
    void loadHosting().then((answer) => {
      if (live) setSponsor(answer);
    });
    return () => {
      live = false;
    };
  }, []);
  return sponsor;
}
