import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { goldenRaster } from "../../core/fixtures/index.ts";
import { DEFAULT_ZPL_SETTINGS } from "../../core/zpl.ts";
import { webUsbTransport } from "../webusb/index.ts";
import { loadProfile, profileKey, saveProfile, type PrinterLanguage } from "../webusb/profile.ts";
import {
  getGrantedPort,
  isWebSerialSupported,
  loadSerialOptions,
  openPortError,
  portIdentity,
  portName,
  requestPort,
  saveSerialOptions,
  sendToPort,
  webSerialTransport,
  type SerialPortInfoLike,
  type SerialPortLike,
} from "./index.ts";

/** A serial port that records how it was opened and every byte written to it. */
class FakePort implements SerialPortLike {
  opened: { baudRate: number; flowControl?: string }[] = [];
  chunks: Uint8Array[] = [];
  writable: WritableStream<Uint8Array> | null = null;
  openError: Error | null = null;
  info: SerialPortInfoLike;
  constructor(info: SerialPortInfoLike = {}) {
    this.info = info;
  }
  getInfo() {
    return this.info;
  }
  async open(options: { baudRate: number; flowControl?: "none" | "hardware" }) {
    if (this.openError) throw this.openError;
    if (this.writable) throw new DOMException("The port is already open.", "InvalidStateError");
    this.opened.push(options);
    this.writable = new WritableStream<Uint8Array>({
      write: (chunk) => void this.chunks.push(chunk),
    });
  }
  async close() {
    this.writable = null;
  }
  get bytes(): Uint8Array {
    const out = new Uint8Array(this.chunks.reduce((n, c) => n + c.length, 0));
    let offset = 0;
    for (const chunk of this.chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }
}

class FakeSerial extends EventTarget {
  ports: FakePort[] = [];
  picked: FakePort | null = null;
  getPorts() {
    return Promise.resolve(this.ports);
  }
  requestPort() {
    if (!this.picked) return Promise.reject(new DOMException("No port selected.", "NotFoundError"));
    return Promise.resolve(this.picked);
  }
}

/** A USB printer that records what is sent to its bulk endpoint. */
function fakeUsbDevice(identity: { vendorId: number; productId: number; serialNumber: string }) {
  const sent: Uint8Array[] = [];
  const device = {
    ...identity,
    opened: true,
    configuration: {},
    configurations: [
      {
        interfaces: [
          {
            interfaceNumber: 0,
            alternates: [
              {
                interfaceClass: 0x07,
                endpoints: [{ direction: "out", type: "bulk", endpointNumber: 2 }],
              },
            ],
          },
        ],
      },
    ],
    claimInterface: async () => {},
    releaseInterface: async () => {},
    transferOut: async (_endpoint: number, data: Uint8Array) => {
      sent.push(data);
      return { status: "ok" };
    },
  };
  return { device, sent };
}

const join = (chunks: Uint8Array[]) => {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
};

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Serial printing", () => {
  it("is hidden where the browser has no Web Serial", () => {
    vi.stubGlobal("navigator", {});
    expect(isWebSerialSupported()).toBe(false);
    vi.stubGlobal("navigator", { serial: new FakeSerial() });
    expect(isWebSerialSupported()).toBe(true);
  });

  it.each<PrinterLanguage>(["tspl", "zpl", "escpos"])(
    "sends the same %s bytes as the USB path, with the same settings",
    async (language) => {
      const identity = { vendorId: 0x1234, productId: 0x5678, serialNumber: "" };
      const port = new FakePort({ usbVendorId: 0x1234, usbProductId: 0x5678 });
      const serial = new FakeSerial();
      serial.ports = [port];
      serial.picked = port;
      const usb = fakeUsbDevice(identity);
      vi.stubGlobal("navigator", {
        serial,
        usb: { getDevices: async () => [usb.device] },
      });

      // The same calibration saved for each printer.
      const profile = {
        ...loadProfile(identity),
        language,
        zpl: { ...DEFAULT_ZPL_SETTINGS, darkness: 22, offsetXDots: 5 },
      };
      saveProfile(identity, profile);
      saveProfile(portIdentity(port), profile);

      await requestPort();
      const raster = goldenRaster();
      expect(await webSerialTransport.print(raster, { copies: 2 })).toEqual({ ok: true });
      expect(await webUsbTransport.print(raster, { copies: 2 })).toEqual({ ok: true });
      expect(port.bytes.length).toBeGreaterThan(0);
      expect(port.bytes).toEqual(join(usb.sent));
    },
  );

