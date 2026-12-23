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
import { useEditor, type EditorAction } from "../editor/store.ts";
import { createBlankLike, documentDpi, nextId } from "../editor/operations.ts";
import { outOfBoundsIds, unprintableBandIds } from "../editor/bounds.ts";
import { rasterizeDocument } from "../raster/index.ts";
import { boundNames, resolveDocument, type Dataset } from "../core/merge.ts";
import { loadDataset, saveDataset } from "../storage/dataset.ts";
import { parseCsv } from "../editor/csv.ts";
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
import { IMPORT_ACCEPT, importTypesText, importKind } from "../editor/importKind.ts";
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
import { HANDOFF_HASH } from "../storage/handoff.ts";
import type { MergePlan } from "../cloud/merge.ts";
import type { SignInReturn } from "../cloud/signIn.ts";
import { keepSavedLabels } from "../storage/keep.ts";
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
import { readProductList } from "../editor/productList.ts";
import { applyTemplate, productListTemplate } from "../editor/templates.ts";
import { useSheetPicker } from "./SheetPicker.tsx";
import { InlineTextEditor } from "./InlineTextEditor.tsx";
import { useElementSize } from "./useElementSize.ts";
import { Toast, useToast } from "./Toast.tsx";
import { useAppUpdate } from "./appUpdate.ts";
import { TestCopyBar } from "./TestCopyBar.tsx";
import { UpdateNotice } from "./UpdateNotice.tsx";
import { IntroCard } from "./IntroCard.tsx";
import { PreflightWarning, usePreflight } from "./Preflight.tsx";
import { ConfirmDialog, useConfirm } from "./ConfirmDialog.tsx";
import { SaveIndicator, useSaveShortcut, useSaveStatus } from "./SaveIndicator.tsx";
import { useDisplayUnit } from "./useDisplayUnit.ts";
import { useStatus } from "./status.ts";
import { useLabelLink } from "./labelLink.ts";
import { useWebMcp } from "./useWebMcp.ts";
import { StatusBar } from "./StatusBar.tsx";
import { usePersistentFlag } from "./usePersistentFlag.ts";
import { useMonoView } from "./MonoOverlay.tsx";
import { OrientationToggle } from "./OrientationToggle.tsx";
import { SizePicker } from "./SizePicker.tsx";
import { printButtonLabel, printButtonShort } from "./printMessages.ts";
import { placeAt, placeNew } from "../editor/placement.ts";
import { fitScale as fitScaleFor, zoomIn, zoomLabel, zoomOut } from "./zoom.ts";
import { useRevealInspector } from "./useRevealInspector.ts";
import { useRevealSelection } from "./useRevealSelection.ts";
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
import { isTextQueueEnabled, TEXT_QUEUE_PRINTER } from "../transports/textqueue/index.ts";
import { portIdentity } from "../transports/webserial/index.ts";
import {
  isReceiptDoc,
  reportConnected,
  reportPrintCrash,
  reportTestPrint,
} from "./printerStats.ts";
import { PrinterStatsNotice, PrinterStatsSetting, useTelemetryChoice } from "./PrinterStats.tsx";
import { TELEMETRY_BUILD } from "../site/telemetry.ts";
import { countAction, editAction } from "../site/usageStats.ts";
import { FeedbackAsk, useFeedback } from "./Feedback.tsx";
import { isWindows } from "../transports/webusb/windows.ts";
import { useDatasetUndo } from "./useDatasetUndo.ts";
import { labelForDroppedFile, useDroppedFiles } from "./droppedFiles.ts";
import { importPdfFile } from "./pdfImport.ts";
import { useCloudSync } from "./useCloudSync.ts";
import { useFolderSync } from "./useFolderSync.ts";
import { usePdfPagePicker } from "./PdfPagePicker.tsx";
import { duplicateNotice, isUntouchedLabel, nameForImport } from "./labelLifecycle.ts";
import { useLabelUndo } from "./useLabelUndo.ts";
import { usePrinterDpi } from "./printerDpi.ts";
import { PrinterResolution } from "./PrinterResolution.tsx";
import { SidebarResizer, useSidebarWidth } from "./SidebarResizer.tsx";
import { NARROW_QUERY, useMediaQuery } from "./useMediaQuery.ts";
import type { MessageId } from "../i18n/index.ts";
import { useLocale, useT } from "../i18n/react.ts";
import { landingPage } from "../site/links.ts";

const SIDEBAR_TABS = ["design", "data", "printer", "labels"] as const;

/** Drawing tools, in toolbar order. Each is drag-to-draw on the canvas. */
const TOOLS = [
  { kind: "rect", label: "app.tool.rect", hint: "app.tool.rectTitle" },
  { kind: "ellipse", label: "app.tool.ellipse", hint: "app.tool.ellipseTitle" },
  { kind: "line", label: "app.tool.line", hint: "app.tool.lineTitle" },
  { kind: "arrow", label: "app.tool.arrow", hint: "app.tool.arrowTitle" },
  { kind: "freehand", label: "app.tool.pen", hint: "app.tool.penTitle" },
] as const satisfies readonly { kind: string; label: MessageId; hint: MessageId }[];

