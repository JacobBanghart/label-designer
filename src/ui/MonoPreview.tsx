/**
 * Thresholded preview.
 *
 * Shows the actual MonoRaster the printer will receive, not the pretty canvas.
 * A thermal printer burns black or nothing: anti-aliased text and grey fills
 * collapse to hard edges. Without this, every print is a surprise.
 */

import { useEffect, useRef } from "react";

import type { LabelDocument } from "../core/document.ts";
import { useT } from "../i18n/react.ts";
import { paintMono } from "./monoImage.ts";
import { useMonoRaster } from "./useMonoRaster.ts";

interface Props {
  doc: LabelDocument;
  /** Display width in CSS pixels; height follows the label's aspect ratio. */
  displayWidth: number;
  /** Clicking opens a larger view. Omit for the enlarged view itself. */
  onExpand?: () => void;
}

export function MonoPreview({ doc, displayWidth, onExpand }: Props) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { raster, error } = useMonoRaster(doc);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !raster) return;
    // Shrunk by area averaging to the screen pixels it occupies, so one-dot
    // strokes in small text survive the thumbnail; see monoImage.ts.
    paintMono(canvas, raster, displayWidth, window.devicePixelRatio || 1);
  }, [raster, displayWidth]);

  if (error) return <p className="error">Preview failed: {error}</p>;

  const canvas = (
    <canvas
      ref={canvasRef}
      className="mono-preview"
      style={{ width: displayWidth, height: "auto" }}
    />
  );

  if (!onExpand) return canvas;

  // The sidebar thumbnail is far too small to judge 1-bit output on, which is
  // the whole point of showing it -- so it opens a full-size view.
  return (
    <button
      type="button"
      className="mono-preview-button"
      onClick={onExpand}
      title={t("canvas.mono.enlarge")}
      aria-label={t("canvas.mono.enlargeLabel")}
    >
      {canvas}
    </button>
  );
}
