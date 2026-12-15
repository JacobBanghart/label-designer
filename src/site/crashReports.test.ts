import { describe, expect, it, vi } from "vite-plus/test";

import {
  chunkIdsByFile,
  errorType,
  exceptionReport,
  functionName,
  installCrashReports,
  MAX_REPORTS,
  ownFile,
  printStarted,
  reportPrintError,
  reporter,
  type PageEnv,
} from "./crashReports.ts";
import { checkException, MESSAGE_NOT_SENT } from "./telemetryEvents.ts";

const ORIGIN = "https://nobslabels.com";
const ENV: PageEnv = { origin: ORIGIN, chunkIds: undefined };
const APP = `${ORIGIN}/assets/app-B2x_9kQe.js`;
/** A fake barcode value, in a message and in the page's #label= link. */
const BARCODE = "0123456789012";

/** An error with a given stack, as an engine would make it. */
function errorWith(stack: string, message = "", type: new (m: string) => Error = TypeError) {
  const error = new type(message);
  error.stack = stack;
  return error;
}

const V8_STACK = [
  `TypeError: Cannot read properties of undefined (reading '${BARCODE}')`,
  `    at Object.render (${APP}:1:48213)`,
  `    at new Layout (${APP}:1:9120)`,
  `    at async print (${ORIGIN}/assets/print-Cc3d_1x9.js:2:77)`,
  `    at chrome-extension://abcdefghijklmnop/content.js:10:5`,
  `    at https://cdn.example.com/lib.js:1:1`,
  `    at eval (eval at run (${APP}:1:5), <anonymous>:1:1)`,
  `    at ${ORIGIN}/app#label=${BARCODE}:1:1`,
  `    at Array.map (<anonymous>)`,
  `    at ${APP}?v=2#x:3:4`,
].join("\n");

const GECKO_STACK = [
  `render@${APP}:1:48213`,
  `Layout@${APP}:1:9120`,
  `async*print@${ORIGIN}/assets/print-Cc3d_1x9.js:2:77`,
  `moz-extension://1234/content.js:10:5`,
  `outer/<@${APP}:5:6`,
  `@${APP}:7:8`,
].join("\n");

