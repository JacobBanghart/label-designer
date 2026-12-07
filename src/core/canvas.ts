/**
 * Canvas abstraction for the rasterizer.
 *
 * DESIGN NOTE -- read before changing the rasterizer.
 *
 * The rasterizer does NOT go through Konva. Konva is the *editor's* interaction
 * layer (scene graph, transform handles, hit detection); printing renders the
 * LabelDocument directly to a 2D context. Two reasons:
 *
 *   1. It makes rasterizeDocument a pure function of the document, so it is
 *      testable headlessly and cannot drift with Konva's rendering quirks.
 *   2. It keeps print output independent of whatever the editor happens to be
 *      doing on screen (zoom, selection outlines, guides).
 *
 * The consequence is that the editor and the rasterizer must agree on element
 * geometry. That agreement lives in the document model, not in a shared canvas.
 *
 * The factory is injectable so tests can supply @napi-rs/canvas in Node while
 * the browser uses a real <canvas>.
 */

/** The subset of CanvasRenderingContext2D the rasterizer relies on. */
export interface Ctx2D {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  /** The font-box metrics are optional: the text layout falls back without them. */
  measureText(text: string): {
    width: number;
    fontBoundingBoxAscent?: number;
    fontBoundingBoxDescent?: number;
  };
  getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray };

  // Path construction, for shapes.
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
  ellipse(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
  ): void;
  rect(x: number, y: number, w: number, h: number): void;
  fill(): void;
  stroke(): void;
  /** Restrict drawing to the current path. Undone by restore(). */
  clip(): void;

  /** Draw a decoded image scaled into the given box. */
  drawImage(image: DecodedImage, x: number, y: number, w: number, h: number): void;
}

/**
 * A decoded bitmap, as produced by `decodeImage`.
 *
 * Deliberately opaque: in the browser this is an HTMLImageElement / ImageBitmap
 * and in Node it is a @napi-rs/canvas Image. The rasterizer only ever hands it
 * back to drawImage, so its shape does not need to be pinned down.
 */
export type DecodedImage = unknown;

/**
 * Turn a data URI into something drawImage accepts.
 *
 * Injectable for the same reason the canvas factory is: Node has no Image
 * constructor, so tests supply their own decoder.
 */
export type ImageDecoder = (src: string) => Promise<DecodedImage>;

/** Browser default. Throws in Node, where a decoder must be injected. */
export const domImageDecoder: ImageDecoder = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not decode image"));
    image.src = src;
  });

export interface CanvasLike {
  width: number;
  height: number;
  getContext(type: "2d"): Ctx2D | null;
}

export type CanvasFactory = (width: number, height: number) => CanvasLike;

/** Browser default. Throws in Node, where a factory must be injected instead. */
export const domCanvasFactory: CanvasFactory = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as CanvasLike;
};
