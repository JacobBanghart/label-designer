/**
 * Structured QR content: what a QR code's text means to a phone that scans it.
 *
 * A QR element stores one string, and the rasterizer encodes that string and
 * nothing else. The formats here are conventions phone cameras understand --
 * `WIFI:T:WPA;S:Home;P:secret;;` offers to join a network -- so a Wi-Fi code is
 * just a QR code whose value happens to follow one. Building and reading the
 * string here, rather than adding a field to the document, keeps printing,
 * merge data and saved labels unchanged: the inspector shows a form when the
 * value parses, and the raw text when it does not.
 */

import { t, type MessageId } from "../i18n/index.ts";

export type WifiSecurity = "WPA" | "WEP" | "nopass";

export interface WifiContent {
  ssid: string;
  security: WifiSecurity;
  /** Ignored for an open network. */
  password: string;
  hidden: boolean;
}

/** The security choices' names, as message ids. */
export const WIFI_SECURITY_LABELS: Record<WifiSecurity, MessageId> = {
  WPA: "inspector.wifi.securityWpa",
  WEP: "inspector.wifi.securityWep",
  nopass: "inspector.wifi.securityNone",
};

export const EMPTY_WIFI: WifiContent = { ssid: "", security: "WPA", password: "", hidden: false };

/** Backslash before the characters the format reserves (ZXing's escaping). */
function escapeWifi(text: string): string {
  return text.replace(/[\\;,:"]/g, (ch) => `\\${ch}`);
}

/** The QR value that offers to join `wifi`. */
export function encodeWifi(wifi: WifiContent): string {
  const parts = [`T:${wifi.security}`, `S:${escapeWifi(wifi.ssid)}`];
  if (wifi.security !== "nopass") parts.push(`P:${escapeWifi(wifi.password)}`);
  if (wifi.hidden) parts.push("H:true");
  return `WIFI:${parts.join(";")};;`;
}

/** Whether `value` is meant as a Wi-Fi code, well formed or not. */
export function isWifiValue(value: string): boolean {
  return /^WIFI:/i.test(value.trimStart());
}

/**
 * The network a Wi-Fi QR value describes, or null when it is not one.
 *
 * Fields may come in any order and are separated by unescaped semicolons.
 * Security names other phones' generators write (WPA2, SAE for WPA3) read as
 * WPA, which is what cameras expect for all of them.
 */
export function parseWifi(value: string): WifiContent | null {
  const text = value.trim();
  if (!isWifiValue(text)) return null;
  const fields = new Map<string, string>();
  let key = "";
  let current = "";
  let inKey = true;
  for (let i = "WIFI:".length; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "\\" && i + 1 < text.length) {
      current += text[++i];
    } else if (inKey && ch === ":") {
      key = current.toUpperCase();
      current = "";
      inKey = false;
    } else if (ch === ";") {
      if (!inKey && !fields.has(key)) fields.set(key, current);
      key = "";
      current = "";
      inKey = true;
    } else {
      current += ch;
    }
  }
  if (!inKey && !fields.has(key)) fields.set(key, current);

  const type = (fields.get("T") ?? "").toUpperCase();
  const security: WifiSecurity =
    type === "WEP" ? "WEP" : type === "NOPASS" || type === "" ? "nopass" : "WPA";
  return {
    ssid: fields.get("S") ?? "",
    security: fields.has("T") ? security : fields.get("P") ? "WPA" : "nopass",
    password: fields.get("P") ?? "",
    hidden: (fields.get("H") ?? "").toLowerCase() === "true",
  };
}

/**
 * Why a phone could not join with `wifi`, or null when it looks right.
 *
 * The code would still print and scan either way; a phone would just fail to
 * connect, which the person holding it cannot tell from a wrong password.
 */
export function wifiProblem(wifi: WifiContent): string | null {
  if (!wifi.ssid) return t("inspector.wifi.problem.noSsid");
  if (new TextEncoder().encode(wifi.ssid).length > 32) {
    return t("inspector.wifi.problem.ssidTooLong");
  }
  if (wifi.security === "WPA") {
    if (!wifi.password) return t("inspector.wifi.problem.noPassword");
    const hex64 = /^[0-9a-f]{64}$/i.test(wifi.password);
    if (!hex64 && (wifi.password.length < 8 || wifi.password.length > 63)) {
      return t("inspector.wifi.problem.wpaLength");
    }
  }
  if (wifi.security === "WEP") {
    const ok =
      [5, 13].includes(wifi.password.length) ||
      (/^[0-9a-f]+$/i.test(wifi.password) && [10, 26].includes(wifi.password.length));
    if (!ok) return t("inspector.wifi.problem.wepLength");
  }
  return null;
}

/**
 * The words printed beside a Wi-Fi code, for anyone joining by hand: written
 * into the label in the editor's language, like any text the user adds.
 */
export function wifiCaption(wifi: WifiContent): string {
  const lines = [t("inspector.wifi.captionSsid", { ssid: wifi.ssid })];
  if (wifi.security !== "nopass") {
    lines.push(t("inspector.wifi.captionPassword", { password: wifi.password }));
  }
  return lines.join("\n");
}