  it("opens at the saved baud rate, 9600 until one is set", async () => {
    const port = new FakePort();
    expect(loadSerialOptions(port)).toEqual({ baudRate: 9600, flowControl: "none" });
    await sendToPort(port, new Uint8Array([1]), loadSerialOptions(port));
    saveSerialOptions(port, { baudRate: 115200, flowControl: "hardware" });
    await sendToPort(port, new Uint8Array([2]), loadSerialOptions(port));
    expect(port.opened).toEqual([
      { baudRate: 9600, flowControl: "none" },
      { baudRate: 115200, flowControl: "hardware" },
    ]);
    // Closed after each print, so other programs can use the port.
    expect(port.writable).toBeNull();
  });

  it("writes a large label in pieces and loses nothing", async () => {
    const port = new FakePort();
    const bytes = Uint8Array.from({ length: 10_000 }, (_, i) => i & 0xff);
    expect(await sendToPort(port, bytes, loadSerialOptions(port))).toEqual({ ok: true });
    expect(port.chunks.length).toBe(3);
    expect(port.bytes).toEqual(bytes);
  });

  it("reopens a port a failed print left open", async () => {
    const port = new FakePort();
    await port.open({ baudRate: 9600 });
    expect(await sendToPort(port, new Uint8Array([7]), loadSerialOptions(port))).toEqual({
      ok: true,
    });
    expect(port.bytes).toEqual(new Uint8Array([7]));
  });

  it("says a port is in use rather than failing silently", async () => {
    const port = new FakePort();
    port.openError = new DOMException("Failed to open serial port.", "NetworkError");
    const result = await sendToPort(port, new Uint8Array([1]), loadSerialOptions(port));
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/in use by another program/);
    expect(openPortError(new Error("odd"))).toBe("Could not open the serial port: odd");
  });

  it("remembers the port picked, and prints nowhere until one is", async () => {
    const a = new FakePort({ usbVendorId: 1, usbProductId: 2 });
    const b = new FakePort({ bluetoothServiceClassId: "00001101-0000-1000-8000-00805f9b34fb" });
    const serial = new FakeSerial();
    serial.ports = [a, b];
    vi.stubGlobal("navigator", { serial });
    expect(await getGrantedPort()).toBeNull();
    expect(await webSerialTransport.isAvailable()).toBe(false);

    serial.picked = b;
    await requestPort();
    expect(await getGrantedPort()).toBe(b);

    // Closing the chooser keeps the earlier pick.
    serial.picked = null;
    expect(await requestPort()).toBeNull();
    expect(await getGrantedPort()).toBe(b);
  });

  it("keeps a serial printer's settings apart from a USB printer with the same ids", () => {
    const port = new FakePort({ usbVendorId: 0x0a5f, usbProductId: 0x0164 });
    expect(profileKey(portIdentity(port))).not.toBe(
      profileKey({ vendorId: 0x0a5f, productId: 0x0164 }),
    );
    // Still a Zebra: the language suggestion goes by the adapter's vendor.
    expect(portIdentity(port).vendorId).toBe(0x0a5f);
  });

  it("names ports by what Web Serial tells it", () => {
    expect(portName(new FakePort({ usbVendorId: 0x0a5f, usbProductId: 0x0164 }))).toBe(
      "USB serial 0a5f:0164",
    );
    expect(portName(new FakePort({ bluetoothServiceClassId: 0x1101 }))).toBe(
      "Bluetooth serial port",
    );
    expect(portName(new FakePort())).toBe("Serial port");
  });
});