describe("exceptionReport", () => {
  it("keeps the type and the site's own frames, innermost last; never the message", () => {
    const message = `Cannot read properties of undefined (reading '${BARCODE}')`;
    const report = exceptionReport(
      errorWith(V8_STACK, message),
      { mechanism: "onerror", print: null },
      ENV,
    )!;
    expect(report).toEqual({
      $exception_list: [
        {
          type: "TypeError",
          value: MESSAGE_NOT_SENT,
          mechanism: { type: "onerror", handled: false, synthetic: false },
          stacktrace: {
            type: "raw",
            frames: [
              {
                platform: "web:javascript",
                filename: "/assets/app-B2x_9kQe.js",
                function: "?",
                lineno: 3,
                colno: 4,
                in_app: true,
              },
              {
                platform: "web:javascript",
                filename: "/assets/print-Cc3d_1x9.js",
                function: "print",
                lineno: 2,
                colno: 77,
                in_app: true,
              },
              {
                platform: "web:javascript",
                filename: "/assets/app-B2x_9kQe.js",
                function: "Layout",
                lineno: 1,
                colno: 9120,
                in_app: true,
              },
              {
                platform: "web:javascript",
                filename: "/assets/app-B2x_9kQe.js",
                function: "render",
                lineno: 1,
                colno: 48213,
                in_app: true,
              },
            ],
          },
        },
      ],
      during_print: false,
    });
    const json = JSON.stringify(report);
    for (const leak of [BARCODE, "Cannot read", "http", "#label", "extension", "cdn", "eval"]) {
      expect(json).not.toContain(leak);
    }
    expect(checkException(report)).toEqual(report);
  });

  it("reads Firefox and Safari stacks", () => {
    const report = exceptionReport(
      errorWith(GECKO_STACK),
      { mechanism: "onunhandledrejection", print: null },
      ENV,
    )!;
    const frames = report.$exception_list[0].stacktrace.frames;
    expect(frames.map((f) => [f.function, f.lineno, f.colno])).toEqual([
      ["?", 7, 8],
      ["outer", 5, 6],
      ["print", 2, 77],
      ["Layout", 1, 9120],
      ["render", 1, 48213],
    ]);
    expect(report.$exception_list[0].mechanism.handled).toBe(false);
    expect(checkException(report)).not.toBeNull();
  });

  it("cuts the message out of the stack, so a stack line in it can't pass as a frame", () => {
    // Digits from a label, smuggled in as a line and column.
    const message = `bad value\n    at x (${APP}:1234:5678)`;
    const stack = `Error: ${message}\n    at render (${APP}:1:2)`;
    const report = exceptionReport(
      errorWith(stack, message, Error),
      {
        mechanism: "onerror",
        print: null,
      },
      ENV,
    )!;
    expect(report.$exception_list[0].stacktrace.frames).toHaveLength(1);
    expect(JSON.stringify(report)).not.toMatch(/1234|5678/);
  });

  it("sends nothing for an error with no frame of ours", () => {
    const options = { mechanism: "onerror" as const, print: null };
    const foreign = errorWith(`Error: x\n    at chrome-extension://abc/content.js:1:2`);
    expect(exceptionReport(foreign, options, ENV)).toBeNull();
    // Another origin serving the same file names isn't us either.
    expect(
      exceptionReport(errorWith(V8_STACK), options, { ...ENV, origin: "https://evil.example" }),
    ).toBeNull();
    for (const thrown of ["a string", 42, null, undefined, { message: BARCODE }]) {
      expect(exceptionReport(thrown, options, ENV), JSON.stringify(thrown)).toBeNull();
    }
  });

  it("says whether a print was in progress, and how it was going", () => {
    const report = exceptionReport(
      errorWith(V8_STACK),
      { mechanism: "print", print: { transport: "usb", language: "zpl" }, code: "crashed" },
      ENV,
    )!;
    expect(report).toMatchObject({ during_print: true, transport: "usb", language: "zpl" });
    expect(report.$exception_list[0]).toMatchObject({
      value: "crashed",
      mechanism: { type: "print", handled: true, synthetic: false },
    });
    expect(checkException(report)).not.toBeNull();
  });

  it("keeps at most 30 frames, the innermost", () => {
    const lines = Array.from({ length: 50 }, (_, i) => `    at f${i} (${APP}:1:${i})`);
    const report = exceptionReport(
      errorWith(`Error\n${lines.join("\n")}`),
      { mechanism: "onerror", print: null },
      ENV,
    )!;
    const frames = report.$exception_list[0].stacktrace.frames;
    expect(frames).toHaveLength(30);
    expect(frames.at(-1)!.function).toBe("f0");
    expect(checkException(report)).not.toBeNull();
  });

  it("ties frames to the chunk ids posthog-cli injected", () => {
    const chunkIds = {
      [`Error\n    at ${APP}:1:20`]: "0197e6db-9a73-7b91-9e80-4e1b7158db5c",
      [`Error\n    at ${ORIGIN}/assets/print-Cc3d_1x9.js:1:20`]: "not a uuid",
      [`Error\n    at https://cdn.example.com/x.js:1:20`]: "0197e6db-9a73-7b91-9e80-4e1b7158db5d",
    };
    expect([...chunkIdsByFile(chunkIds, ORIGIN)]).toEqual([
      ["/assets/app-B2x_9kQe.js", "0197e6db-9a73-7b91-9e80-4e1b7158db5c"],
    ]);
    const report = exceptionReport(
      errorWith(V8_STACK),
      { mechanism: "onerror", print: null },
      { origin: ORIGIN, chunkIds },
    )!;
    const frames = report.$exception_list[0].stacktrace.frames;
    expect(frames.filter((f) => f.chunk_id).map((f) => f.filename)).toEqual([
      "/assets/app-B2x_9kQe.js",
      "/assets/app-B2x_9kQe.js",
      "/assets/app-B2x_9kQe.js",
    ]);
    expect(checkException(report)).not.toBeNull();
    expect(chunkIdsByFile("junk", ORIGIN).size).toBe(0);
  });
});

