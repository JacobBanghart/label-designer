/**
 * The QR inspector's form for a Wi-Fi code: network, security, password.
 *
 * The element's value stays the plain `WIFI:` string (see qrContent.ts); this
 * form just writes it, so nobody has to know the format or its escaping.
 */

import { useId } from "react";

import type { BarcodeElement, LabelDocument, TextElement } from "../core/document.ts";
import { documentGeometry } from "../core/label.ts";
import { LINE_HEIGHT } from "../core/textLayout.ts";
import { createTextElement } from "../editor/operations.ts";
import { placeNew } from "../editor/placement.ts";
import {
  WIFI_SECURITY_LABELS,
  encodeWifi,
  wifiCaption,
  wifiProblem,
  type WifiContent,
  type WifiSecurity,
} from "../editor/qrContent.ts";
import type { EditorAction } from "../editor/store.ts";

interface Props {
  doc: LabelDocument;
  element: BarcodeElement;
  wifi: WifiContent;
  dispatch: (action: EditorAction) => void;
}

export function WifiQrFields({ doc, element, wifi, dispatch }: Props) {
  const problemId = useId();
  const set = (patch: Partial<WifiContent>) =>
    dispatch({
      type: "update",
      id: element.id,
      patch: { value: encodeWifi({ ...wifi, ...patch }) },
    });
  const problem = wifiProblem(wifi);

  /**
   * The network and password as text under the code, for joining by hand:
   * centred, nearly the label's width, and shrunk to fit a long password
   * rather than cut off.
   */
  function addCaption() {
    const caption = wifiCaption(wifi);
    const base = createTextElement(doc, caption);
    const { widthPx: labelWidth } = documentGeometry(doc);
    const widthPx = Math.round(labelWidth * 0.9);
    const text: TextElement = {
      ...base,
      x: Math.round((labelWidth - widthPx) / 2),
      y: element.y + element.heightPx + Math.round(base.fontSizePx * 0.5),
      widthPx,
      heightPx: Math.ceil(base.fontSizePx * LINE_HEIGHT * caption.split("\n").length),
      align: "center",
      shrinkToFit: true,
    };
    dispatch({ type: "addElement", element: placeNew(doc, text) });
  }

  return (
    <>
      <label className="field">
        <span>Network name</span>
        <input
          type="text"
          value={wifi.ssid}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={problem ? problemId : undefined}
          onChange={(event) => set({ ssid: event.target.value })}
        />
      </label>

      <label className="field">
        <span>Security</span>
        <select
          value={wifi.security}
          onChange={(event) => set({ security: event.target.value as WifiSecurity })}
        >
          {(Object.keys(WIFI_SECURITY_LABELS) as WifiSecurity[]).map((security) => (
            <option key={security} value={security}>
              {WIFI_SECURITY_LABELS[security]}
            </option>
          ))}
        </select>
      </label>

      {wifi.security !== "nopass" && (
        <label className="field">
          <span>Password</span>
          <input
            type="text"
            value={wifi.password}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={problem ? problemId : undefined}
            onChange={(event) => set({ password: event.target.value })}
          />
          <small>Anyone who can see the label can read it from the code.</small>
        </label>
      )}

      <label className="field-check">
        <input
          type="checkbox"
          checked={wifi.hidden}
          onChange={(event) => set({ hidden: event.target.checked })}
        />
        <span>Hidden network</span>
      </label>

      {problem ? (
        <p id={problemId} className="warning">
          {problem}
        </p>
      ) : (
        <p className="hint">
          Point a phone camera at the code to join. It must match the router exactly.
        </p>
      )}

      <button type="button" className="wifi-caption" disabled={!wifi.ssid} onClick={addCaption}>
        Add the network name and password as text
      </button>
    </>
  );
}