/** Single-key tool shortcuts. `null` is the select/move tool. */
/** What each symbology is actually for, since the names alone do not say. */
const BARCODE_HINTS: Record<Symbology, MessageId> = {
  code128: "app.barcode.code128",
  ean13: "app.barcode.ean13",
  qr: "app.barcode.qr",
  code39: "app.barcode.code39",
  itf14: "app.barcode.itf14",
  gs1_128: "app.barcode.gs1_128",
  datamatrix: "app.barcode.datamatrix",
  pdf417: "app.barcode.pdf417",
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

/** The transports a Printer tab section's Test print goes through, by stats name. */
const TEST_ROUTES = {
  webusb: "usb",
  webserial: "serial",
  "zpl-text": "textqueue",
} as const;
type TestRoute = keyof typeof TEST_ROUTES;

/** What each export action counts as in the usage stats. */
const EXPORT_KIND: Partial<Record<string, "pdf" | "png" | "zpl" | "json">> = {
  pdf: "pdf",
  "pdf-run": "pdf",
  png: "png",
  "png-run": "png",
  zpl: "zpl",
  "zpl-run": "zpl",
  json: "json",
};

export function App({ signInReturn = null }: { signInReturn?: SignInReturn | null }) {
  const t = useT();
  const locale = useLocale();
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
  const {
    doc,
    selected,
    selectedElements,
    selectedIds,
    dispatch: edit,
    canUndo,
    canRedo,
    history,
  } = useEditor(initialDoc);
  /** Every edit goes through here, so the usage stats can count what gets added. */
  const dispatch = useCallback(
    (action: EditorAction) => {
      const counted = editAction(action);
      if (counted) countAction(counted.name, counted.kind);
      edit(action);
    },
    [edit],
  );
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
  // Printer stats (docs/telemetry.md): which printer was picked, never a label.
  const usb = useUsbPrinter((device) => reportConnected("usb", device, isReceiptDoc(doc)));
  const usbConnected = usb.device !== null;
  /**
   * ZPL exports use the settings USB printing would: the plugged-in printer's,
   * if any, and the toolbar's Copies as each label's ^PQ quantity.
   */
  const zplSettings = () => ({ ...loadProfile(usb.device).zpl, copies });
  const serial = useSerialPrinter((port) =>
    reportConnected("serial", portIdentity(port), isReceiptDoc(doc)),
  );
  const [usbSetupOpen, setUsbSetupOpen] = useState(false);
  const openUsbSetup = () => {
    countAction("usb_help_opened");
    setUsbSetupOpen(true);
  };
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
      ? (usb.device?.productName ?? t("app.print.theUsbPrinter"))
      : printTarget === "serial"
        ? (serial.name ?? t("app.print.theSerialPort"))
        : null;
  /** What the Print button says it goes through. Sheet stock always uses the dialog. */
  const routeTag =
    documentSheet(doc) !== null
      ? ""
      : printTarget === "usb"
        ? ` ${t("app.print.route.usb")}`
        : printTarget === "serial"
          ? ` ${t("app.print.route.serial")}`
          : printTarget === "text"
            ? ` ${t("app.print.route.zpl")}`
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
  const feedback = useFeedback(toast.show);
  const appUpdate = useAppUpdate(
    useCallback(
      () => toast.show({ message: t("app.offlineReady"), background: true }),
      [toast.show, t],
    ),
  );
  const userTemplates = useUserTemplates(toast.show);
  const stats = useTelemetryChoice();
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
    onStatus: (message, tone) => {
      if (message === null) clearStatus();
      else showStatus(tone, message);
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
      keepSavedLabels();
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
   * After a product list is imported onto an empty label: offer a label with
   * its name, price and barcode columns already in place (productList.ts).
   */
  const offerProductLabels = useCallback(
    (imported: Dataset) => {
      const target = docRef.current;
      const list = target.elements.length === 0 ? readProductList(imported) : null;
      if (!list) return;
      toast.show({
        message: t("app.import.products", { count: list.dataset.records.length }),
        action: {
          label: t("app.import.makeProductLabels"),
          run: () => {
            if (docRef.current.id !== target.id) return;
            countAction("template_picked", "data");
            clearStatus();
            dispatch({
              type: "replace",
              doc: applyTemplate(docRef.current, productListTemplate(list)),
            });
            setDataset(list.dataset);
            setRecordIndex(0);
          },
        },
        durationMs: 30_000,
      });
    },
    [dispatch, setDataset, setRecordIndex, toast.show, clearStatus, t],
  );

  /**
   * Load a CSV or spreadsheet as the open label's merge data. The one path for
   * a data file dropped or pasted on the canvas and for the toolbar's Import;
   * the Data tab's own Import reads files the same way (readDataFile) and
   * replaces the same way. Replacing data that was already there can be undone.
   */
  const importCsvData = useCallback(
    async (file: File) => {
      countAction("import", "data");
      const result = await readDataFile(file, {
        pickSheet: sheetPicker.pick,
        locale: navigator.language,
      });
      if (!result.ok) {
        if ("cancelled" in result) return;
        showStatus("error", t("app.import.failed", { file: file.name, error: result.error }));
        return;
      }
      const summary = describeImport(file.name, result.dataset);
      if (dataset.names.length > 0 || dataset.records.length > 0) {
        clearStatus();
        replaceDataset(
          result.dataset,
          dataset.records.length > 0
            ? t("app.import.dataReplaced", { summary, count: dataset.records.length })
            : summary,
        );
      } else {
        setDataset(result.dataset);
        showStatus("success", t("app.import.dataLoaded", { summary }));
      }
      setRecordIndex(0);
      setSidebarTab("data");
      offerProductLabels(result.dataset);
    },
    [dataset, offerProductLabels, replaceDataset, showStatus, clearStatus, sheetPicker.pick, t],
  );

  /** Import dropped, pasted or selected files: images, or a page (or every page) of a PDF. */
  const importImages = useCallback(
    async (
      files: FileList | File[],
      dropPoint?: { x: number; y: number },
      /** Came from the landing page: a PDF never goes on a label someone was working on. */
      fromLanding = false,
    ) => {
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
          countAction("import", "pdf");
          // A multi-page file asks which page first (pdfImport.ts).
          // The PDF decides the label's size on the untouched 4x6 the editor
          // starts with, but not on a size someone chose, or for one of several files.
          const startLabel = blankId !== null && doc.sizeId === "4x6" && files.length === 1;
          await importPdfFile(file, {
            doc,
            ownSize:
              fromLanding || startLabel ? { blank: blankId !== null, printerDpi } : undefined,
            pick: pdfPicker.pick,
            addElement: (element) =>
              dispatch({ type: "addElement", element, name: nameFrom(file.name) }),
            openAsLabels: (docs) => {
              if (!flushAutosave()) return false;
              try {
                for (const each of docs) saveToLibrary(each);
              } catch (err) {
                setSaveError(err instanceof Error ? err.message : t("app.saveFailed"));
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
          showStatus("error", t("app.import.notImage", { file: file.name }));
          continue;
        }
        const imported = await readImageFile(file);
        if (!imported) {
          showStatus("error", t("app.import.unreadable", { file: file.name }));
          continue;
        }
        countAction("import", "image");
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
      printerDpi,
      importCsvData,
      showStatus,
      clearStatus,
      flushAutosave,
      pdfPicker.pick,
      toast.show,
      t,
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
  // Zoomed in on a phone, the sheet or the keyboard rising must not hide the
  // element just tapped (revealSelection.ts).
  useRevealSelection({
    stageRef,
    selected: selectedElements,
    label: { width: geometry.widthPx, height: geometry.heightPx },
    stage: stageSize,
    scale,
    pan,
    fitted: zoom === "fit",
    setPan,
  });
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
        setSaveError(err instanceof Error ? err.message : t("app.saveFailed"));
        return;
      }
      if (data) saveDataset(next.id, data);
      const blank = replaceBlank && blankId !== next.id ? blankId : null;
      setLibrary(blank ? takePlaceOf(next.id, blank) : loadLibrary());
      dispatch({ type: "load", doc: next });
    },
    [dispatch, blankId, t],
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
    const copy = {
      ...doc,
      id: nextId("doc"),
      name: uniqueName(loadLibrary(), t("app.duplicate.name", { name: doc.name })),
    };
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
            label: t("app.duplicate.selectBarcodes", { count: barcodes.length }),
            run: () => {
              setSidebarTab("design");
              dispatch({ type: "selectMany", ids: barcodes });
            },
          }
        : undefined,
    });
    setNameRequest((n) => n + 1);
  }, [createAndOpen, dataset, dispatch, doc, flushAutosave, toast.show, t]);

  /** Download every label, its data and the templates as one file. */
  const exportAllLabels = useCallback(() => {
    // The open label's newest edits can still be inside the autosave debounce.
    if (!flushAutosave()) return;
    const count = downloadBackup();
    toast.show({ message: t("app.backup.downloaded", { count }) });
  }, [flushAutosave, toast.show, t]);

  /** Merge a backup file into the library, never overwriting a saved label. */
  const importBackupText = useCallback(
    (fileName: string, text: string) => {
      const parsed = parseBackup(text);
      if (!parsed.ok) {
        showStatus("error", t("app.import.failed", { file: fileName, error: parsed.reason }));
        return;
      }
      if (!flushAutosave()) return;
      let plan: ReturnType<typeof importBackup>;
      try {
        plan = importBackup(parsed.backup);
      } catch (err) {
        showStatus("error", err instanceof Error ? err.message : t("app.import.backupFailed"));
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
    [
      blankId,
      clearStatus,
      dispatch,
      flushAutosave,
      showStatus,
      toast.show,
      userTemplates.reload,
      t,
    ],
  );

  /**
   * Open a label design's JSON (a .json file, or a label link) as a label of
   * its own, never over an existing one. `failed` words a refusal's reason.
   * `data`, from a label link that carries some, becomes the new label's
   * merge data; it never replaces data a saved label already has.
   */
  const openLabelJson = useCallback(
    (text: string, failed: (error: string) => string, data?: Dataset) => {
      const parsed = parseLabelFile(text);
      if (!parsed.ok) {
        showStatus("error", failed(parsed.reason));
        return;
      }
      if (!flushAutosave()) return;
      // Never under an id already in use: see planImport.
      const plan = planImport(
        loadLibrary(),
        parsed.doc,
        data && ((id) => JSON.stringify(loadDataset(id)) === JSON.stringify(data)),
      );
      if (plan.kind === "same") {
        handleOpen(plan.doc);
        if (blankId && blankId !== plan.doc.id) setLibrary(removeFromLibrary(blankId));
      } else createAndOpen(plan.doc, data, true);
      clearStatus();
      const opened =
        plan.kind === "same"
          ? t("app.import.sameLabel", { name: plan.doc.name })
          : plan.kind === "copy"
            ? t("app.import.asCopy", { name: plan.doc.name, other: plan.clashesWith })
            : t("app.import.done", { name: plan.doc.name });
      toast.show({
        message: data ? t("app.link.dataLoaded", { opened, rows: data.records.length }) : opened,
      });
      if (data) {
        setRecordIndex(0);
        setSidebarTab("data");
      }
    },
    [createAndOpen, flushAutosave, handleOpen, blankId, toast.show, showStatus, clearStatus, t],
  );

  const importLabelFile = useCallback(
    async (file: File) => {
      countAction("import", "label");
      const text = await file.text();
      // A whole-library backup picked here instead of under Labels → Backup.
      if (isBackupText(text)) {
        importBackupText(file.name, text);
        return;
      }
      openLabelJson(text, (error) => t("app.import.failed", { file: file.name, error }));
    },
    [importBackupText, openLabelJson, t],
  );

  // A label link (/app#label=..., docs/agents.md) opens like an imported file.
  // It never prints: the person checks the label and presses Print.
  /**
   * Open a label and its merge data (CSV, or null) as a label link carries
   * them: the data is read as an imported CSV file is. Also how an agent's
   * open_label tool opens one (src/webmcp).
   */
  const openLinkedLabel = (json: string, csv: string | null) => {
    const failed = (error: string) => t("app.link.failed", { error });
    if (csv === null) {
      openLabelJson(json, failed);
      return;
    }
    const table = parseCsv(csv);
    if (!table.ok) {
      showStatus("error", failed(t("app.link.badData", { error: table.error })));
      return;
    }
    openLabelJson(json, failed, { names: table.parsed.headers, records: table.parsed.rows });
  };

  useLabelLink(openLinkedLabel, (reason) =>
    showStatus("error", t("app.link.failed", { error: reason })),
  );

  /** Show what a sync with a folder or a cloud service changed in storage. */
  const showMerged = ({ labels }: MergePlan) => {
    const stored = loadLibrary();
    const open = docRef.current;
    const first = labels.added[0]?.doc.id;
    if (blankId && first && stored[first]) {
      // As a backup import does: the first label takes an untouched blank's place.
      setActiveId(first);
      dispatch({ type: "load", doc: stored[first].doc });
      setLibrary(removeFromLibrary(blankId));
    } else {
      setLibrary(stored);
      if (labels.updated.some(({ doc }) => doc.id === open.id) && stored[open.id]) {
        dispatch({ type: "load", doc: stored[open.id]!.doc });
        setDataset(loadDataset(open.id));
        setRecordIndex(0);
      }
    }
    setTrash(loadTrash());
    userTemplates.reload();
  };
  const cloud = useCloudSync({
    signInReturn,
    flush: flushAutosave,
    openId: () => docRef.current.id,
    onMerged: showMerged,
    showStatus,
    clearStatus,
    notify: (message) => toast.show({ message }),
  });
  const folder = useFolderSync({
    flush: flushAutosave,
    openId: () => docRef.current.id,
    onMerged: showMerged,
    notify: toast.show,
    saved: [library, dataset, userTemplates.templates],
  });

  /** Import one file, whatever kind it is: the toolbar's Import, and a drop on the landing page. */
  const importAnyFile = async (file: File, fromLanding = false) => {
    const kind = importKind(file);
    if (kind === "label") await importLabelFile(file);
    else if (kind === "artwork") await importImages([file], undefined, fromLanding);
    else if (kind === "data") await importCsvData(file);
    else {
      showStatus("error", t("app.import.wrongType", { file: file.name, types: importTypesText() }));
    }
  };

  // The landing page has already said what this is, and the card would cover the label.
  const [cameWithFile] = useState(() => location.hash === HANDOFF_HASH);
  useDroppedFiles({
    labelFor: (file) => labelForDroppedFile(file, doc, blankId !== null),
    openLabel: (label) => {
      if (!flushAutosave()) return;
      createAndOpen({ ...label, name: nextUntitledName(loadLibrary()) }, undefined, true);
    },
    importFile: (file) => importAnyFile(file, true),
    onMissing: () => showStatus("error", t("app.import.dropMissing")),
  });

  /**
   * Undo a delete: put the label back and, if it was open, reopen it. Returns
   * whether it was put back.
   */
  const restoreDeleted = useCallback(
    (snapshot: LabelSnapshot, reopen: boolean, placeholderId: string | null) => {
      try {
        restoreLabel(snapshot);
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : t("app.saveFailed"));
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
    [dispatch, flushAutosave, t],
  );

  /** Bring a label back from Recently deleted, and open it. */
  const restoreFromTrash = useCallback(
    (item: TrashItem) => {
      const snapshot = snapshotFromTrash(loadLibrary(), item);
      // An untouched blank label open now gives way to the restored one.
      if (!restoreDeleted(snapshot, true, blankId)) return;
      setTrash(removeFromTrash(item.entry.doc.id));
      toast.show({
        message: t("app.label.restored", { name: snapshot.entry.doc.name || t("app.untitled") }),
      });
    },
    [restoreDeleted, blankId, toast.show, t],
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
          message: t("app.label.deleted", { name: snapshot.entry.doc.name || t("app.untitled") }),
          action: { label: t("app.undo"), run: labelUndo.run },
          secondary: { label: t("app.label.recentlyDeleted"), run: () => showLibrary("trash") },
        });
      }
    },
    [dispatch, doc, labelUndo, restoreDeleted, showLibrary, toast.show, t],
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
    onPrinted: feedback.askOnce,
    onUsbBlocked: () => setWindowsHelpOpen(true),
    onUsbStale: () =>
      toast.show({
        message: t("print.transport.reloadToReconnect"),
        // Saved first, so the reload cannot cost the last edit.
        action: {
          label: t("print.transport.reload"),
          run: () => flushAutosave() && location.reload(),
        },
        durationMs: 30_000,
      }),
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
  const testPrintVia = async (id: TestRoute): Promise<string | null> => {
    const route = TEST_ROUTES[id];
    const device =
      route === "usb"
        ? usb.device
        : route === "serial"
          ? serial.port && portIdentity(serial.port)
          : TEXT_QUEUE_PRINTER;
    const transport = getTransport(id);
    if (!transport) {
      reportTestPrint(route, device, doc, "no_transport");
      return t("app.print.routeUnavailable");
    }
    let raster;
    try {
      raster = await rasterizeDocument(createAlignmentDoc(doc));
    } catch (err) {
      reportTestPrint(route, device, doc, "render_failed");
      reportPrintCrash(err, { transport: route, device, doc, code: "render_failed" });
      return err instanceof Error ? err.message : String(err);
    }
    try {
      const result = await transport.print(raster, { copies: 1 });
      reportTestPrint(route, device, doc, result);
      return result.ok ? null : (result.message ?? t("app.print.testFailed"));
    } catch (err) {
      reportTestPrint(route, device, doc, "crashed");
      reportPrintCrash(err, { transport: route, device, doc, code: "crashed" });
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
          toast.show({ message: t("app.print.serialConnected") });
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
  const exportFormats: ExportAction[] = [
    {
      id: "pdf",
      label: "PDF",
      hint: documentSheet(doc) ? t("app.export.pdfSheetHint") : t("app.export.pdfHint"),
      run: async () => {
        if (!preflight.check(resolvedDoc, t("app.export.blocked"))) return;
        showStatus("info", t("app.export.exporting", { format: "PDF" }), { sticky: true });
        try {
          await exportPdf(resolvedDoc);
          showStatus("success", t("app.export.done", { format: "PDF" }));
          feedback.askOnce();
        } catch (err) {
          showStatus(
            "error",
            t("app.export.failed", { error: err instanceof Error ? err.message : String(err) }),
          );
        }
      },
    },
    {
      id: "png",
      label: "PNG",
      hint: t("app.export.pngHint"),
      run: async () => {
        if (!preflight.check(resolvedDoc, t("app.export.blocked"))) return;
        showStatus("info", t("app.export.exporting", { format: "PNG" }), { sticky: true });
        try {
          await exportPng(resolvedDoc);
          showStatus("success", t("app.export.done", { format: "PNG" }));
          feedback.askOnce();
        } catch (err) {
          showStatus(
            "error",
            t("app.export.failed", { error: err instanceof Error ? err.message : String(err) }),
          );
        }
      },
    },
    {
      id: "zpl",
      label: "ZPL (.zpl)",
      hint: t("app.export.zplHint"),
      run: async () => {
        if (!preflight.check(resolvedDoc, t("app.export.blocked"))) return;
        showStatus("info", t("app.export.exporting", { format: "ZPL" }), { sticky: true });
        try {
          await exportZpl(resolvedDoc, zplSettings());
          showStatus("success", t("app.export.done", { format: "ZPL" }));
          feedback.askOnce();
        } catch (err) {
          showStatus(
            "error",
            t("app.export.failed", { error: err instanceof Error ? err.message : String(err) }),
          );
        }
      },
    },
    {
      id: "json",
      label: "JSON",
      hint: t("app.export.jsonHint"),
      // The design itself, bindings intact -- not the previewed record.
      run: () => exportJson(doc),
    },
    ...mergeExport.actions,
  ];
  const exportActions = exportFormats.map((action) => ({
    ...action,
    run: () => {
      countAction("export", EXPORT_KIND[action.id]);
      return action.run();
    },
  }));

  // Tools for an AI agent in this browser (WebMCP), when the browser has it.
  // They change the label the way the editor's controls do; none prints.
  useWebMcp({
    doc: () => doc,
    dataset: () => dataset,
    dispatch,
    openLabel: openLinkedLabel,
    setData: (next) => replaceDataset(next, t("app.agent.dataSet", { rows: next.records.length })),
    exportFile: async (format) => {
      await exportActions.find((action) => action.id === format)?.run();
    },
    notify: () => toast.show({ message: t("app.agent.changed") }),
    settle: () => new Promise((resolve) => setTimeout(resolve, 50)),
  });
  /** The PDF export, offered beside the print checklist on phones and tablets. */
  const exportPdfNow = () => void exportActions.find((action) => action.id === "pdf")?.run();

  // How many distinct labels a click on Print produces; copies multiply it.
  const printCount =
    dataset.records.length > 0 && boundNames(doc).length > 0 ? dataset.records.length : 1;
  const printLabel = printButtonLabel({ records: printCount, copies });
  const printShort = printButtonShort({ records: printCount, copies });

  return (
    <div className="app">
      <TestCopyBar onBackUp={exportAllLabels} />
      <header className="toolbar">
        <h1 className="visually-hidden">No BS Labels</h1>
        {/* Same tab: the label is already saved, and skip-to-app.js lets a
            same-site visit stay on the landing page. */}
        <a className="home-link" href={landingPage(locale)} title={t("app.home")}>
          <img src="/favicon.svg" alt={t("app.home")} width={28} height={28} />
        </a>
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
          folder={folder}
        />

        <div className="group history">
          <button
            type="button"
            onClick={() => dispatch({ type: "undo" })}
            disabled={!canUndo}
            title={t("app.toolbar.undoTitle")}
          >
            <ToolIcon name="undo" />
            <span className="tool-label">{t("app.undo")}</span>
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: "redo" })}
            disabled={!canRedo}
            title={t("app.toolbar.redoTitle")}
          >
            <ToolIcon name="redo" />
            <span className="tool-label">{t("app.redo")}</span>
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
            title={t("app.tool.selectTitle")}
          >
            <ToolIcon name="select" />
            <span className="tool-label">{t("app.tool.select")}</span>
          </button>
          <button
            type="button"
            className={multiSelect ? "coarse-only active" : "coarse-only"}
            aria-pressed={multiSelect}
            onClick={() => setMultiSelect((on) => !on)}
            title={t("app.tool.multiSelectTitle")}
          >
            {t("app.tool.multiSelect")}
          </button>
          <button type="button" onClick={addText} title={t("app.tool.textTitle")}>
            <ToolIcon name="text" />
            <span className="tool-label">{t("app.tool.text")}</span>
          </button>
          <button
            type="button"
            onClick={() => imageRef.current?.click()}
            title={t("app.tool.imageTitle")}
          >
            <ToolIcon name="image" />
            <span className="tool-label">{t("app.tool.image")}</span>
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
            label={t("app.tool.barcode")}
            icon={<ToolIcon name="barcode" />}
            actions={[
              ...SYMBOLOGIES.map((symbology) => ({
                id: symbology,
                label: SYMBOLOGY_LABELS[symbology],
                hint: t(BARCODE_HINTS[symbology]),
                run: () =>
                  dispatch({
                    type: "addElement",
                    element: placeNew(doc, createBarcodeElement(doc, symbology)),
                  }),
              })),
              {
                id: "wifi",
                label: t("app.barcode.wifi"),
                hint: t("app.barcode.wifiHint"),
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
              title={t(hint)}
            >
              <ToolIcon name={kind} />
              <span className="tool-label">{t(label)}</span>
            </button>
          ))}
        </ToolRow>

        <div className="group right">
          <ExportMenu label={t("app.export")} actions={exportActions} />
          {mergeExport.dialog}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title={t("app.import.title")}
          >
            {t("app.import")}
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
              await importAnyFile(file);
            }}
          />

          <label htmlFor="copies">{t("app.copies")}</label>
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
                  ? t("app.usb.usbPrinter", {
                      name: usb.device?.productName ?? t("app.usb.connectedFallback"),
                    })
                  : printTarget === "serial"
                    ? t("app.usb.serialPrinter", {
                        name: serial.name ?? t("app.usb.connectedFallback"),
                      })
                    : t("app.usb.connect")
              }
              title={
                directUsb
                  ? t("app.usb.connectedTitle", { name: directName ?? "" })
                  : windows
                    ? t("app.usb.windowsTitle")
                    : t("app.usb.connectTitle")
              }
              onClick={openUsbSetup}
            >
              <ToolIcon name="usb" />
              <span className="usb-button-text">
                {printTarget === "serial" ? t("app.usb.serial") : "USB"}
              </span>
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
              title={t("app.print.fromWindows")}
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
            title={directUsb ? t("app.print.directTitle") : t("app.print.dialogTitle")}
          >
            {/* "Print 120" from 721–1439px so the toolbar keeps one row; the name keeps it all. */}
            <span className="print-full">{printLabel}</span>
            <span className="print-short">{printShort}</span>
            {/* Below 1440px the plug's green dot says USB; the name still does. */}
            {routeTag && <span className="print-route-tag">{routeTag}</span>}
          </button>
          {/* The little arrow beside Print: the other ways to print this. */}
          {(printCount > 1 || printTarget !== "dialog") && (
            <ExportMenu
              label=""
              ariaLabel={t("app.print.moreOptions")}
              actions={[
                ...(printCount > 1
                  ? [
                      {
                        id: "current",
                        label: t("app.print.thisRecord"),
                        hint: t("app.print.thisRecordHint", {
                          n: recordIndexSafe + 1,
                          total: dataset.records.length,
                          copies,
                        }),
                        run: () => handlePrint({ only: "current" }),
                      },
                    ]
                  : []),
                ...(printTarget !== "dialog"
                  ? [
                      {
                        id: "dialog",
                        label: t("app.print.withDialog"),
                        hint:
                          printTarget === "text"
                            ? t("app.print.withDialogTextHint")
                            : t("app.print.withDialogHint", { name: directName ?? "" }),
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
            {t("app.more")}
          </button>
          <button
            type="button"
            className="help-button"
            onClick={() => setShortcutsOpen(true)}
            title={t("app.shortcutsTitle")}
            aria-label={t("app.shortcuts")}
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
            {monoView && <> &middot; {t("app.monoView")}</>}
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
            aria-label={t("app.canvas")}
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
            {t("app.canvasHelp")}
          </p>
          <SelectionAnnouncer doc={resolvedDoc} selectedIds={selectedIds} history={history} />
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
              className="feedback-button"
              onClick={feedback.open}
              title={t("app.feedback.buttonTitle")}
            >
              {t("app.feedback.button")}
            </button>
            <button
              type="button"
              className={monoView ? "mono-toggle active" : "mono-toggle"}
              aria-pressed={monoView}
              onClick={() => setMonoView((on) => !on)}
              title={t("app.monoViewTitle")}
            >
              {t("app.monoView")}
            </button>
            {/* A view preference, like zoom and the 1-bit view, so it lives here
                rather than in the toolbar, which it pushed onto a second row.
                The phone has its own in the More sheet. */}
            <label className="unit-picker" title={t("app.unitsTitle")}>
              <span>{t("app.units")}</span>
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
              title={t("app.zoomOut")}
              aria-label={t("app.zoomOut")}
            >
              &minus;
            </button>
            <output className="zoom-value" aria-label={t("app.zoomLevel")}>
              {zoomLabel(scale)}
            </output>
            <button
              type="button"
              onClick={() => setZoom((prev) => zoomIn(prev === "fit" ? fitScale : prev))}
              title={t("app.zoomIn")}
              aria-label={t("app.zoomIn")}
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
              title={t("app.zoomFitTitle")}
            >
              {t("app.zoomFit")}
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
            {/* Always mounted, so the warning is announced when it appears: it
                can arrive from an arrow-key nudge, with nothing else said. */}
            <div className="status-region" role="status">
              {clippedIds.length > 0 && (
                <div className="warning">
                  <span>
                    {bandOnly
                      ? t("app.clippedBand", { count: clippedIds.length })
                      : t("app.clipped", { count: clippedIds.length })}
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
                    {t("app.select")}
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: "clampIntoBounds", ids: clippedIds })}
                  >
                    {t("app.clipped.moveOnto")}
                  </button>
                </div>
              )}
            </div>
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
            {/* One request at a time: the introduction makes way for the question. */}
            {feedback.asking ? <FeedbackAsk feedback={feedback} /> : !cameWithFile && <IntroCard />}
            {TELEMETRY_BUILD && (
              <PrinterStatsNotice
                choice={stats}
                onTurnedOff={() =>
                  toast.show({
                    message: t("app.stats.turnedOff"),
                    action: { label: t("app.undo"), run: () => stats.setOn(true) },
                  })
                }
              />
            )}
          </div>
        </main>

        {!narrow && <SidebarResizer sidebar={sidebarWidth} />}
        <aside
          id="sidebar"
          className={sheet.dragging ? "sidebar dragging" : "sidebar"}
          ref={sidebarRef}
          data-sheet={sheet.snap}
          aria-label={t("app.sidebar")}
          style={narrow ? undefined : sidebarWidth.style}
        >
          <SheetHandle sheet={sheet} />
          <EditingBar doc={doc} selectedIds={selectedIds} tab={sidebarTab} />
          <div
            className="sidebar-tabs"
            role="tablist"
            aria-label={t("app.sidebar.tabs")}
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
              {t("app.tab.design")}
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
              {dataset.names.length > 0
                ? t("app.tab.dataCount", { count: dataset.records.length })
                : t("app.tab.data")}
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
              {t("app.tab.printer")}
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
              {t("app.tab.labels")}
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
                cloud={cloud}
                folder={folder}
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
                onImported={offerProductLabels}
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
                    <p>{t("app.nothingSelected")}</p>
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
                    {t("app.selectionNote", { count: selectedIds.length })}{" "}
                    <button type="button" className="link" onClick={() => setSidebarTab("design")}>
                      {t("app.editInDesign")}
                    </button>
                  </p>
                )}
                <PrinterResolution dpi={printerDpi} onChange={setPrinterDpi} />
                <div className="preview-panel">
                  <div className="panel-head">
                    <h2>{t("app.monoView")}</h2>
                    <button type="button" onClick={() => setShowPreview((value) => !value)}>
                      {showPreview ? t("app.preview.hide") : t("app.preview.show")}
                    </button>
                  </div>
                  {showPreview ? (
                    <>
                      <p className="hint">
                        {t("app.preview.exact")} {enlargeHint(coarse)}
                      </p>
                      <MonoPreview
                        doc={resolvedDoc}
                        displayWidth={220}
                        onExpand={() => setPreviewExpanded(true)}
                      />
                    </>
                  ) : (
                    <p className="hint">{t("app.preview.hidden")}</p>
                  )}
                </div>

                <PrinterPanel
                  usb={usb}
                  receiptStock={isReceiptWidth(geometry.widthPx, geometry.dpi)}
                  printableWidthMm={
                    ((geometry.widthPx - 2 * geometry.unprintableXPx) / geometry.dpi) * 25.4
                  }
                  onShowSetup={openUsbSetup}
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
                {TELEMETRY_BUILD && <PrinterStatsSetting choice={stats} />}
                <div className="printer-panel">
                  <h2>{t("app.diagnostics")}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      // On a label of its own: stamped onto the open one, it
                      // covered the artwork being worked on.
                      if (!flushAutosave()) return;
                      const blank = {
                        ...createBlankLike(doc),
                        name: uniqueName(loadLibrary(), t("app.testPattern.name")),
                      };
                      const element = createTestPatternElement(blank);
                      if (!element) return;
                      createAndOpen({ ...blank, elements: [element] });
                      setSidebarTab("design");
                      toast.show({
                        message: t("app.testPattern.opened", {
                          name: blank.name,
                          other: doc.name,
                        }),
                      });
                    }}
                  >
                    {t("app.testPattern.open")}
                  </button>
                  <p className="hint">{t("app.testPattern.hint")}</p>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {previewExpanded && (
        <Modal
          title={t("app.preview.fullTitle", {
            width: String(geometry.widthPx),
            height: String(geometry.heightPx),
            dpi: String(doc.dpi),
          })}
          onClose={() => setPreviewExpanded(false)}
        >
          <p className="hint">{t("app.preview.fullHint")}</p>
          {/* Rendered at 1:1 device pixels, which is the only honest way to
              judge 1-bit output; the container scrolls rather than scaling.
              Focusable so it can be scrolled from the keyboard. */}
          <div
            className="preview-modal-scroll"
            tabIndex={0}
            role="region"
            aria-label={t("app.preview.fullRegion")}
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
          onFeedback={feedback.open}
          focusName={moreOpen === "name"}
          onClose={() => setMoreOpen(false)}
        />
      )}
      {shortcutsOpen && (
        <ShortcutsDialog
          onClose={() => setShortcutsOpen(false)}
          onFeedback={() => {
            setShortcutsOpen(false);
            feedback.open();
          }}
        />
      )}
      <ConfirmDialog pending={confirm.pending} answer={confirm.answer} />
      {printFlow.dialog}
      {pdfPicker.dialog}
      {sheetPicker.dialog}
    </div>
  );
}
