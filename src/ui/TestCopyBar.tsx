/**
 * The bar across the top of a test copy of the editor (src/site/testCopy.ts):
 * this isn't the real site, labels saved here stay here, and the backup file
 * moves them. Renders nothing on a real build.
 */

import { useLocale, useT } from "../i18n/react.ts";
import { liveEditorUrl } from "../site/testCopy.ts";

export function TestCopyBar({ onBackUp }: { onBackUp: () => void }) {
  const t = useT();
  const live = liveEditorUrl(useLocale());
  if (live === null) return null;
  return (
    <div className="test-copy-bar" role="note">
      <span>{t("app.testCopy.text")}</span>
      <button type="button" onClick={onBackUp}>
        {t("app.testCopy.backup")}
      </button>
      <a href={live}>{t("app.testCopy.open")}</a>
    </div>
  );
}
