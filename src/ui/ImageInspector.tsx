/**
 * Property panel for image elements.
 *
 * The halftone choice is the only setting that really matters, and it is worth
 * explaining rather than labelling: users do not arrive knowing that a
 * photograph and a logo need different 1-bit treatments.
 */

import { useEffect, useRef, useState } from "react";

import type { HalftoneMode, ImageElement } from "../core/document.ts";
import type { EditorAction } from "../editor/store.ts";
import type { DisplayUnit } from "../core/units.ts";
import { GeometryFields } from "./GeometryFields.tsx";
import { useAspectLock } from "./aspectLock.ts";
import { useInkLossIds } from "./useImageInk.ts";
import { makeWhiteTransparent, useHasOpaqueWhite } from "./useImageWhite.ts";
import { FieldGroup } from "./FieldGroup.tsx";
import type { MessageId } from "../i18n/index.ts";
import { rich, useT } from "../i18n/react.ts";

interface Props {
  element: ImageElement;
  unit: DisplayUnit;
  dpi: number;
  dispatch: (action: EditorAction) => void;
  /** Whether the canvas is showing the 1-bit view, which this panel points to. */
  monoView?: boolean;
  /** Turn on the 1-bit view, so the user can see what prints. */
  onShowMonoView?: () => void;
}

const MODES: { mode: HalftoneMode; label: MessageId; hint: MessageId }[] = [
  {
    mode: "threshold",
    label: "inspector.image.lineArt",
    hint: "inspector.image.lineArtHint",
  },
  { mode: "dither", label: "inspector.image.photo", hint: "inspector.image.photoHint" },
];

export function ImageInspector({
  element,
  unit,
  dpi,
  dispatch,
  monoView = false,
  onShowMonoView,
}: Props) {
  const update = (patch: Partial<ImageElement>) =>
    dispatch({ type: "update", id: element.id, patch });

  const active = MODES.find((m) => m.mode === element.halftone);
  const [locked, setLocked] = useAspectLock();
  const inkLost = useInkLossIds([element]).has(element.id);
  const t = useT();
  const hasWhite = useHasOpaqueWhite(element.src);
  /** The image whose white was just cleared here, to say so in place of the button. */
  const [clearedId, setClearedId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const clearedRef = useRef<HTMLParagraphElement>(null);
  const cleared = clearedId === element.id;
  // The button goes once it has done its job; focus moves to what replaced it.
  useEffect(() => {
    if (cleared) clearedRef.current?.focus();
  }, [cleared]);

  async function clearWhite() {
    const id = element.id;
    setClearing(true);
    try {
      const src = await makeWhiteTransparent(element.src);
      if (src) {
        dispatch({ type: "update", id, patch: { src } });
        setClearedId(id);
      }
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="inspector">
      <h2>{t("inspector.image.title")}</h2>

      {inkLost && (
        <div className="fit-warning" role="status">
          <p>{rich(t("inspector.image.inkLost"), { b: (text) => <strong>{text}</strong> })}</p>
          <div className="fit-warning-actions">
            {element.halftone !== "dither" && (
              <button type="button" onClick={() => update({ halftone: "dither" })}>
                {t("inspector.image.usePhoto")}
              </button>
            )}
            {onShowMonoView && !monoView && (
              <button type="button" onClick={onShowMonoView}>
                {t("inspector.image.showMono")}
              </button>
            )}
          </div>
        </div>
      )}

      <GeometryFields
        element={element}
        unit={unit}
        dpi={dpi}
        dispatch={dispatch}
        aspectLock={{ locked, onChange: setLocked }}
      />

      <FieldGroup label={t("inspector.image.rendering")}>
        <div className="segmented">
          {MODES.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              aria-pressed={element.halftone === mode}
              className={element.halftone === mode ? "active" : ""}
              onClick={() => update({ halftone: mode })}
            >
              {t(label)}
            </button>
          ))}
        </div>
        {active && <p className="hint">{t(active.hint)}</p>}
      </FieldGroup>

      {element.halftone === "threshold" && (
        <label className="field">
          <span>{t("inspector.image.threshold", { value: element.threshold })}</span>
          <input
            type="range"
            min={1}
            max={254}
            value={element.threshold}
            onChange={(event) => update({ threshold: Number(event.target.value) })}
          />
        </label>
      )}

      <FieldGroup label={t("inspector.image.invert")}>
        <div className="segmented">
          <button
            type="button"
            aria-pressed={!element.invert}
            className={!element.invert ? "active" : ""}
            onClick={() => update({ invert: false })}
          >
            {t("inspector.image.normal")}
          </button>
          <button
            type="button"
            aria-pressed={element.invert}
            className={element.invert ? "active" : ""}
            onClick={() => update({ invert: true })}
          >
            {t("inspector.image.inverted")}
          </button>
        </div>
      </FieldGroup>

      {/* Inverted, the white prints black: clearing it would erase the artwork. */}
      {!element.invert && (hasWhite || cleared) && (
        <FieldGroup label={t("inspector.image.background")}>
          {cleared && !hasWhite ? (
            <p className="hint" role="status" tabIndex={-1} ref={clearedRef}>
              {t("inspector.image.whiteCleared")}
            </p>
          ) : (
            <>
              <button type="button" disabled={clearing} onClick={() => void clearWhite()}>
                {t("inspector.image.clearWhite")}
              </button>
              <p className="hint">{t("inspector.image.clearWhiteHint")}</p>
            </>
          )}
        </FieldGroup>
      )}

      <label className="field">
        <span>{t("inspector.rotation")}</span>
        <input
          type="number"
          step={15}
          value={element.rotation}
          onChange={(event) => update({ rotation: Number(event.target.value) || 0 })}
        />
      </label>

      {/* Pointless once the 1-bit view is on, and when the ink-loss warning above
          already offers the same button: one way to the 1-bit view, not two. */}
      {!monoView && !inkLost && (
        <p className="hint">
          {onShowMonoView
            ? rich(t("inspector.image.originalHint"), {
                link: (text) => (
                  <button type="button" className="link" onClick={onShowMonoView}>
                    {text}
                  </button>
                ),
              })
            : t("inspector.image.originalHintPlain")}
        </p>
      )}

      <div className="field-row">
        <button
          type="button"
          onClick={() => dispatch({ type: "reorder", id: element.id, direction: "backward" })}
        >
          {t("inspector.sendBack")}
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: "reorder", id: element.id, direction: "forward" })}
        >
          {t("inspector.bringForward")}
        </button>
      </div>

      <button
        type="button"
        className="danger"
        onClick={() => dispatch({ type: "remove", ids: [element.id] })}
      >
        {t("inspector.deleteElement")}
      </button>
    </div>
  );
}
