import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  isImageElement,
  isShapeElement,
  isBarcodeElement,
  isTextElement,
  type LabelDocument,
} from "../core/document.ts";
import { documentGeometry, documentSheet, formatDimensions, stockUse } from "../core/label.ts";
import { getTransport } from "../core/transport.ts";
import { useEditor } from "../editor/store.ts";
import { createBlankLike, documentDpi, nextId } from "../editor/operations.ts";
import { outOfBoundsIds, unprintableBandIds } from "../editor/bounds.ts";
import { rasterizeDocument } from "../raster/index.ts";
import { boundNames, resolveDocument, type Dataset } from "../core/merge.ts";
import { loadDataset, saveDataset } from "../storage/dataset.ts";
import { isWebUsbSupported } from "../transports/webusb/index.ts";
import { isReceiptWidth, loadProfile } from "../transports/webusb/profile.ts";
import { createBarcodeElement } from "../editor/operations.ts";
import { EMPTY_WIFI, encodeWifi } from "../editor/qrContent.ts";
import { SYMBOLOGIES, SYMBOLOGY_LABELS, type Symbology } from "../core/barcode/index.ts";
import { parseLabelFile } from "../storage/local.ts";
import {
  backupImportMessage,
  downloadBackup,
  importBackup,
  isBackupText,
  parseBackup,
} from "../storage/backup.ts";
import { IMPORT_ACCEPT, IMPORT_TYPES_TEXT, importKind } from "../editor/importKind.ts";
import { exportJson, exportPdf, exportPng, exportZpl } from "../editor/exporters.ts";
import { createImageElement, readImageFile } from "../editor/importImage.ts";
import { isPdfFile } from "../editor/importPdf.ts";
import { createAlignmentDoc, createTestPatternElement } from "../editor/testPattern.ts";
import {
  loadActive,
  loadLibrary,
  nextUntitledName,
  placeAfter,
  planImport,
  removeFromLibrary,
  reorderLibrary,
  restoreLabel,
  saveToLibrary,
  setActiveId,
  snapshotFromTrash,
  snapshotLabel,
  takePlaceOf,
  type Library,
  type LabelSnapshot,
  uniqueName,
} from "../storage/library.ts";
import { useAutosave, type AutosaveResult } from "../storage/useAutosave.ts";
import { loadTrash, pushToTrash, removeFromTrash, type TrashItem } from "../storage/trash.ts";
import { Inspector } from "./Inspector.tsx";
import { LabelCanvas, type Tool } from "./LabelCanvas.tsx";
import { ShapeInspector } from "./ShapeInspector.tsx";
import { ImageInspector } from "./ImageInspector.tsx";
import { MultiInspector } from "./MultiInspector.tsx";
import { BarcodeInspector } from "./BarcodeInspector.tsx";
import { MergePanel } from "./MergePanel.tsx";
import { LibraryPanel, type LibraryReveal } from "./LibraryPanel.tsx";
import { LayersPanel } from "./LayersPanel.tsx";
import { LabelSwitcher, labelSwitcherActions } from "./LabelSwitcher.tsx";
import { DocNameField } from "./DocNameField.tsx";
import { PrinterPanel } from "./PrinterPanel.tsx";
import { UsbSetupDialog } from "./UsbSetupDialog.tsx";
import { useUsbPrinter } from "./useUsbPrinter.ts";
import { MonoPreview } from "./MonoPreview.tsx";
import { ExportMenu, type ExportAction } from "./ExportMenu.tsx";
import { useMergeExport } from "./MergeExport.tsx";
import { useAutoHeight } from "./useAutoHeight.ts";
import {
  addVariables,
  createBoundText,
  describeImport,
  isDataFile,
  readDataFile,
} from "../editor/mergeData.ts";
import { useSheetPicker } from "./SheetPicker.tsx";
import { InlineTextEditor } from "./InlineTextEditor.tsx";
import { useElementSize } from "./useElementSize.ts";
import { Toast, useToast } from "./Toast.tsx";
import { useAppUpdate } from "./appUpdate.ts";
import { UpdateNotice } from "./UpdateNotice.tsx";
import { IntroCard } from "./IntroCard.tsx";
import { PreflightWarning, usePreflight } from "./Preflight.tsx";
import { ConfirmDialog, useConfirm } from "./ConfirmDialog.tsx";
import { SaveIndicator, useSaveShortcut, useSaveStatus } from "./SaveIndicator.tsx";
import { useDisplayUnit } from "./useDisplayUnit.ts";
import { useStatus } from "./status.ts";
import { StatusBar } from "./StatusBar.tsx";
import { usePersistentFlag } from "./usePersistentFlag.ts";
import { useMonoView } from "./MonoOverlay.tsx";
import { OrientationToggle } from "./OrientationToggle.tsx";
import { SizePicker } from "./SizePicker.tsx";
import { printButtonLabel } from "./printMessages.ts";
import { placeAt, placeNew } from "../editor/placement.ts";
import { fitScale as fitScaleFor, zoomIn, zoomLabel, zoomOut } from "./zoom.ts";
import { useRevealInspector } from "./useRevealInspector.ts";
import { useTabScrollReset } from "./useTabScrollReset.ts";
import { useBottomSheet } from "./useBottomSheet.ts";
import { SheetHandle } from "./SheetHandle.tsx";
import { EditingBar } from "./EditingBar.tsx";
import { DISPLAY_UNITS, DPI, type DisplayUnit } from "../core/units.ts";
import { Modal } from "./Modal.tsx";
import { ShortcutsDialog, useShortcutsKey } from "./ShortcutsDialog.tsx";
import { SelectionAnnouncer } from "./SelectionAnnouncer.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { useUserTemplates } from "./useUserTemplates.ts";
import { useCanvasKeyboard } from "./useCanvasKeyboard.ts";
import { useCreateTools } from "./useCreateTools.ts";
import { useCanvasContextMenu } from "./CanvasContextMenu.tsx";
import { useClipboardShortcuts } from "./useClipboardShortcuts.ts";
import { tablistKeyDown } from "./tabKeys.ts";
import { useViewKeys } from "./useViewKeys.ts";
import { useStageDock } from "./useStageDock.ts";
import { ToolIcon } from "./ToolIcon.tsx";
import { ToolRow } from "./ToolRow.tsx";
import { MoreSheet, PhoneTitle } from "./MoreSheet.tsx";
import { useCoarsePointer } from "./useCoarsePointer.ts";
import { useKeyboardViewport } from "./useKeyboardViewport.ts";
import { isPhone } from "./directUsbNotice.ts";
import { enlargeHint, nothingSelectedHint } from "./pointerCopy.ts";
import { PrintTips } from "./PrintTips.tsx";
import { PrintGuide } from "./PrintGuide.tsx";
import { usePrintReminder } from "./PrintReminder.tsx";
import { usePrintFlow, type PrintTarget } from "./PrintFlow.tsx";
import { paperSize } from "./printChecklist.ts";
import { SerialPanel } from "./SerialPanel.tsx";
import { TextQueuePanel } from "./TextQueueSetup.tsx";
import { useSerialPrinter } from "./useSerialPrinter.ts";
import { WindowsPrintHelp } from "./WindowsPrintHelp.tsx";
import { isTextQueueEnabled } from "../transports/textqueue/index.ts";
import { isWindows } from "../transports/webusb/windows.ts";
import { useDatasetUndo } from "./useDatasetUndo.ts";
import { importPdfFile } from "./pdfImport.ts";
import { usePdfPagePicker } from "./PdfPagePicker.tsx";
import { duplicateNotice, isUntouchedLabel, nameForImport } from "./labelLifecycle.ts";
import { useLabelUndo } from "./useLabelUndo.ts";
import { usePrinterDpi } from "./printerDpi.ts";
import { PrinterResolution } from "./PrinterResolution.tsx";
import { SidebarResizer, useSidebarWidth } from "./SidebarResizer.tsx";
import { NARROW_QUERY, useMediaQuery } from "./useMediaQuery.ts";

const SIDEBAR_TABS = ["design", "data", "printer", "labels"] as const;

/** Drawing tools, in toolbar order. Each is drag-to-draw on the canvas. */
const TOOLS = [
  {
    kind: "rect",
    label: "Rect",
    hint: "Rectangle (R) -- drag on the label, or click or press Enter to place one",
  },
  {
    kind: "ellipse",
    label: "Ellipse",
    hint: "Ellipse (O) -- drag on the label, or click or press Enter to place one",
  },
  {
    kind: "line",
    label: "Line",
    hint: "Line (L) -- drag on the label, or click or press Enter to place one",
  },
  {
    kind: "arrow",
    label: "Arrow",
    hint: "Arrow (A) -- drag on the label, or click or press Enter to place one",
  },
  { kind: "freehand", label: "Pen", hint: "Freehand pen (P) -- drag on the label" },
] as const;