describe("the parts of a report", () => {
  it("takes only the site's own bundle files, as a path", () => {
    expect(ownFile(APP, ORIGIN)).toBe("/assets/app-B2x_9kQe.js");
    expect(ownFile(`${APP}?v=1#label=x`, ORIGIN)).toBe("/assets/app-B2x_9kQe.js");
    for (const url of [
      `${ORIGIN}/app`,
      `${ORIGIN}/app#label=${BARCODE}`,
      `${ORIGIN}/assets/style.css`,
      `${ORIGIN}/assets/sub/x.js`,
      `https://user:pw@nobslabels.com/assets/x.js`,
      "chrome-extension://abc/assets/x.js",
      "https://cdn.example.com/assets/x.js",
      "<anonymous>",
      "",
    ]) {
      expect(ownFile(url, ORIGIN), url).toBeNull();
    }
  });

  it("keeps a function's plain name, or none", () => {
    expect(functionName("Object.render")).toBe("render");
    expect(functionName("new Layout")).toBe("Layout");
    expect(functionName("async print")).toBe("print");
    expect(functionName("async*print")).toBe("print");
    expect(functionName("outer/<")).toBe("outer");
    expect(functionName("")).toBe("");
    expect(functionName("Object.<anonymous>")).toBe("");
    expect(functionName(`x${"y".repeat(80)}`)).toBe("");
  });

  it("names the type only when it is an error's", () => {
    expect(errorType(new TypeError("x"))).toBe("TypeError");
    expect(errorType(new DOMException("x", "NotAllowedError"))).toBe("NotAllowedError");
    class PrinterError extends Error {}
    expect(errorType(new PrinterError("x"))).toBe("Error");
    const renamed = new Error("x");
    renamed.name = "Ada Lovelace";
    expect(errorType(renamed)).toBe("Error");
    renamed.name = "AdaLovelace";
    expect(errorType(renamed)).toBe("Error");
    class LayoutError extends Error {
      override name = "Ada";
    }
    expect(errorType(new LayoutError("x"))).toBe("LayoutError");
    expect(errorType("TypeError")).toBe("Error");
  });
});

describe("reporter", () => {
  const report = (line: number) =>
    exceptionReport(
      errorWith(`Error\n    at f (${APP}:${line}:1)`),
      { mechanism: "onerror", print: null },
      ENV,
    );

  it("sends each error once per page load", () => {
    const send = vi.fn();
    const r = reporter(send);
    expect(r(report(1))).toBe(true);
    expect(r(report(1))).toBe(false);
    expect(r(report(2))).toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it(`sends at most ${MAX_REPORTS} a page load`, () => {
    const send = vi.fn();
    const r = reporter(send);
    for (let line = 1; line <= 20; line++) r(report(line));
    expect(send).toHaveBeenCalledTimes(MAX_REPORTS);
  });

  it("skips what isn't a report", () => {
    const send = vi.fn();
    expect(reporter(send)(null)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("in a build without stats (as tests are)", () => {
  it("listens for nothing and sends nothing", () => {
    const target = { addEventListener: vi.fn() };
    installCrashReports(target);
    expect(target.addEventListener).not.toHaveBeenCalled();
    expect(() => reportPrintError(new Error("x"), { transport: "usb" }, "crashed")).not.toThrow();
    expect(() => printStarted({ transport: "usb" })()).not.toThrow();
  });
});
