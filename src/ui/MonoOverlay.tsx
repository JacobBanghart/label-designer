/**
 * "1-bit view": the canvas drawn as the printer will burn it.
 *
 * The editing canvas renders text anti-aliased and images in full grey, which
 * is the right view for laying things out and the wrong one for judging a
 * print: thin type and dithered photos look nothing like that on a thermal
 * label. This lays the real raster, from the real rasterizer, over the label.
 * Elements stay underneath and keep working -- the overlay takes no pointer
 * events -- so selection handles, guides and dragging behave as normal.
 */

import { useMemo } from "react";
import { Shape } from "react-konva";

import type { LabelDocument } from "../core/document.ts";
import { downscaleMono, monoToImage, type MonoImage } from "./monoImage.ts";
import { useMonoRaster } from "./useMonoRaster.ts";

/**
 * The 1-bit image to lay over the canvas at `scale`, or null while off or not
 * yet rendered.
 *
 * At or above 1:1 on screen it is the raster itself, drawn nearest-neighbour
 * so each printer dot is a crisp square. Below that it is pre-shrunk by area
 * averaging to the screen pixels the label covers, for the same reason as the
 * sidebar thumbnail: sampling would drop one-dot strokes.
 */
export function useMonoView(
  doc: LabelDocument,
  enabled: boolean,
  scale: number,
): HTMLCanvasElement | null {
  const { raster } = useMonoRaster(doc, enabled, 120);
  // Bucketed so tiny scale changes do not redo the downscale.
  const factor = Math.round(scale * (globalThis.devicePixelRatio || 1) * 50) / 50;

  return useMemo(() => {
    if (!raster) return null;
    const image: MonoImage =
      factor >= 1
        ? monoToImage(raster)
        : downscaleMono(raster, raster.widthPx * factor, raster.heightPx * factor);
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas
      .getContext("2d")
      ?.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
    return canvas;
  }, [raster, factor]);
}

interface Props {
  image: HTMLCanvasElement;
  /** The label's size in device pixels; the image is stretched to cover it. */
  widthPx: number;
  heightPx: number;
}

export function MonoOverlay({ image, widthPx, heightPx }: Props) {
  return (
    <Shape
      listening={false}
      sceneFunc={(context) => {
        const ctx = context._context;
        // Smoothing would blur the dots back into the grey the printer cannot
        // produce. The image is already at screen resolution when shrunk.
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(image, 0, 0, widthPx, heightPx);
      }}
    />
  );
}
