# Architecture

The pipeline is deliberately linear, and the middle step is the contract
everything else is built around:

```
LabelDocument  ->  MonoRaster (packed 1bpp)  ->  transport
                          |
                          +-- PdfTransport  (browser print dialog)
                          +-- WebUsbTransport  (direct USB: TSPL, ZPL or ESC/POS)
                          +-- WebSerialTransport  (the same, over a serial port)
                          +-- TextQueueTransport  (ZPL as page text, Windows)
```

`MonoRaster` is the canonical render artifact rather than a PNG or PDF,
because printer command languages ultimately want a bitmap. Terminating the
pipeline in an image format would mean retrofitting rasterization when a
direct-to-printer transport is added.

The rasterizer renders the document straight to a 2D context rather than
going through Konva, so it is a pure function of the document and testable
headlessly. Konva is only the editor's interaction layer. The cost of that
split is that the editor and the rasterizer must agree on geometry
independently -- `src/integration.test.ts` exists to catch it when they
don't.

## Storage

Designs live in `localStorage`, which browsers cap at roughly 5MB. Imported
images are downscaled to at most 1218px on their long edge — the printable
resolution of a 4×6 label at 203 DPI, so nothing visible is lost — but a
library with many image-heavy labels can still fill the quota. If a save
fails you get an explicit warning rather than silence; export the label to
JSON and delete something.

Storage belongs to one browser and one web address. To move every label (with
its merge data) and your saved templates to another browser, computer or
address, use **Labels → Backup → Export all labels**, then **Import backup…**
there. Importing merges: nothing you already have is overwritten, and a label
that differs from one you have comes in beside it as an "(imported)" copy.
