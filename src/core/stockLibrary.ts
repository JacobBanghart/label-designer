/**
 * Named label stock: the products people search for by part number -- DYMO
 * LabelWriter rolls, Brother DK rolls, Zebra direct-thermal rolls, and Avery
 * sheets for office printers.
 *
 * Each entry is a preset like those in label.ts (its id is persisted in saved
 * documents: never rename or remove one), plus the brand and part numbers to
 * search by. Sheet stock also says where on the page every label sits, which
 * is what lets a run of labels print onto a sheet at exact positions.
 *
 * Every dimension below was checked against a manufacturer source, cited per
 * group. Stock that could not be verified is left out rather than guessed.
 * Widths run across the printhead for roll stock (as the printer's driver
 * lists them), and across the page for sheets.
 */

const MM = 1 / 25.4;

export type StockFamily = "thermal" | "receipt" | "dymo" | "brother" | "letter" | "a4";

/** Where the labels sit on a sheet, all in inches from the page's top-left. */
export interface SheetLayout {
  /** The paper the sheet is, for the print dialog. */
  paper: "letter" | "a4";
  pageWidthIn: number;
  pageHeightIn: number;
  columns: number;
  rows: number;
  /** Top-left label's top-left corner. */
  topIn: number;
  leftIn: number;
  /** Left edge to the next label's left edge, and top to top. */
  pitchXIn: number;
  pitchYIn: number;
}

const LETTER = { paper: "letter", pageWidthIn: 8.5, pageHeightIn: 11 } as const;
const A4 = { paper: "a4", pageWidthIn: 210 * MM, pageHeightIn: 297 * MM } as const;

export interface LibraryStock {
  id: string;
  /** How the library lists it: brand and part number. */
  label: string;
  use: string;
  examples?: string;
  family: StockFamily;
  brand: string;
  /** Part numbers and aliases to search by. */
  codes: readonly string[];
  shape: "rect" | "round";
  widthIn: number;
  heightIn: number;
  cornerRadiusIn?: number;
  sheet?: SheetLayout;
  /** A continuous roll: the length is only a starting point, like a receipt's. */
  continuous?: boolean;
  /**
   * How much of the width the printer reaches, centred, when it stops short
   * of the stock's edges; absent when it prints edge to edge.
   */
  printableWidthIn?: number;
  /**
   * Die-cut labels: the band at each end (along the roll) the printer leaves
   * unprinted; absent when it prints the whole length.
   */
  endMarginIn?: number;
}