/** Single-key tool shortcuts. `null` is the select/move tool. */
/** What each symbology is actually for, since the names alone do not say. */
const BARCODE_HINTS: Record<Symbology, string> = {
  code128: "Any text or number. The general-purpose choice.",
  ean13: "Retail product codes: UPC-A (12 digits) or EAN-13 (13 digits).",
  qr: "Square 2D code. Scannable by any phone camera.",
  code39: "Older warehouse and industry systems: capitals, digits, - . $ / + %.",
  itf14: "Shipping cartons: a 14-digit GTIN.",
  gs1_128: "Supply-chain data with GS1 identifiers, like (01)GTIN(10)lot.",
  datamatrix: "Small square 2D code for parts, healthcare and compact labels.",
  pdf417: "Stacked 2D code for IDs, tickets and freight with lots of data.",
};

const TOOL_KEYS: Record<string, Tool> = {
  v: null,
  r: "rect",
  o: "ellipse",
  l: "line",
  a: "arrow",
  p: "freehand",
};

/** Used for the first paint, before the ResizeObserver has measured. */
const FALLBACK_SCALE = 0.4;

export function App() {
  /*
   * Seed the editor from storage at initialisation rather than restoring in an
   * effect.
   *
   * The effect version has a data-loss race: autosave fires on mount with the
   * empty initial document, before the restore dispatch has committed, and
   * overwrites the saved design. StrictMode's double-mount then reads that
   * empty doc straight back. Seeding means no empty document ever exists.
   */
  const [initialDoc] = useState(() => loadActive() ?? undefined);
  const { doc, selected, selectedElements, selectedIds, dispatch, canUndo, canRedo } =
    useEditor(initialDoc);
  useAutoHeight(doc, dispatch);
  /**
   * The printer's resolution, per browser; the open label always follows it,
   * except sheet stock, which prints on an office printer at SHEET_DPI.
   */
  const [printerDpi, setPrinterDpi] = usePrinterDpi(
    initialDoc && !documentSheet(initialDoc) ? initialDoc.dpi : DPI,
  );
  const wantDpi = documentDpi(doc, printerDpi);
  useEffect(() => {
    // Covers every way a label arrives -- opened, imported, restored by undo --
    // and a change of printer or between roll and sheet stock: the label and
    // its undo history are converted, keeping their physical size.
    if (doc.dpi !== wantDpi) dispatch({ type: "setDpi", dpi: printerDpi });
  }, [doc.dpi, wantDpi, printerDpi, dispatch]);
  const [copies, setCopies] = useState(1);
  const [status, showStatus, clearStatus] = useStatus(doc.id);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [showPreview, setShowPreview] = usePersistentFlag("label-designer:show-preview", true);
  const [monoView, setMonoView] = usePersistentFlag("label-designer:mono-view", false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [stageRef, stageSize] = useElementSize<HTMLElement>();
  const imageRef = useRef<HTMLInputElement>(null);
  const [tool, setTool] = useState<Tool>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [unit, setUnit] = useDisplayUnit();
  const usb = useUsbPrinter();
  const usbConnected = usb.device !== null;
  /**
   * ZPL exports use the settings USB printing would: the plugged-in printer's,
   * if any, and the toolbar's Copies as each label's ^PQ quantity.
   */
  const zplSettings = () => ({ ...loadProfile(usb.device).zpl, copies });
  const serial = useSerialPrinter();
  const [usbSetupOpen, setUsbSetupOpen] = useState(false);
  /** The Windows options, opened when Windows refuses a USB printer at print time. */
  const [windowsHelpOpen, setWindowsHelpOpen] = useState(false);
  const windows = useMemo(() => isWindows(), []);
  const [textQueue, setTextQueue] = useState(isTextQueueEnabled);
  /*
   * Where Print goes. A connected printer first (USB, then a serial port),
   * then the Windows text queue when it is turned on, then the dialog. The
   * menu beside Print still offers the system dialog for one print.
   */
  const printTarget: PrintTarget = usbConnected
    ? "usb"
    : serial.port
      ? "serial"
      : windows && textQueue
        ? "text"
        : "dialog";
  const directUsb = printTarget === "usb" || printTarget === "serial";
  /** The connected printer's name, for the toolbar and the menu beside Print. */
  const directName =
    printTarget === "usb"
      ? (usb.device?.productName ?? "the USB printer")
      : printTarget === "serial"
        ? (serial.name ?? "the serial port")
        : null;
  /** What the Print button says it goes through. Sheet stock always uses the dialog. */
  const routeTag =
    documentSheet(doc) !== null
      ? ""
      : printTarget === "usb"
        ? " (USB)"
        : printTarget === "serial"
          ? " (Serial)"
          : printTarget === "text"
            ? " (ZPL)"
            : "";
  const printReminder = usePrintReminder();
  const pdfPicker = usePdfPagePicker();
  const sheetPicker = useSheetPicker();
  const [zoom, setZoom] = useState<number | "fit">("fit");
  /** View offset in SCREEN pixels, from right- or middle-drag panning. */
  const [pan, setPan] = useState({ x: 0, y: 0 });
  // A zoom chosen for one label is wrong for another, or for this one at a new
  // size: a 4x6 opened at a 2x1's 270% overflows the view. Back to Fit.
  const viewKey = `${doc.id}|${doc.sizeId}|${doc.orientation}|${doc.dpi}|${JSON.stringify(doc.customSize)}`;
  const viewKeyRef = useRef(viewKey);
  useEffect(() => {
    if (viewKeyRef.current === viewKey) return;
    viewKeyRef.current = viewKey;
    setZoom("fit");
    setPan({ x: 0, y: 0 });
  }, [viewKey]);
  const [sidebarTab, setSidebarTab] = useState<(typeof SIDEBAR_TABS)[number]>("design");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  useShortcutsKey(useCallback(() => setShortcutsOpen(true), []));
  useClipboardShortcuts({ selectedElements, dispatch });
  const startEditing = useCallback(
    (id: string) => {
      dispatch({ type: "beginGesture" });
      setEditingId(id);
    },
    [dispatch],
  );
  const { addText } = useCreateTools({ doc, dispatch, tool, setTool, startEditing });
  const canvasKeys = useCanvasKeyboard({
    doc,
    selectedIds,
    dispatch,
    onEditStart: startEditing,
  });
  const toast = useToast();
  const appUpdate = useAppUpdate(
    useCallback(
      () => toast.show({ message: "No BS Labels is saved on this device and now works offline." }),
      [toast.show],
    ),
  );
  const userTemplates = useUserTemplates(toast.show);
  const confirm = useConfirm();
  /** The open document, for an Undo pressed seconds after the action it undoes. */
  const docRef = useRef(doc);
  docRef.current = doc;
  /** Ctrl/Cmd+Z after deleting a label puts it back (useLabelUndo.ts). */
  const labelUndo = useLabelUndo(docRef, toast.dismiss);
  /** Bumped to focus and select the name field: after Duplicate. */
  const [nameRequest, setNameRequest] = useState(0);
  /** Touch: taps add to the selection instead of replacing it. */
  const [multiSelect, setMultiSelect] = useState(false);
  /** Phone toolbar: the "More" sheet is open, from More or from a tap on the title. */
  const [moreOpen, setMoreOpen] = useState<false | "menu" | "name">(false);
  /** Phone toolbar: where the tool row goes, after Print and More (see ToolRow). */
  const [toolSlot, setToolSlot] = useState<HTMLDivElement | null>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  useRevealInspector(sidebarRef, selectedIds);
  useTabScrollReset(sidebarRef, sidebarTab);
  /**
   * "Printer settings" in the USB dialog: the Printer tab, scrolled to the
   * USB section, which sits below the fold at most heights. After the tab's
   * scroll reset above, which runs first in the same commit.
   */
  const [showUsbSettings, setShowUsbSettings] = useState<string | false>(false);
  useEffect(() => {
    if (!showUsbSettings || sidebarTab !== "printer") return;
    setShowUsbSettings(false);
    document.getElementById(showUsbSettings)?.scrollIntoView({ block: "start" });
  }, [showUsbSettings, sidebarTab]);
  /** The Printer tab, scrolled to one of its sections. */
  const openPrinterSection = useCallback((id: string) => {
    setSidebarTab("printer");
    setShowUsbSettings(id);
  }, []);
  /** Phone: the sidebar is a bottom sheet with a grab handle. */
  const sheet = useBottomSheet(sidebarRef, selectedIds, sidebarTab);
  /** Desktop: the sidebar's width, set by dragging the divider beside it. */
  const sidebarWidth = useSidebarWidth();
  const narrow = useMediaQuery(NARROW_QUERY);
  /** A finger, not a mouse: hints say "tap" rather than "click". */
  const coarse = useCoarsePointer();
  useKeyboardViewport();

  /*
   * The merge dataset, loaded per label and held outside the document.
   * See src/storage/dataset.ts for why it is not part of the document itself.
   */
  const [dataset, setDataset] = useState<Dataset>(() => loadDataset(initialDoc?.id ?? ""));
  const [recordIndex, setRecordIndex] = useState(0);
  const [library, setLibrary] = useState<Library>(() => loadLibrary());
  const [trash, setTrash] = useState<TrashItem[]>(() => loadTrash());
  const [libraryReveal, setLibraryReveal] = useState<LibraryReveal | null>(null);
  /*
   * The open label, when it is an untouched blank: an import or restore that
   * opens another label replaces it, rather than leaving an orphan "Untitled
   * label" behind in the list (see labelLifecycle.ts).
   */
  const blankId = isUntouchedLabel(doc, dataset) ? doc.id : null;
  const showLibrary = useCallback((target: LibraryReveal["target"]) => {
    setSidebarTab("labels");
    setLibraryReveal({ target, n: Date.now() });
  }, []);

  // Switching labels swaps in that label's own data.
  const loadedFor = useRef(doc.id);
  useEffect(() => {
    if (loadedFor.current === doc.id) return;
    loadedFor.current = doc.id;
    setDataset(loadDataset(doc.id));
    setRecordIndex(0);
  }, [doc.id]);

  useEffect(() => {
    saveDataset(doc.id, dataset);
  }, [doc.id, dataset]);

  /**
   * The document as it will actually print, with bindings resolved against the
   * record being previewed.
   *
   * Everything downstream -- canvas, 1-bit preview, export, print -- uses this
   * rather than `doc`, so what is on screen is definitionally what comes out.
   */
  const record = dataset.records[recordIndex];
  const resolvedDoc = useMemo(() => (record ? resolveDocument(doc, record) : doc), [doc, record]);
  const preflight = usePreflight(resolvedDoc, clearStatus);
  const recordIndexSafe = Math.min(recordIndex, Math.max(0, dataset.records.length - 1));
  const mergeExport = useMergeExport({
    doc,
    dataset,
    onStatus: (message) => {
      if (message === null) clearStatus();
      else if (message.startsWith("Export failed")) showStatus("error", message);
      else if (message === "Export canceled.") showStatus("info", message);
      else showStatus("success", message);
    },
    onJumpToRow: (row) => {
      setRecordIndex(row);
      setSidebarTab("data");
    },
    zplSettings,
  });
  // What a bound field in the inspector shows: the previewed record's value.
  const preview = record
    ? { record, index: recordIndex, count: dataset.records.length }
    : undefined;

  /*
   * Single-key tool switching, the way every drawing app works.
   *
   * Deliberately kept here rather than in useEditor: the tool is view state,
   * not document state, so it must not be undoable. Defers to form fields for
   * the same reason the editor shortcuts do -- typing "r" in the inspector must
   * type an r.
   */
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (target?.isContentEditable) return;

      const key = event.key.toLowerCase();
      if (key === "escape") {
        setTool(null);
        return;
      }
      if (key === "t") {
        event.preventDefault();
        addText();
        return;
      }
      const next = TOOL_KEYS[key];
      if (next !== undefined) {
        event.preventDefault();
        setTool(next);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [addText]);

  // Autosave. Safe to run unconditionally only because the editor is seeded
  // from storage during initialisation (see useEditor call above) -- there is
  // never a moment where an empty document could be written over saved work.
  /*
   * Autosave is debounced: the write path is synchronous and a library holding
   * image labels is megabytes, which drops frames while typing. A pending save
   * is flushed when the page hides, so debouncing cannot cost the last edit.
   */
  const saveStatus = useSaveStatus(doc, saveError);
  const markSaved = saveStatus.markSaved;
  const persist = useCallback(
    (next: LabelDocument) => {
      // Quota exhaustion is realistic once a label carries images. Silently not
      // saving would be the worst possible response, so this throws and the
      // result handler surfaces it.
      saveToLibrary(next);
      setLibrary(loadLibrary());
      markSaved(next);
    },
    [markSaved],
  );

  const onSaveResult = useCallback(({ error }: AutosaveResult) => setSaveError(error), []);

  const flushAutosave = useAutosave(doc, persist, onSaveResult);
  useSaveShortcut(flushAutosave, saveStatus.flash);

  /** Replace the open label's data, with an Undo in the notice. */
  const replaceDataset = useDatasetUndo({
    docId: doc.id,
    dataset,
    recordIndex,
    setDataset,
    setRecordIndex,
    toast,
  });

  /**
   * Load a CSV or spreadsheet as the open label's merge data. The one path for
   * a data file dropped or pasted on the canvas and for the toolbar's Import;
   * the Data tab's own Import reads files the same way (readDataFile) and
   * replaces the same way. Replacing data that was already there can be undone.
   */
  const importCsvData = useCallback(
    async (file: File) => {
      const result = await readDataFile(file, {
        pickSheet: sheetPicker.pick,
        locale: navigator.language,
      });
      if (!result.ok) {
        if ("cancelled" in result) return;
        showStatus("error", `Could not import ${file.name}: ${result.error}`);
        return;
      }
      const summary = describeImport(file.name, result.dataset);
      if (dataset.names.length > 0 || dataset.records.length > 0) {
        clearStatus();
        replaceDataset(
          result.dataset,
          dataset.records.length > 0
            ? `${summary} It replaced ${dataset.records.length === 1 ? "the record that was there" : `the ${dataset.records.length} records that were there`}.`
            : summary,
        );
      } else {
        setDataset(result.dataset);
        showStatus("success", `${summary} Bind text or barcodes to them.`);
      }
      setRecordIndex(0);
      setSidebarTab("data");
    },
    [dataset, replaceDataset, showStatus, clearStatus, sheetPicker.pick],
  );

  /** Import dropped, pasted or selected files: images, or a page (or every page) of a PDF. */
  const importImages = useCallback(
    async (files: FileList | File[], dropPoint?: { x: number; y: number }) => {
      // Artwork landing on an untouched label names it after its file, once.
      let named = false;
      const nameFrom = (fileName: string) => {
        if (named) return undefined;
        named = true;
        const unique = (base: string) => uniqueName(loadLibrary(), base);
        return nameForImport(doc, dataset, fileName, unique) ?? undefined;
      };
      for (const file of Array.from(files)) {
        if (isDataFile(file)) {
          await importCsvData(file);
          continue;
        }
        if (isPdfFile(file)) {
          // A multi-page file asks which page first (pdfImport.ts).
          await importPdfFile(file, {
            doc,
            pick: pdfPicker.pick,
            addElement: (element) =>
              dispatch({ type: "addElement", element, name: nameFrom(file.name) }),
            openAsLabels: (docs) => {
              if (!flushAutosave()) return false;
              try {
                for (const each of docs) saveToLibrary(each);
              } catch (err) {
                setSaveError(err instanceof Error ? err.message : "Could not save.");
                return false;
              }
              setLibrary(blankId ? takePlaceOf(docs[0]!.id, blankId) : loadLibrary());
              setActiveId(docs[0]!.id);
              dispatch({ type: "load", doc: docs[0]! });
              return true;
            },
            uniqueName: (base) => uniqueName(loadLibrary(), base),
            showStatus,
            clearStatus,
            notify: toast.show,
          });
          continue;
        }
        if (!file.type.startsWith("image/")) {
          showStatus("error", `${file.name} is not an image or PDF.`);
          continue;
        }
        const imported = await readImageFile(file);
        if (!imported) {
          showStatus("error", `Could not read ${file.name}.`);
          continue;
        }
        const element = createImageElement(doc, imported);
        dispatch({
          type: "addElement",
          // A free spot, smaller if need be, rather than on top of the artwork.
          element: dropPoint ? placeAt(doc, element, dropPoint) : placeNew(doc, element),
          name: nameFrom(file.name),
        });
      }
    },
    [
      dispatch,
      doc,
      dataset,
      blankId,
      importCsvData,
      showStatus,
      clearStatus,
      flushAutosave,
      pdfPicker.pick,
      toast.show,
    ],
  );

  /*
   * Paste an image (a screenshot, "Copy image" in a browser) or a PDF file
   * copied in the file manager straight onto the label. Text pastes into form
   * fields are left alone, and a paste carrying no files is ignored.
   */
  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (target?.isContentEditable) return;
      const files = Array.from(event.clipboardData?.files ?? []);
      if (!files.length) return;
      event.preventDefault();
      void importImages(files);
    }

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [importImages]);

  const geometry = documentGeometry(doc);
  /** What the print checklist needs to know, wherever it is shown. */
  const printGuide = useMemo(
    () => ({
      widthIn: geometry.widthIn,
      heightIn: geometry.heightIn,
      route:
        printTarget === "text"
          ? ("text" as const)
          : directUsb
            ? ("usb" as const)
            : ("dialog" as const),
      printerName: directName,
      windows,
      // A phone has navigator.usb on Android, but nobody pairs a printer there.
      webUsb: isWebUsbSupported() && !isPhone(),
      usbPaired: directUsb,
      touch: coarse,
      dpi: doc.dpi,
    }),
    [
      geometry.widthIn,
      geometry.heightIn,
      printTarget,
      directUsb,
      directName,
      windows,
      coarse,
      doc.dpi,
    ],
  );

  /*
   * Content outside the label is clipped on print with no error and no trace,
   * which makes it the most dangerous failure mode here -- the design still
   * looks complete on screen. Surfaced rather than left to be discovered on a
   * printed label.
   */
  const clippedIds = useMemo(() => outOfBoundsIds(doc), [doc]);
  /** Every clipped element is on the label, only in a band the printer can't reach. */
  const bandOnly = useMemo(
    () => clippedIds.length > 0 && unprintableBandIds(doc).length === clippedIds.length,
    [doc, clippedIds],
  );

  /*
   * Selecting an element pulls the sidebar back to Design from the Data tab,
   * where clicking something otherwise appears to do nothing.
   *
   * Not from Printer: someone tuning an image's threshold while watching the
   * printer output chose that tab on purpose, and being thrown off it on every
   * click made that impossible. The Printer tab says what is selected and
   * offers the way back instead.
   */
  /** Set by the Data tab's Insert, whose new element is selected without leaving Data. */
  const stayOnData = useRef(false);
  useEffect(() => {
    const keepData = stayOnData.current;
    stayOnData.current = false;
    if (selectedIds.length > 0) {
      setSidebarTab((tab) => (tab === "printer" || (keepData && tab === "data") ? tab : "design"));
    }
  }, [selectedIds]);

  // The text element being edited inline, if it still exists (undo can remove it).
  const editingElement = useMemo(() => {
    const found = doc.elements.find((el) => el.id === editingId);
    return found && isTextElement(found) ? found : null;
  }, [doc, editingId]);

  /*
   * The stage fills the whole panel, with the label centred inside it as an
   * artboard. Sizing the stage to the label meant a pointer outside it produced
   * no events at all, and any fixed padding is an arbitrary guess about how far
   * outside a gesture might go. The whole panel is the drawable area.
   */
  // Notices and the caption sit in bands outside the canvas (useStageDock).
  const stageDock = useStageDock(stageRef);
  const fitScale = fitScaleFor(
    stageSize,
    { width: geometry.widthPx, height: geometry.heightPx },
    stageDock.fitMargin,
    FALLBACK_SCALE,
  );

  const scale = zoom === "fit" ? fitScale : zoom;
  // Ctrl/Cmd + "+" / "-" / "0", the same steps as the zoom buttons.
  useViewKeys(stageRef, (key) => {
    if (key === "fit") {
      setZoom("fit");
      setPan({ x: 0, y: 0 });
    } else setZoom((prev) => (key === "in" ? zoomIn : zoomOut)(prev === "fit" ? fitScale : prev));
  });
  const monoImage = useMonoView(resolvedDoc, monoView, scale);

  /*
   * The stage is always exactly the panel. Zooming in moves the view by panning
   * rather than by growing the stage and scrolling it: scrollbars on a design
   * canvas are awkward to use and eat space, and panning is what the gesture
   * vocabulary here already expects.
   */
  const stageWidth = stageSize.width;
  const stageHeight = stageSize.height;
  const offsetX = (stageWidth / scale - geometry.widthPx) / 2 + pan.x / scale;
  const offsetY = (stageHeight / scale - geometry.heightPx) / 2 + pan.y / scale;
  const contextMenu = useCanvasContextMenu({
    doc,
    selectedIds,
    clippedIds,
    dispatch,
    canvasRef: canvasKeys.ref,
    scale,
    offsetX,
    offsetY,
  });

  /*
   * Switching labels saves the current one first, so there is no explicit save
   * button to forget. Autosave is debounced, so every path that replaces the
   * open document flushes it before doing so -- otherwise edits made in the
   * last moment before the switch are silently dropped.
   */
  const handleOpen = useCallback(
    (next: LabelDocument) => {
      // Re-opening the open label would load its last saved copy, which can be
      // behind the editor, and would wipe the undo history for nothing.
      if (next.id === doc.id) return;
      // If the open label cannot be saved (storage full), leaving it would
      // throw its unsaved edits away. Stay; the save error is already shown.
      if (!flushAutosave()) return;
      setActiveId(next.id);
      dispatch({ type: "load", doc: next });
    },
    [dispatch, doc.id, flushAutosave],
  );

  /**
   * Save a newly made label (and its data) and open it, or report why it could
   * not be. With `replaceBlank`, it takes the place of an untouched blank label.
   */
  const createAndOpen = useCallback(
    (next: LabelDocument, data?: Dataset, replaceBlank = false) => {
      try {
        saveToLibrary(next);
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : "Could not save.");
        return;
      }
      if (data) saveDataset(next.id, data);
      const blank = replaceBlank && blankId !== next.id ? blankId : null;
      setLibrary(blank ? takePlaceOf(next.id, blank) : loadLibrary());
      dispatch({ type: "load", doc: next });
    },
    [dispatch, blankId],
  );

  const handleNew = useCallback(() => {
    if (!flushAutosave()) return;
    createAndOpen({
      ...createBlankLike(doc),
      name: nextUntitledName(loadLibrary()),
    });
  }, [createAndOpen, doc, flushAutosave]);

  const handleDuplicate = useCallback(() => {
    if (!flushAutosave()) return;
    // New id and a distinct name, otherwise the copy overwrites the original
    // on the next autosave. The data goes too: a copy that has lost its
    // variables' values prints its placeholders instead.
    const copy = { ...doc, id: nextId("doc"), name: uniqueName(loadLibrary(), `${doc.name} copy`) };
    createAndOpen(copy, dataset);
    // Next to its original, not at the far end of the list.
    setLibrary(placeAfter(copy.id, doc.id));
    // Said, and the name ready to type over: a copy usually wants its own.
    const notice = duplicateNotice(copy);
    const barcodes = notice.barcodeIds;
    toast.show({
      message: notice.message,
      action: barcodes.length
        ? {
            label: barcodes.length === 1 ? "Select barcode" : "Select barcodes",
            run: () => {
              setSidebarTab("design");
              dispatch({ type: "selectMany", ids: barcodes });
            },
          }
        : undefined,
    });
    setNameRequest((n) => n + 1);
  }, [createAndOpen, dataset, dispatch, doc, flushAutosave, toast.show]);

  /** Download every label, its data and the templates as one file. */
  const exportAllLabels = useCallback(() => {
    // The open label's newest edits can still be inside the autosave debounce.
    if (!flushAutosave()) return;
    const count = downloadBackup();
    toast.show({
      message: `Downloaded a backup of ${count} ${count === 1 ? "label" : "labels"}. Import it with Import backup… wherever you want them.`,
    });
  }, [flushAutosave, toast.show]);

  /** Merge a backup file into the library, never overwriting a saved label. */
  const importBackupText = useCallback(
    (fileName: string, text: string) => {
      const parsed = parseBackup(text);
      if (!parsed.ok) {
        showStatus("error", `Could not import ${fileName}: ${parsed.reason}`);
        return;
      }
      if (!flushAutosave()) return;
      let plan: ReturnType<typeof importBackup>;
      try {
        plan = importBackup(parsed.backup);
      } catch (err) {
        showStatus("error", err instanceof Error ? err.message : "Could not import the backup.");
        return;
      }
      userTemplates.reload();
      // A fresh browser (the app's new address) opens on an untouched blank
      // label; the first imported label takes its place instead of leaving a
      // stray empty one at the top of the list.
      const first = plan.importedIds[0];
      const stored = loadLibrary();
      if (blankId && first && stored[first]) {
        setActiveId(first);
        dispatch({ type: "load", doc: stored[first].doc });
        setLibrary(removeFromLibrary(blankId));
      } else {
        setLibrary(stored);
      }
      clearStatus();
      toast.show({ message: backupImportMessage(plan, parsed.skipped) });
    },
    [blankId, clearStatus, dispatch, flushAutosave, showStatus, toast.show, userTemplates.reload],
  );

  /** Open a .json label design as a label of its own, never over an existing one. */
  const importLabelFile = useCallback(
    async (file: File) => {
      const text = await file.text();
      // A whole-library backup picked here instead of under Labels → Backup.
      if (isBackupText(text)) {
        importBackupText(file.name, text);
        return;
      }
      const parsed = parseLabelFile(text);
      if (!parsed.ok) {
        showStatus("error", `Could not import ${file.name}: ${parsed.reason}`);
        return;
      }
      if (!flushAutosave()) return;
      // Never under an id already in use: see planImport.
      const plan = planImport(loadLibrary(), parsed.doc);
      if (plan.kind === "same") {
        handleOpen(plan.doc);
        if (blankId && blankId !== plan.doc.id) setLibrary(removeFromLibrary(blankId));
      } else createAndOpen(plan.doc, undefined, true);
      clearStatus();
      toast.show({
        message:
          plan.kind === "same"
            ? `“${plan.doc.name}” is already in your labels, unchanged. Opened it.`
            : plan.kind === "copy"
              ? `Imported as “${plan.doc.name}”. “${plan.clashesWith}” was left as it was.`
              : `Imported “${plan.doc.name}”.`,
      });
    },
    [
      createAndOpen,
      flushAutosave,
      handleOpen,
      blankId,
      toast.show,
      showStatus,
      clearStatus,
      importBackupText,
    ],
  );

  /**
   * Undo a delete: put the label back and, if it was open, reopen it. Returns
   * whether it was put back.
   */
  const restoreDeleted = useCallback(
    (snapshot: LabelSnapshot, reopen: boolean, placeholderId: string | null) => {
      try {
        restoreLabel(snapshot);
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : "Could not save.");
        return false;
      }
      const current = docRef.current;
      if (reopen && current.id !== snapshot.entry.doc.id) {
        // The blank label that stood in for it is not anyone's work; leaving it
        // behind would make Undo add a label rather than restore one.
        if (current.id === placeholderId && current.elements.length === 0) {
          removeFromLibrary(current.id);
        } else if (!flushAutosave()) {
          setLibrary(loadLibrary());
          return true;
        }
        setActiveId(snapshot.entry.doc.id);
        dispatch({ type: "load", doc: snapshot.entry.doc });
      }
      setLibrary(loadLibrary());
      return true;
    },
    [dispatch, flushAutosave],
  );

  /** Bring a label back from Recently deleted, and open it. */
  const restoreFromTrash = useCallback(
    (item: TrashItem) => {
      const snapshot = snapshotFromTrash(loadLibrary(), item);
      // An untouched blank label open now gives way to the restored one.
      if (!restoreDeleted(snapshot, true, blankId)) return;
      setTrash(removeFromTrash(item.entry.doc.id));
      toast.show({ message: `Restored “${snapshot.entry.doc.name || "Untitled label"}”.` });
    },
    [restoreDeleted, blankId, toast.show],
  );

  const handleDelete = useCallback(
    (id: string) => {
      const wasOpen = id === doc.id;
      const saved = snapshotLabel(id);
      // The open label's newest edits can still be inside the autosave debounce.
      const snapshot = saved && wasOpen ? { ...saved, entry: { ...saved.entry, doc } } : saved;
      const remaining = removeFromLibrary(id);
      setLibrary(remaining);

      let placeholderId: string | null = null;
      let docAfter = doc;
      if (wasOpen) {
        // Deleting the open label has to leave something on screen.
        const next = loadActive() ?? createBlankLike(doc);
        if (!remaining[next.id]) placeholderId = next.id;
        dispatch({ type: "load", doc: next });
        docAfter = next;
      }

      if (snapshot) {
        // Recovery after the notice has gone: see storage/trash.ts.
        setTrash(pushToTrash({ ...snapshot, deletedAt: Date.now() }));
        // Undone from the notice, or by Ctrl+Z like an element delete.
        labelUndo.arm(() => {
          if (restoreDeleted(snapshot, wasOpen, placeholderId)) {
            setTrash(removeFromTrash(id));
          }
        }, docAfter);
        toast.show({
          message: `Deleted “${snapshot.entry.doc.name || "Untitled label"}”.`,
          action: { label: "Undo", run: labelUndo.run },
          secondary: { label: "Recently deleted", run: () => showLibrary("trash") },
        });
      }
    },
    [dispatch, doc, labelUndo, restoreDeleted, showLibrary, toast.show],
  );

  // Print, with its confirmation: the run's and the label's problems, and the checklist.
  const printFlow = usePrintFlow({
    doc,
    resolvedDoc,
    dataset,
    recordIndex: recordIndexSafe,
    copies,
    route: printTarget,
    serialName: serial.name,
    onUsbBlocked: () => setWindowsHelpOpen(true),
    printGuide,
    reminder: printReminder,
    dispatch,
    showStatus,
    onJumpToRow: (row) => {
      setRecordIndex(row);
      setSidebarTab("data");
    },
    onExportPdf: () => exportPdfNow(),
  });
  const handlePrint = printFlow.print;

  /** Print the calibration label through one transport; resolves to an error, or null. */
  const testPrintVia = async (id: string): Promise<string | null> => {
    const transport = getTransport(id);
    if (!transport) return "That print route is unavailable.";
    try {
      const raster = await rasterizeDocument(createAlignmentDoc(doc));
      const result = await transport.print(raster, { copies: 1 });
      return result.ok ? null : (result.message ?? "Test print failed.");
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  };

  /** The Windows options card's actions, wherever it is shown. */
  const windowsHelpProps = {
    paperSize: paperSize(geometry.widthIn, geometry.heightIn),
    onPrintDialog: () => {
      setWindowsHelpOpen(false);
      setUsbSetupOpen(false);
      void handlePrint({ via: "dialog" });
    },
    onConnectSerial: serial.supported
      ? async () => {
          if (!(await serial.connect())) return;
          setWindowsHelpOpen(false);
          setUsbSetupOpen(false);
          toast.show({ message: "Serial port connected. Print now sends labels straight to it." });
          openPrinterSection("serial-printer");
        }
      : undefined,
    onTextQueue: () => {
      setWindowsHelpOpen(false);
      setUsbSetupOpen(false);
      openPrinterSection("text-queue");
    },
  };

  /** Export formats: the toolbar's Export menu, and the phone's More sheet. */
  const exportActions: ExportAction[] = [
    {
      id: "pdf",
      label: "PDF",
      hint: documentSheet(doc)
        ? "A full sheet, every label on its die-cut"
        : "Print-ready, exact physical size",
      run: async () => {
        if (!preflight.check(resolvedDoc, "Not exported")) return;
        showStatus("info", "Exporting PDF...", { sticky: true });
        try {
          await exportPdf(resolvedDoc);
          showStatus("success", "PDF exported.");
        } catch (err) {
          showStatus("error", `Export failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      },
    },
    {
      id: "png",
      label: "PNG",
      hint: "1-bit, native resolution",
      run: async () => {
        if (!preflight.check(resolvedDoc, "Not exported")) return;
        showStatus("info", "Exporting PNG...", { sticky: true });
        try {
          await exportPng(resolvedDoc);
          showStatus("success", "PNG exported.");
        } catch (err) {
          showStatus("error", `Export failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      },
    },
    {
      id: "zpl",
      label: "ZPL (.zpl)",
      hint: "For Zebra printers, with your ZPL printer settings",
      run: async () => {
        if (!preflight.check(resolvedDoc, "Not exported")) return;
        showStatus("info", "Exporting ZPL...", { sticky: true });
        try {
          await exportZpl(resolvedDoc, zplSettings());
          showStatus("success", "ZPL exported.");
        } catch (err) {
          showStatus("error", `Export failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      },
    },
    {
      id: "json",
      label: "JSON",
      hint: "The design, for re-import",
      // The design itself, bindings intact -- not the previewed record.
      run: () => exportJson(doc),
    },
    ...mergeExport.actions,
  ];
  /** The PDF export, offered beside the print checklist on phones and tablets. */
  const exportPdfNow = () => void exportActions.find((action) => action.id === "pdf")?.run();

  // How many distinct labels a click on Print produces; copies multiply it.
  const printCount =
    dataset.records.length > 0 && boundNames(doc).length > 0 ? dataset.records.length : 1;
  const printLabel = printButtonLabel({ records: printCount, copies });

  return (
    <div className="app">
      <header className="toolbar">
        <h1 className="visually-hidden">No BS Labels</h1>
        <LabelSwitcher
          library={library}
          live={doc}
          onOpen={handleOpen}
          onNew={handleNew}
          onDuplicate={handleDuplicate}
          onSaveTemplate={() => userTemplates.save(doc)}
          onShowAll={() => showLibrary("list")}
        />
        <DocNameField name={doc.name} dispatch={dispatch} selectRequest={nameRequest} />
        <PhoneTitle name={doc.name} onOpen={() => setMoreOpen("name")} />
        <SaveIndicator
          state={saveStatus.state}
          flashing={saveStatus.flashing}
          onExportJson={() => exportJson(doc)}
        />

        <div className="group history">
          <button
            type="button"
            onClick={() => dispatch({ type: "undo" })}
            disabled={!canUndo}
            title="Undo (Ctrl/Cmd+Z)"
          >
            <ToolIcon name="undo" />
            <span className="tool-label">Undo</span>
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: "redo" })}
            disabled={!canRedo}
            title="Redo (Ctrl/Cmd+Shift+Z)"
          >
            <ToolIcon name="redo" />
            <span className="tool-label">Redo</span>
          </button>
        </div>

        <div className="group settings">
          <SizePicker
            doc={doc}
            unit={unit}
            onPreset={(sizeId) => dispatch({ type: "setSize", sizeId })}
            onStock={(size) => dispatch({ type: "setStock", size })}
          />

          <OrientationToggle
            doc={doc}
            onChange={(orientation) => dispatch({ type: "setOrientation", orientation })}
          />
        </div>

        <ToolRow slot={toolSlot}>
          <button
            type="button"
            aria-pressed={tool === null}
            className={tool === null ? "active" : ""}
            onClick={() => setTool(null)}
            title="Select and move (V)"
          >
            <ToolIcon name="select" />
            <span className="tool-label">Select</span>
          </button>
          <button
            type="button"
            className={multiSelect ? "coarse-only active" : "coarse-only"}
            aria-pressed={multiSelect}
            onClick={() => setMultiSelect((on) => !on)}
            title="Taps add to the selection instead of replacing it (or long-press)"
          >
            Multi-select
          </button>
          <button type="button" onClick={addText} title="Add text (T)">
            <ToolIcon name="text" />
            <span className="tool-label">Text</span>
          </button>
          <button
            type="button"
            onClick={() => imageRef.current?.click()}
            title="Add an image or PDF (or drop or paste one on the label)"
          >
            <ToolIcon name="image" />
            <span className="tool-label">Image</span>
          </button>
          <input
            ref={imageRef}
            type="file"
            accept="image/*,application/pdf,.pdf"
            multiple
            hidden
            onChange={async (event) => {
              if (event.target.files) await importImages(event.target.files);
              event.target.value = "";
            }}
          />
          <ExportMenu
            label="Barcode"
            icon={<ToolIcon name="barcode" />}
            actions={[
              ...SYMBOLOGIES.map((symbology) => ({
                id: symbology,
                label: SYMBOLOGY_LABELS[symbology],
                hint: BARCODE_HINTS[symbology],
                run: () =>
                  dispatch({
                    type: "addElement",
                    element: placeNew(doc, createBarcodeElement(doc, symbology)),
                  }),
              })),
              {
                id: "wifi",
                label: "Wi-Fi QR",
                hint: "Lets a phone join your network by scanning it.",
                run: () =>
                  dispatch({
                    type: "addElement",
                    element: placeNew(doc, {
                      ...createBarcodeElement(doc, "qr"),
                      value: encodeWifi(EMPTY_WIFI),
                    }),
                  }),
              },
            ]}
          />
          {TOOLS.map(({ kind, label, hint }) => (
            <button
              key={kind}
              type="button"
              aria-pressed={tool === kind}
              className={tool === kind ? "active" : ""}
              onClick={() => setTool(tool === kind ? null : kind)}
              title={hint}
            >
              <ToolIcon name={kind} />
              <span className="tool-label">{label}</span>
            </button>
          ))}
        </ToolRow>

        <div className="group right">
          <ExportMenu label="Export" actions={exportActions} />
          {mergeExport.dialog}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title="Open a label (.json), add a PDF or image to this one, or load merge data (.csv, .xlsx, .ods)"
          >
            Import
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={IMPORT_ACCEPT}
            hidden
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              const kind = importKind(file);
              if (kind === "label") await importLabelFile(file);
              else if (kind === "artwork") await importImages([file]);
              else if (kind === "data") await importCsvData(file);
              else
                showStatus(
                  "error",
                  `Could not import ${file.name}. Import takes ${IMPORT_TYPES_TEXT}.`,
                );
            }}
          />

          <label htmlFor="copies">Copies</label>
          <input
            id="copies"
            type="number"
            min={1}
            max={99}
            value={copies}
            onChange={(event) => setCopies(Math.max(1, Number(event.target.value) || 1))}
          />
          <PrintTips {...printGuide} onExportPdf={() => exportPdfNow()} />
          {/* Beside Print, where people look for it; it used to be three
              scrolls down the Printer tab. Not shown where USB cannot work. */}
          {!usb.notice && (
            <button
              type="button"
              className={`usb-button${directUsb ? " connected" : ""}`}
              aria-haspopup="dialog"
              aria-label={
                printTarget === "usb"
                  ? `USB printer: ${usb.device?.productName ?? "connected"}`
                  : printTarget === "serial"
                    ? `Serial printer: ${serial.name ?? "connected"}`
                    : "Connect a USB printer"
              }
              title={
                directUsb
                  ? `${directName} connected`
                  : windows
                    ? "Printing from Windows: your options"
                    : "Connect a USB label printer: print with no dialog"
              }
              onClick={() => setUsbSetupOpen(true)}
            >
              <ToolIcon name="usb" />
              <span className="usb-button-text">{printTarget === "serial" ? "Serial" : "USB"}</span>
            </button>
          )}
          {usbSetupOpen && (
            <UsbSetupDialog
              usb={usb}
              notify={toast.show}
              onClose={() => {
                usb.clearError();
                setUsbSetupOpen(false);
              }}
              onOpenSettings={() => openPrinterSection("direct-usb")}
              windowsHelp={windowsHelpProps}
              serial={serial}
              onOpenSerialSettings={() => openPrinterSection("serial-printer")}
            />
          )}
          {windowsHelpOpen && (
            <Modal
              title="Print from Windows"
              onClose={() => setWindowsHelpOpen(false)}
              className="preview-modal-inner usb-setup"
            >
              <WindowsPrintHelp {...windowsHelpProps} blocked />
            </Modal>
          )}
          <button
            type="button"
            className="primary"
            aria-label={`${printLabel}${routeTag}`}
            onClick={() => void handlePrint()}
            title={
              directUsb
                ? "Send straight to the connected printer, no dialog"
                : "Open the system print dialog"
            }
          >
            {printLabel.replace(/ labels$/, "")}
            {/* Dropped from 721–1439px so the toolbar keeps one row; the name keeps it. */}
            {printLabel.endsWith(" labels") && <span className="print-noun"> labels</span>}
            {/* Below 1440px the plug's green dot says USB; the name still does. */}
            {routeTag && <span className="print-route-tag">{routeTag}</span>}
          </button>
          {/* The little arrow beside Print: the other ways to print this. */}
          {(printCount > 1 || printTarget !== "dialog") && (
            <ExportMenu
              label=""
              ariaLabel="More print options"
              actions={[
                ...(printCount > 1
                  ? [
                      {
                        id: "current",
                        label: "Print this record only",
                        hint: `Record ${recordIndexSafe + 1} of ${dataset.records.length}, as previewed${copies > 1 ? `, ${copies} copies` : ""}`,
                        run: () => handlePrint({ only: "current" }),
                      },
                    ]
                  : []),
                ...(printTarget !== "dialog"
                  ? [
                      {
                        id: "dialog",
                        label: "Print with the system dialog",
                        hint:
                          printTarget === "text"
                            ? "The label as an image, to any printer, instead of ZPL text"
                            : `To any printer, instead of straight to ${directName}`,
                        run: () => handlePrint({ via: "dialog" }),
                      },
                    ]
                  : []),
              ]}
            />
          )}
          {/* Phone widths only: opens the settings and file actions it hides. */}
          <button
            type="button"
            className="more-toggle"
            aria-haspopup="dialog"
            onClick={() => setMoreOpen("menu")}
          >
            More
          </button>
          <button
            type="button"
            className="help-button"
            onClick={() => setShortcutsOpen(true)}
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
          >
            ?
          </button>
        </div>
        <div ref={setToolSlot} className="toolbar-phone-tools" />
      </header>

      <div className="body">
        <main
          className={dragOver ? "stage-area drag-over" : "stage-area"}
          ref={stageRef}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={async (event) => {
            event.preventDefault();
            setDragOver(false);
            if (!event.dataTransfer.files.length) return;
            // Where on the label it was dropped, in label pixels.
            const canvas = event.currentTarget.querySelector(".stage-canvas");
            const rect = canvas?.getBoundingClientRect();
            const point = rect && {
              x: (event.clientX - rect.left) / scale - offsetX,
              y: (event.clientY - rect.top) / scale - offsetY,
            };
            await importImages(event.dataTransfer.files, point);
          }}
        >
          <div className="stage-meta">
            {stockUse(doc) && <>{stockUse(doc)} &middot; </>}
            {formatDimensions(geometry.widthIn, geometry.heightIn)} &middot; {geometry.widthPx}{" "}
            &times; {geometry.heightPx} px @ {doc.dpi} DPI
            {monoView && <> &middot; 1-bit view</>}
          </div>
          {/*
            Wrapper sized to the scaled label so the inline text editor can be
            absolutely positioned over the exact Konva coordinates.
          */}
          <div
            ref={canvasKeys.ref}
            className="stage-canvas"
            style={{ width: stageWidth, height: stageHeight }}
            tabIndex={0}
            role="application"
            aria-label="Label canvas"
            aria-describedby="canvas-help"
            onKeyDown={canvasKeys.onKeyDown}
          >
            <LabelCanvas
              doc={resolvedDoc}
              selectedIds={selectedIds}
              clippedIds={clippedIds}
              editingId={editingId}
              onEditStart={startEditing}
              scale={scale}
              stageWidth={stageWidth}
              stageHeight={stageHeight}
              offsetX={offsetX}
              offsetY={offsetY}
              onPanBy={(dx, dy) => setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }))}
              tool={tool}
              onToolUsed={() => setTool(null)}
              onContextMenuAt={contextMenu.openAtPointer}
              dispatch={dispatch}
              monoImage={monoImage}
              multiSelect={multiSelect}
              onViewChange={(nextZoom, nextPan) => {
                setZoom(nextZoom);
                setPan(nextPan);
              }}
            />
            {editingElement && (
              <InlineTextEditor
                element={editingElement}
                scale={scale}
                offsetX={offsetX}
                offsetY={offsetY}
                onChange={(text) =>
                  dispatch({
                    type: "update",
                    id: editingElement.id,
                    patch: { text },
                    transient: true,
                  })
                }
                onCommit={() => {
                  setEditingId(null);
                  canvasKeys.refocus();
                }}
              />
            )}
          </div>

          <p id="canvas-help" className="visually-hidden">
            Tab and Shift+Tab select elements, arrow keys move them, Enter edits text. With a shape
            tool chosen, Enter places a shape. Press question mark for all shortcuts.
          </p>
          <SelectionAnnouncer doc={resolvedDoc} selectedIds={selectedIds} />
          {contextMenu.element}
          {doc.elements.length === 0 && tool === null && (
            <EmptyState
              doc={doc}
              dispatch={dispatch}
              onVariables={(names, sample) =>
                setDataset((prev) => addVariables(prev, names, sample))
              }
              onImportFiles={importImages}
              userTemplates={userTemplates.templates}
              onDeleteTemplate={userTemplates.remove}
            />
          )}

          <div className="zoom-controls">
            <button
              type="button"
              className={monoView ? "mono-toggle active" : "mono-toggle"}
              aria-pressed={monoView}
              onClick={() => setMonoView((on) => !on)}
              title="Show the label exactly as the printer will burn it: 1 bit, dithered, at the printer's resolution"
            >
              1-bit view
            </button>
            {/* A view preference, like zoom and the 1-bit view, so it lives here
                rather than in the toolbar, which it pushed onto a second row.
                The phone has its own in the More sheet. */}
            <label className="unit-picker" title="Unit used for positions and sizes">
              <span>Units</span>
              <select value={unit} onChange={(event) => setUnit(event.target.value as DisplayUnit)}>
                {DISPLAY_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              // Functional update: clicking quickly otherwise reads the same
              // rendered scale each time and several clicks collapse into one.
              onClick={() => setZoom((prev) => zoomOut(prev === "fit" ? fitScale : prev))}
              title="Zoom out"
              aria-label="Zoom out"
            >
              &minus;
            </button>
            <output className="zoom-value" aria-label="Zoom level">
              {zoomLabel(scale)}
            </output>
            <button
              type="button"
              onClick={() => setZoom((prev) => zoomIn(prev === "fit" ? fitScale : prev))}
              title="Zoom in"
              aria-label="Zoom in"
            >
              +
            </button>
            <button
              type="button"
              className={zoom === "fit" ? "zoom-fit active" : "zoom-fit"}
              aria-pressed={zoom === "fit"}
              onClick={() => {
                setZoom("fit");
                // Fit doubles as "I have panned somewhere and lost the label".
                setPan({ x: 0, y: 0 });
              }}
              title="Fit the label to the window, and recenter it (Ctrl/Cmd+0)"
            >
              Fit
            </button>
          </div>

          {/*
            Overlaid rather than stacked below the canvas. These messages appear
            and disappear as you work, and in the flow they changed the measured
            size of the stage area -- which recomputes the canvas scale and makes
            the label visibly jump. An overlay cannot disturb the layout it
            floats over.
          */}
          <div className="stage-messages">
            {clippedIds.length > 0 && (
              <div className="warning">
                <span>
                  {bandOnly
                    ? clippedIds.length === 1
                      ? "1 element sits where the printer can’t print."
                      : `${clippedIds.length} elements sit where the printer can’t print.`
                    : `${clippedIds.length} element${clippedIds.length === 1 ? "" : "s"} extend${clippedIds.length === 1 ? "s" : ""} past the label and will be cut off when printed.`}
                </span>
                {/*
                  These buttons are the only handles on a strayed element: the
                  canvas is sized to the label, so anything lying fully outside it
                  cannot be clicked at all.
                */}
                <button
                  type="button"
                  onClick={() => dispatch({ type: "selectMany", ids: clippedIds })}
                >
                  Select
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: "clampIntoBounds", ids: clippedIds })}
                >
                  Move onto label
                </button>
              </div>
            )}
            {preflight.warning && (
              <PreflightWarning
                {...preflight.warning}
                onSelect={(ids) => dispatch({ type: "selectMany", ids })}
                onDismiss={preflight.dismiss}
              />
            )}
          </div>

          {/*
            Notices sit in the canvas's top-right corner, under Print and the
            USB button that most of them answer. Not over the sidebar: its tabs
            are what you reach for next ("Printer connected" -> Printer).
            Warnings about the label itself stay in the dock below it.
          */}
          <div className="stage-notices">
            <StatusBar message={status} onDismiss={clearStatus} />
            <StatusBar
              message={
                saveError ? { id: 0, severity: "error", text: saveError, autoClearMs: null } : null
              }
              onDismiss={() => setSaveError(null)}
            />
            <Toast toast={toast.toast} dismiss={toast.dismiss} />
            <UpdateNotice update={appUpdate} />
            <IntroCard />
          </div>
        </main>

        {!narrow && <SidebarResizer sidebar={sidebarWidth} />}
        <aside
          id="sidebar"
          className={sheet.dragging ? "sidebar dragging" : "sidebar"}
          ref={sidebarRef}
          data-sheet={sheet.snap}
          style={narrow ? undefined : sidebarWidth.style}
        >
          <SheetHandle sheet={sheet} />
          <EditingBar doc={doc} selectedIds={selectedIds} tab={sidebarTab} />
          <div
            className="sidebar-tabs"
            role="tablist"
            onKeyDown={(event) => tablistKeyDown(event, SIDEBAR_TABS, sidebarTab, setSidebarTab)}
          >
            <button
              type="button"
              role="tab"
              id="tab-design"
              aria-controls="sidebar-panel"
              aria-selected={sidebarTab === "design"}
              tabIndex={sidebarTab === "design" ? 0 : -1}
              className={sidebarTab === "design" ? "active" : ""}
              onClick={() => setSidebarTab("design")}
            >
              Design
            </button>
            <button
              type="button"
              role="tab"
              id="tab-data"
              aria-controls="sidebar-panel"
              aria-selected={sidebarTab === "data"}
              tabIndex={sidebarTab === "data" ? 0 : -1}
              className={sidebarTab === "data" ? "active" : ""}
              onClick={() => setSidebarTab("data")}
            >
              Data{dataset.names.length > 0 ? ` (${dataset.records.length})` : ""}
            </button>
            <button
              type="button"
              role="tab"
              id="tab-printer"
              aria-controls="sidebar-panel"
              aria-selected={sidebarTab === "printer"}
              tabIndex={sidebarTab === "printer" ? 0 : -1}
              className={sidebarTab === "printer" ? "active" : ""}
              onClick={() => setSidebarTab("printer")}
            >
              Printer
            </button>
            <button
              type="button"
              role="tab"
              id="tab-labels"
              aria-controls="sidebar-panel"
              aria-selected={sidebarTab === "labels"}
              tabIndex={sidebarTab === "labels" ? 0 : -1}
              className={sidebarTab === "labels" ? "active" : ""}
              onClick={() => setSidebarTab("labels")}
            >
              Labels
            </button>
          </div>

          <div role="tabpanel" id="sidebar-panel" aria-labelledby={`tab-${sidebarTab}`}>
            {sidebarTab === "labels" ? (
              <LibraryPanel
                library={library}
                live={doc}
                trash={trash}
                onOpen={handleOpen}
                onNew={handleNew}
                onDuplicate={handleDuplicate}
                onDelete={handleDelete}
                onReorder={(ids) => setLibrary(reorderLibrary(ids))}
                onRestore={restoreFromTrash}
                onUndoDelete={labelUndo.run}
                onExportAll={exportAllLabels}
                onImportBackup={(file) =>
                  void file.text().then((text) => importBackupText(file.name, text))
                }
                reveal={libraryReveal}
              />
            ) : sidebarTab === "data" ? (
              <MergePanel
                doc={doc}
                dataset={dataset}
                onDatasetChange={setDataset}
                onDatasetReplace={replaceDataset}
                pickSheet={sheetPicker.pick}
                recordIndex={recordIndexSafe}
                onRecordIndexChange={setRecordIndex}
                onShowDesign={() => setSidebarTab("design")}
                onInsertVariable={(name) => {
                  // Stays on Data, so several variables go on in a row.
                  stayOnData.current = true;
                  const element = createBoundText(doc, name, record?.[name]);
                  dispatch({ type: "addElement", element });
                }}
              />
            ) : sidebarTab === "design" ? (
              <>
                <LayersPanel
                  doc={doc}
                  selectedIds={selectedIds}
                  clippedIds={clippedIds}
                  dispatch={dispatch}
                />
                {selectedElements.length > 1 ? (
                  <MultiInspector
                    elements={selectedElements}
                    unit={unit}
                    dpi={doc.dpi}
                    dispatch={dispatch}
                  />
                ) : selected && isTextElement(selected) ? (
                  <Inspector
                    element={selected}
                    unit={unit}
                    dpi={doc.dpi}
                    variables={dataset.names}
                    preview={preview}
                    dispatch={dispatch}
                  />
                ) : selected && isShapeElement(selected) ? (
                  <ShapeInspector
                    element={selected}
                    unit={unit}
                    dpi={doc.dpi}
                    dispatch={dispatch}
                  />
                ) : selected && isImageElement(selected) ? (
                  <ImageInspector
                    element={selected}
                    unit={unit}
                    dpi={doc.dpi}
                    dispatch={dispatch}
                    monoView={monoView}
                    onShowMonoView={() => setMonoView(true)}
                  />
                ) : selected && isBarcodeElement(selected) ? (
                  <BarcodeInspector
                    doc={doc}
                    element={selected}
                    unit={unit}
                    dpi={doc.dpi}
                    variables={dataset.names}
                    preview={preview}
                    dispatch={dispatch}
                  />
                ) : (
                  <div className="empty">
                    <p>Nothing selected.</p>
                    <p className="hint">{nothingSelectedHint(coarse)}</p>
                  </div>
                )}
              </>
            ) : (
              <>
                {/*
            The preview lives beside the printing controls rather than the
            toolbar: it answers "what will come out", which is a question you
            ask while adjusting the printer, not while drawing.
          */}
                {selectedIds.length > 0 && (
                  <p className="hint selection-note">
                    {selectedIds.length === 1
                      ? "An element is selected."
                      : `${selectedIds.length} elements are selected.`}{" "}
                    <button type="button" className="link" onClick={() => setSidebarTab("design")}>
                      Edit in Design
                    </button>
                  </p>
                )}
                <PrinterResolution dpi={printerDpi} onChange={setPrinterDpi} />
                <div className="preview-panel">
                  <div className="panel-head">
                    <h2>1-bit view</h2>
                    <button type="button" onClick={() => setShowPreview((value) => !value)}>
                      {showPreview ? "Hide" : "Show"}
                    </button>
                  </div>
                  {showPreview ? (
                    <>
                      <p className="hint">
                        Exactly what gets burned &mdash; 1 bit, no gray. {enlargeHint(coarse)}
                      </p>
                      <MonoPreview
                        doc={resolvedDoc}
                        displayWidth={220}
                        onExpand={() => setPreviewExpanded(true)}
                      />
                    </>
                  ) : (
                    <p className="hint">
                      Show the 1-bit view: exactly what the printer will produce.
                    </p>
                  )}
                </div>

                <PrinterPanel
                  usb={usb}
                  receiptStock={isReceiptWidth(geometry.widthPx, geometry.dpi)}
                  printableWidthMm={
                    ((geometry.widthPx - 2 * geometry.unprintableXPx) / geometry.dpi) * 25.4
                  }
                  onShowSetup={() => setUsbSetupOpen(true)}
                  notify={toast.show}
                  onTestPrint={() => testPrintVia("webusb")}
                />
                <SerialPanel
                  serial={serial}
                  receiptStock={isReceiptWidth(geometry.widthPx, geometry.dpi)}
                  printableWidthMm={
                    ((geometry.widthPx - 2 * geometry.unprintableXPx) / geometry.dpi) * 25.4
                  }
                  notify={toast.show}
                  onTestPrint={() => testPrintVia("webserial")}
                />
                {/* Windows only: elsewhere the browser reaches the printer directly. */}
                {windows && (
                  <TextQueuePanel
                    receiptStock={isReceiptWidth(geometry.widthPx, geometry.dpi)}
                    printableWidthMm={
                      ((geometry.widthPx - 2 * geometry.unprintableXPx) / geometry.dpi) * 25.4
                    }
                    notify={toast.show}
                    onTestPrint={() => testPrintVia("zpl-text")}
                    onChange={setTextQueue}
                  />
                )}
                {/* After Direct USB, so Connect printer is in view at 900px tall. */}
                <PrintGuide
                  checklist={printGuide}
                  reminder={printReminder.enabled}
                  onReminderChange={printReminder.setEnabled}
                  onExportPdf={() => exportPdfNow()}
                />
                <div className="printer-panel">
                  <h2>Diagnostics</h2>
                  <button
                    type="button"
                    onClick={() => {
                      // On a label of its own: stamped onto the open one, it
                      // covered the artwork being worked on.
                      if (!flushAutosave()) return;
                      const blank = {
                        ...createBlankLike(doc),
                        name: uniqueName(loadLibrary(), "Test pattern"),
                      };
                      const element = createTestPatternElement(blank);
                      if (!element) return;
                      createAndOpen({ ...blank, elements: [element] });
                      setSidebarTab("design");
                      toast.show({
                        message: `Opened “${blank.name}” as a new label. “${doc.name}” is unchanged.`,
                      });
                    }}
                  >
                    Open test pattern
                  </button>
                  <p className="hint">
                    Opens a new label with a tonal ramp and step wedge, for checking which grays
                    survive 1-bit conversion at your darkness setting.
                  </p>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {previewExpanded && (
        <Modal
          title={
            <>
              1-bit view &mdash; {geometry.widthPx} &times; {geometry.heightPx} px @ {doc.dpi} DPI
            </>
          }
          onClose={() => setPreviewExpanded(false)}
        >
          <p className="hint">
            Exactly the pixels that get burned. Set the print dialog to &ldquo;Actual size&rdquo; or
            output will be rescaled.
          </p>
          {/* Rendered at 1:1 device pixels, which is the only honest way to
              judge 1-bit output; the container scrolls rather than scaling.
              Focusable so it can be scrolled from the keyboard. */}
          <div
            className="preview-modal-scroll"
            tabIndex={0}
            role="region"
            aria-label="Full-size 1-bit view"
          >
            <MonoPreview doc={resolvedDoc} displayWidth={geometry.widthPx} />
          </div>
        </Modal>
      )}
      {moreOpen && (
        <MoreSheet
          doc={doc}
          dispatch={dispatch}
          unit={unit}
          onUnitChange={setUnit}
          copies={copies}
          onCopiesChange={setCopies}
          exportActions={exportActions}
          labelActions={labelSwitcherActions({
            library,
            live: doc,
            onOpen: handleOpen,
            onNew: handleNew,
            onDuplicate: handleDuplicate,
            onSaveTemplate: () => userTemplates.save(doc),
            onShowAll: () => showLibrary("list"),
          })}
          onImport={() => fileRef.current?.click()}
          onHelp={() => setShortcutsOpen(true)}
          focusName={moreOpen === "name"}
          onClose={() => setMoreOpen(false)}
        />
      )}
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      <ConfirmDialog pending={confirm.pending} answer={confirm.answer} />
      {printFlow.dialog}
      {pdfPicker.dialog}
      {sheetPicker.dialog}
    </div>
  );
}
