/**
 * Print an HTML document through the browser's print dialog, from a hidden
 * same-origin iframe.
 *
 * Shared by the print-dialog transport (the label as an image) and the text
 * queue transport (the label as ZPL text). Not a PDF in an iframe: Chrome
 * renders PDFs with a plugin that does not reliably expose print() to the
 * parent, and a hidden iframe may never load it, so nothing happens and no
 * error says why.
 */

import type { PrintResult } from "../core/transport.ts";
import { t } from "../i18n/index.ts";

export interface FrameOptions {
  /** Whether the frame holds the real document yet (not the initial about:blank). */
  isReady: (doc: Document) => boolean;
  /** Anything to wait for before printing, such as an image decoding. */
  beforePrint?: (doc: Document) => Promise<void>;
}

export function printInFrame(html: string, options: FrameOptions): Promise<PrintResult> {
  return new Promise((resolve) => {
    if (typeof document === "undefined" || typeof window === "undefined") {
      resolve({ ok: false, code: "dialog_failed", message: t("print.transport.noBrowser") });
      return;
    }

    const iframe = document.createElement("iframe");
    // Not display:none and not 0x0: some browsers skip layout and loading
    // entirely for those.
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.left = "-10000px";
    iframe.style.top = "0";
    iframe.style.width = "1px";
    iframe.style.height = "1px";
    iframe.style.opacity = "0";
    iframe.style.border = "0";

    let settled = false;
    const finish = (result: PrintResult) => {
      if (settled) return;
      settled = true;
      // Leave the iframe alive briefly: removing it while the dialog is
      // open cancels the job in some browsers.
      setTimeout(() => iframe.remove(), 60_000);
      resolve(result);
    };

    let printing = false;
    iframe.onload = () => {
      const contentWindow = iframe.contentWindow;
      if (!contentWindow) {
        finish({ ok: false, code: "dialog_failed", message: t("print.transport.noFrameWindow") });
        return;
      }
      /*
       * Only the real document, and only once. An iframe attached before its
       * content loads about:blank first and fires load for that too: printing
       * it opened a blank print dialog, and the real one only appeared after
       * that was cancelled.
       */
      if (printing || !options.isReady(contentWindow.document)) return;
      printing = true;
      void (options.beforePrint?.(contentWindow.document) ?? Promise.resolve()).then(() => {
        try {
          contentWindow.focus();
          contentWindow.print();
          finish({ ok: true });
        } catch (err) {
          finish({
            ok: false,
            code: "dialog_failed",
            message: err instanceof Error ? err.message : t("print.transport.dialogFailed"),
          });
        }
      });
    };

    // Content first, then attach, so the frame's first load is the document.
    iframe.srcdoc = html;
    document.body.appendChild(iframe);

    // If onload never fires, say so rather than appearing to succeed.
    setTimeout(
      () =>
        finish({ ok: false, code: "dialog_failed", message: t("print.transport.frameNotLoaded") }),
      15_000,
    );
  });
}

/**
 * Resolves once every image in the document has decoded (or failed to), for
 * FrameOptions.beforePrint: printing before they decode yields blank pages.
 */
export function imagesDecoded(doc: Document): Promise<void> {
  const images = Array.from(doc.images);
  return Promise.all(images.map((image) => image.decode().catch(() => undefined))).then(
    () => undefined,
  );
}
