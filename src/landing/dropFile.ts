/**
 * Opens a file from the landing page in the editor: dropped anywhere on the
 * page, or chosen in the box under the button. The file is kept in this
 * browser for the moment it takes to change pages (src/storage/handoff.ts).
 */

import { countAction } from "../site/usageStats.ts";
import { HANDOFF_HASH, leaveFiles } from "../storage/handoff.ts";

function kindOf(file: File): "pdf" | "image" | "other" {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return "pdf";
  return file.type.startsWith("image/") ? "image" : "other";
}

let opening = false;

async function openInEditor(files: readonly File[]): Promise<void> {
  const [first] = files;
  if (!first || opening) return;
  opening = true;
  countAction("open_file", kindOf(first));
  // If it can't be kept or read, the editor opens anyway and says to drop it there.
  await leaveFiles(files).catch(() => {});
  // The page's own link to the editor carries its language.
  const link = document.querySelector<HTMLAnchorElement>("a.why-button");
  const editor = new URL(link?.href ?? "/app", location.href);
  editor.hash = HANDOFF_HASH;
  location.assign(editor);
}

export function openDroppedFiles(): void {
  const over = document.getElementById("why-dropping");
  const show = (dragging: boolean) => {
    if (over) over.hidden = !dragging;
  };
  const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;

  document.addEventListener("dragover", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    show(true);
  });
  document.addEventListener("dragleave", (event) => {
    // Only when it leaves the window, not when it crosses from one element to the next.
    if (event.relatedTarget === null) show(false);
  });
  document.addEventListener("drop", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    show(false);
    void openInEditor(Array.from(event.dataTransfer?.files ?? []));
  });

  const input = document.getElementById("why-file");
  if (input instanceof HTMLInputElement) {
    input.addEventListener("change", () => {
      const files = Array.from(input.files ?? []);
      // So the same file can be chosen again after coming Back.
      input.value = "";
      void openInEditor(files);
    });
  }

  // Back can bring this page out of the browser's memory just as it was left.
  window.addEventListener("pageshow", () => {
    opening = false;
  });
}
