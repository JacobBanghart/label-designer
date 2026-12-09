/**
 * Which page of a multi-page PDF to import.
 *
 * Thumbnails as a radio group: arrow keys move between pages, Enter imports
 * the chosen one, Escape cancels. Page 1 is chosen to begin with, so Enter
 * straight away does what importing used to do without asking. Thumbnails
 * render one at a time after the dialog opens, so a long file never holds it
 * up; past THUMBNAIL_LIMIT pages the rest show their number only.
 */

import { useCallback, useEffect, useState } from "react";

import type { PdfSession } from "../editor/importPdf.ts";
import { useT } from "../i18n/react.ts";
import { Modal } from "./Modal.tsx";
import type { PageChoice } from "./pdfImport.ts";

/** Thumbnails rendered per file; more than this and the rest are numbers. */
export const THUMBNAIL_LIMIT = 48;
const THUMBNAIL_PX = 160;

interface Pending {
  session: PdfSession;
  fileName: string;
  resolve: (choice: PageChoice | null) => void;
}

export function usePdfPagePicker() {
  const [pending, setPending] = useState<Pending | null>(null);

  const pick = useCallback(
    (session: PdfSession, fileName: string) =>
      new Promise<PageChoice | null>((resolve) => {
        setPending((previous) => {
          previous?.resolve(null);
          return { session, fileName, resolve };
        });
      }),
    [],
  );

  const answer = (choice: PageChoice | null) => {
    pending?.resolve(choice);
    setPending(null);
  };

  const dialog = pending && (
    <PageDialog session={pending.session} fileName={pending.fileName} onAnswer={answer} />
  );
  return { pick, dialog };
}

function PageDialog({
  session,
  fileName,
  onAnswer,
}: {
  session: PdfSession;
  fileName: string;
  onAnswer: (choice: PageChoice | null) => void;
}) {
  const t = useT();
  const [page, setPage] = useState(1);
  const [thumbs, setThumbs] = useState<Record<number, string | null>>({});
  const count = session.pageCount;
  const pages = Array.from({ length: count }, (_, i) => i + 1);

  useEffect(() => {
    let live = true;
    void (async () => {
      for (let n = 1; n <= Math.min(session.pageCount, THUMBNAIL_LIMIT); n++) {
        const src = await session.thumbnail(n, THUMBNAIL_PX);
        if (!live) return;
        setThumbs((prev) => ({ ...prev, [n]: src }));
      }
    })();
    return () => {
      live = false;
    };
  }, [session]);

  return (
    <Modal
      className="confirm-dialog pdf-page-picker"
      labelledBy="pdf-page-title"
      describedBy="pdf-page-detail"
      onClose={() => onAnswer(null)}
    >
      <form
        className="confirm-dialog-inner"
        onSubmit={(event) => {
          event.preventDefault();
          onAnswer({ pages: [page], separate: false });
        }}
      >
        <h2 id="pdf-page-title">{t("library.pdf.picker.title")}</h2>
        <p id="pdf-page-detail">{t("library.pdf.picker.detail", { file: fileName, count })}</p>
        <fieldset className="pdf-pages">
          <legend className="visually-hidden">{t("library.pdf.picker.page")}</legend>
          {pages.map((n) => (
            <label key={n} className={n === page ? "pdf-page active" : "pdf-page"}>
              <input
                type="radio"
                name="pdf-page"
                className="visually-hidden"
                checked={n === page}
                onChange={() => setPage(n)}
              />
              <span className="pdf-page-thumb" aria-hidden="true">
                {thumbs[n] ? <img src={thumbs[n]!} alt="" /> : <span>{n}</span>}
              </span>
              <span className="pdf-page-number">{t("library.pdf.picker.pageN", { page: n })}</span>
            </label>
          ))}
        </fieldset>
        <div className="confirm-dialog-actions">
          <button type="button" onClick={() => onAnswer(null)}>
            {t("library.cancel")}
          </button>
          <button
            type="button"
            onClick={() => onAnswer({ pages, separate: true })}
            title={t("library.pdf.picker.allTitle")}
          >
            {t("library.pdf.picker.all", { count })}
          </button>
          <button type="submit" className="primary">
            {t("library.pdf.picker.import", { page })}
          </button>
        </div>
      </form>
    </Modal>
  );
}