export const LIBRARY_SIZES = [
  /*
   * DYMO LabelWriter. Sizes as DYMO names them, width (across the printhead)
   * first; the driver's paper sizes agree within 1 mm. Sources: DYMO's CUPS
   * driver, github.com/dymosoftware/Drivers LW5xx_Linux/ppd/lw550.ppd and
   * lw5xl.ppd; LabelWriter 450 Technical Reference, Appendix E,
   * download.dymo.com/UserManuals/labelwriter user guides/LWSE450_Tech_Ref;
   * DYMO EU label brochure (Standard address 28 x 89, Large address 36 x 89).
   */
  {
    id: "dymo-30252",
    label: "DYMO 30252",
    use: "Address label",
    family: "dymo",
    brand: "DYMO",
    codes: ["30252", "address", "LabelWriter"],
    shape: "rect",
    widthIn: 1.125,
    heightIn: 3.5,
  },
  {
    id: "dymo-99010",
    label: "DYMO 99010",
    use: "Standard address label",
    family: "dymo",
    brand: "DYMO",
    codes: ["99010", "address", "LabelWriter"],
    shape: "rect",
    widthIn: 28 * MM,
    heightIn: 89 * MM,
  },
  {
    id: "dymo-99012",
    label: "DYMO 99012",
    use: "Large address label",
    family: "dymo",
    brand: "DYMO",
    codes: ["99012", "large address", "LabelWriter"],
    shape: "rect",
    widthIn: 36 * MM,
    heightIn: 89 * MM,
  },
  {
    id: "dymo-30256",
    label: "DYMO 30256",
    use: "Large shipping label",
    family: "dymo",
    brand: "DYMO",
    codes: ["30256", "shipping", "LabelWriter"],
    shape: "rect",
    widthIn: 2.3125,
    heightIn: 4,
  },
  {
    id: "dymo-30323",
    label: "DYMO 30323",
    use: "Shipping label",
    family: "dymo",
    brand: "DYMO",
    codes: ["30323", "shipping", "LabelWriter"],
    shape: "rect",
    widthIn: 2.125,
    heightIn: 4,
  },
  {
    id: "dymo-30330",
    label: "DYMO 30330",
    use: "Return address label",
    family: "dymo",
    brand: "DYMO",
    codes: ["30330", "return address", "LabelWriter"],
    shape: "rect",
    widthIn: 0.75,
    heightIn: 2,
  },
  {
    id: "dymo-30334",
    label: "DYMO 30334",
    use: "Multi-purpose label",
    family: "dymo",
    brand: "DYMO",
    codes: ["30334", "multipurpose", "multi-purpose", "LabelWriter"],
    shape: "rect",
    widthIn: 2.25,
    heightIn: 1.25,
  },
  {
    id: "dymo-30336",
    label: "DYMO 30336",
    use: "Small multi-purpose label",
    family: "dymo",
    brand: "DYMO",
    codes: ["30336", "multipurpose", "multi-purpose", "LabelWriter"],
    shape: "rect",
    widthIn: 1,
    heightIn: 2.125,
  },
  {
    // Sold as 4" x 6"; the stock is 104 x 159 mm (driver lw5xl.ppd, and EU
    // part S0904980 "104 x 159"), but the 4XL prints exactly 4.0" across, so
    // the label is laid out at the printable 4" x 6".
    id: "dymo-1744907",
    label: "DYMO 1744907",
    use: "4XL shipping label",
    examples:
      'DYMO LabelWriter 4XL / 5XL. The stock is 104 x 159 mm; the printer prints 4" across.',
    family: "dymo",
    brand: "DYMO",
    codes: ["1744907", "S0904980", "4XL", "5XL", "4x6", "shipping", "LabelWriter"],
    shape: "rect",
    widthIn: 4,
    heightIn: 6,
  },

  /*
   * Brother DK rolls for QL printers (300 DPI). Sizes from brother-usa.com
   * product pages (brother-usa.com/products/dk1201 and so on), width across
   * the printhead as in Brother's QL-800 Raster Command Reference, pp. 14-15,
   * download.brother.com/welcome/docp100278/cv_ql800_eng_raster_101.pdf.
   *
   * The printhead stops short of the edges: `printableWidthIn` is the "print
   * area width" in that reference's section 2.3.2, Page size (printed pp.
   * 13-16; tables (a) continuous length tape and (b) die-cut labels), given
   * there in 300 DPI dots with a "width offset" of 18 dots (1.5 mm) down
   * each side: 29 mm stock prints 306 dots (25.9 mm), 38 mm 413 dots
   * (35.0 mm) and 62 mm 696 dots (58.9 mm). Die-cut labels (table (b)) also
   * leave a "length offset" of 35 dots (3.0 mm) unprinted at each end:
   * `endMarginIn`. Continuous rolls have none; the printer feeds a margin
   * of its own choosing there instead.
   */
  {
    id: "brother-dk1201",
    label: "Brother DK-1201",
    use: "Standard address label",
    family: "brother",
    brand: "Brother",
    codes: ["DK-1201", "DK1201", "address", "QL"],
    shape: "rect",
    widthIn: 29 * MM,
    heightIn: 90.3 * MM,
    printableWidthIn: 306 / 300,
    endMarginIn: 35 / 300,
  },
  {
    id: "brother-dk1208",
    label: "Brother DK-1208",
    use: "Large address label",
    family: "brother",
    brand: "Brother",
    codes: ["DK-1208", "DK1208", "large address", "QL"],
    shape: "rect",
    widthIn: 38 * MM,
    heightIn: 90.3 * MM,
    printableWidthIn: 413 / 300,
    endMarginIn: 35 / 300,
  },
  {
    id: "brother-dk1209",
    label: "Brother DK-1209",
    use: "Small address label",
    family: "brother",
    brand: "Brother",
    codes: ["DK-1209", "DK1209", "small address", "QL"],
    shape: "rect",
    widthIn: 62 * MM,
    heightIn: 29 * MM,
    printableWidthIn: 696 / 300,
    endMarginIn: 35 / 300,
  },
  {
    id: "brother-dk1202",
    label: "Brother DK-1202",
    use: "Shipping label",
    family: "brother",
    brand: "Brother",
    codes: ["DK-1202", "DK1202", "shipping", "QL"],
    shape: "rect",
    widthIn: 62 * MM,
    heightIn: 100 * MM,
    printableWidthIn: 696 / 300,
    endMarginIn: 35 / 300,
  },
  {
    id: "brother-dk2205",
    label: "Brother DK-2205",
    use: "62 mm continuous",
    examples: "Continuous roll, any length: change it under Custom size…",
    family: "brother",
    brand: "Brother",
    codes: ["DK-2205", "DK2205", "continuous", "62mm", "QL"],
    shape: "rect",
    widthIn: 62 * MM,
    heightIn: 100 * MM,
    continuous: true,
    printableWidthIn: 696 / 300,
  },
  {
    id: "brother-dk2210",
    label: "Brother DK-2210",
    use: "29 mm continuous",
    examples: "Continuous roll, any length: change it under Custom size…",
    family: "brother",
    brand: "Brother",
    codes: ["DK-2210", "DK2210", "continuous", "29mm", "QL"],
    shape: "rect",
    widthIn: 29 * MM,
    heightIn: 90 * MM,
    continuous: true,
    printableWidthIn: 306 / 300,
  },

  /*
   * Direct-thermal sizes not among the everyday presets in label.ts. Zebra
   * ZipShip Supplies Catalog (effective 2026-02-20), p. 32, Z-Perform 2000D
   * 10015784, zebra.com/content/dam/zebra_dam/en/brochure/portfolio/
   * zipship-brochure-catalog-en-us.pdf.
   */
  {
    id: "1.25x1",
    label: '1.25" x 1"',
    use: "Small barcode label",
    examples: "Jewellery, small parts and shelf-edge barcodes",
    family: "thermal",
    brand: "Zebra",
    codes: ["10015784", "Z-Perform 2000D", "direct thermal"],
    shape: "rect",
    widthIn: 1.25,
    heightIn: 1,
  },

  /*
   * Avery sheets, US Letter. Label size, margins and pitch measured from the
   * label outlines in Avery's own PDF template for each part (linked from
   * avery.com/templates/<part>; 5160 is U-0087-01, 5163 U-0090-01) and
   * cross-checked against its Word template, agreeing within 0.007". Corner
   * radius is that of the outline Avery draws, not a published die spec.
   * 8160 and 8163 share 5160's and 5163's templates; 94207 uses 5163's
   * geometry (U-0090-04).
   */
  {
    id: "avery-5160",
    label: "Avery 5160",
    use: "Address label, 30 per sheet",
    family: "letter",
    brand: "Avery",
    codes: ["5160", "8160", "address", "1 x 2-5/8", "30 per sheet"],
    shape: "rect",
    widthIn: 2.625,
    heightIn: 1,
    cornerRadiusIn: 0.1,
    sheet: {
      ...LETTER,
      columns: 3,
      rows: 10,
      topIn: 0.5,
      leftIn: 0.1875,
      pitchXIn: 2.75,
      pitchYIn: 1,
    },
  },
  {
    id: "avery-5161",
    label: "Avery 5161",
    use: "Address label, 20 per sheet",
    family: "letter",
    brand: "Avery",
    codes: ["5161", "address", "1 x 4", "20 per sheet"],
    shape: "rect",
    widthIn: 4,
    heightIn: 1,
    cornerRadiusIn: 0.1,
    sheet: {
      ...LETTER,
      columns: 2,
      rows: 10,
      topIn: 0.5,
      leftIn: 0.1667,
      pitchXIn: 4.1875,
      pitchYIn: 1,
    },
  },
  {
    id: "avery-5162",
    label: "Avery 5162",
    use: "Address label, 14 per sheet",
    family: "letter",
    brand: "Avery",
    codes: ["5162", "address", "1-1/3 x 4", "14 per sheet"],
    shape: "rect",
    widthIn: 4,
    heightIn: 4 / 3,
    cornerRadiusIn: 0.1,
    sheet: {
      ...LETTER,
      columns: 2,
      rows: 7,
      topIn: 5 / 6,
      leftIn: 0.15625,
      pitchXIn: 4.1875,
      pitchYIn: 4 / 3,
    },
  },
  {
    id: "avery-5163",
    label: "Avery 5163",
    use: "Shipping label, 10 per sheet",
    family: "letter",
    brand: "Avery",
    codes: ["5163", "8163", "94207", "shipping", "2 x 4", "10 per sheet"],
    shape: "rect",
    widthIn: 4,
    heightIn: 2,
    cornerRadiusIn: 0.2,
    sheet: {
      ...LETTER,
      columns: 2,
      rows: 5,
      topIn: 0.5,
      leftIn: 0.15625,
      pitchXIn: 4.1875,
      pitchYIn: 2,
    },
  },
  {
    id: "avery-5164",
    label: "Avery 5164",
    use: "Shipping label, 6 per sheet",
    family: "letter",
    brand: "Avery",
    codes: ["5164", "shipping", "3-1/3 x 4", "6 per sheet"],
    shape: "rect",
    widthIn: 4,
    heightIn: 10 / 3,
    cornerRadiusIn: 0.19,
    sheet: {
      ...LETTER,
      columns: 2,
      rows: 3,
      topIn: 0.5,
      leftIn: 0.15625,
      pitchXIn: 4.1875,
      pitchYIn: 10 / 3,
    },
  },
  {
    id: "avery-5167",
    label: "Avery 5167",
    use: "Return address label, 80 per sheet",
    family: "letter",
    brand: "Avery",
    codes: ["5167", "return address", "1/2 x 1-3/4", "80 per sheet"],
    shape: "rect",
    widthIn: 1.75,
    heightIn: 0.5,
    cornerRadiusIn: 0.05,
    sheet: {
      ...LETTER,
      columns: 4,
      rows: 20,
      topIn: 0.5,
      leftIn: 0.3,
      pitchXIn: 2.05,
      pitchYIn: 0.5,
    },
  },
  {
    id: "avery-5195",
    label: "Avery 5195",
    use: "Return address label, 60 per sheet",
    family: "letter",
    brand: "Avery",
    codes: ["5195", "return address", "2/3 x 1-3/4", "60 per sheet"],
    shape: "rect",
    widthIn: 1.75,
    heightIn: 0.66,
    cornerRadiusIn: 0.094,
    sheet: {
      ...LETTER,
      columns: 4,
      rows: 15,
      topIn: 0.55,
      leftIn: 0.3,
      pitchXIn: 2.05,
      pitchYIn: 0.66,
    },
  },
  {
    // Avery's template draws square corners; the die's real radius is not
    // published, so none is assumed.
    id: "avery-22806",
    label: "Avery 22806",
    use: "Square label, 12 per sheet",
    family: "letter",
    brand: "Avery",
    codes: ["22806", "square", "2 x 2", "12 per sheet"],
    shape: "rect",
    widthIn: 2,
    heightIn: 2,
    sheet: {
      ...LETTER,
      columns: 3,
      rows: 4,
      topIn: 0.625,
      leftIn: 0.625,
      pitchXIn: 2.625,
      pitchYIn: 31 / 12,
    },
  },

  /*
   * Avery sheets, A4. Sizes and counts as printed on each Avery UK template
   * page (avery.co.uk/template-l7160 and so on); margins and pitch read from
   * the linked Word templates, corrected for Word drawing table borders
   * 0.18 mm inside the label edge. Corner radii are gLabels' (Avery UK does
   * not publish them; github.com/jimevins/glabels-qt templates); L7165 and
   * L7173 have none on record, so none is assumed.
   */
  {
    id: "avery-l7160",
    label: "Avery L7160",
    use: "Address label, 21 per sheet",
    family: "a4",
    brand: "Avery",
    codes: ["L7160", "address", "63.5 x 38.1", "21 per sheet"],
    shape: "rect",
    widthIn: 63.5 * MM,
    heightIn: 38.1 * MM,
    cornerRadiusIn: 1.76 * MM,
    sheet: {
      ...A4,
      columns: 3,
      rows: 7,
      topIn: 15.13 * MM,
      leftIn: 7.21 * MM,
      pitchXIn: 66.02 * MM,
      pitchYIn: 38.1 * MM,
    },
  },
  {
    id: "avery-l7161",
    label: "Avery L7161",
    use: "Address label, 18 per sheet",
    family: "a4",
    brand: "Avery",
    codes: ["L7161", "address", "63.5 x 46.6", "18 per sheet"],
    shape: "rect",
    widthIn: 63.5 * MM,
    heightIn: 46.56 * MM,
    cornerRadiusIn: 2.47 * MM,
    sheet: {
      ...A4,
      columns: 3,
      rows: 6,
      topIn: 8.82 * MM,
      leftIn: 7.21 * MM,
      pitchXIn: 66.02 * MM,
      // 46.55 in the template: 0.01 mm short of the label, a rounding.
      pitchYIn: 46.56 * MM,
    },
  },
  {
    id: "avery-l7163",
    label: "Avery L7163",
    use: "Parcel label, 14 per sheet",
    family: "a4",
    brand: "Avery",
    codes: ["L7163", "address", "parcel", "99.1 x 38.1", "14 per sheet"],
    shape: "rect",
    widthIn: 99.06 * MM,
    heightIn: 38.1 * MM,
    cornerRadiusIn: 1.76 * MM,
    sheet: {
      ...A4,
      columns: 2,
      rows: 7,
      topIn: 15.13 * MM,
      leftIn: 4.65 * MM,
      pitchXIn: 101.6 * MM,
      pitchYIn: 38.1 * MM,
    },
  },
  {
    id: "avery-l7165",
    label: "Avery L7165",
    use: "Parcel label, 8 per sheet",
    family: "a4",
    brand: "Avery",
    codes: ["L7165", "parcel", "shipping", "99.1 x 67.7", "8 per sheet"],
    shape: "rect",
    widthIn: 99.06 * MM,
    heightIn: 67.73 * MM,
    sheet: {
      ...A4,
      columns: 2,
      rows: 4,
      topIn: 12.97 * MM,
      leftIn: 4.67 * MM,
      pitchXIn: 101.6 * MM,
      pitchYIn: 67.73 * MM,
    },
  },
  {
    id: "avery-l7173",
    label: "Avery L7173",
    use: "Shipping label, 10 per sheet",
    family: "a4",
    brand: "Avery",
    codes: ["L7173", "parcel", "shipping", "99.1 x 57", "10 per sheet"],
    shape: "rect",
    widthIn: 99.06 * MM,
    heightIn: 57 * MM,
    sheet: {
      ...A4,
      columns: 2,
      rows: 5,
      topIn: 6 * MM,
      leftIn: 4.65 * MM,
      pitchXIn: 101.6 * MM,
      pitchYIn: 57 * MM,
    },
  },
] as const satisfies readonly LibraryStock[];

export type LibrarySizeId = (typeof LIBRARY_SIZES)[number]["id"];
