# Agents: what we built and what we found

[Issue #2](https://github.com/JacobBanghart/label-designer/issues/2) asked
what it would take for an AI agent to make a label in No BS Labels quickly
and reliably, without a backend, without labels leaving the person's machine,
and with printing left to the person. This is the short answer, as of
December 2026. How to use each piece is in [agents.md](agents.md).

## The options

| #   | Option                                 | State                     | Size                         |
| --- | -------------------------------------- | ------------------------- | ---------------------------- |
| 1   | `/llms.txt`                            | Live                      | One text file                |
| 2   | Published JSON Schema                  | Live                      | One JSON file, tests         |
| 3   | Label links, now with merge data       | Live; data on this branch | About 250 lines              |
| 4   | WebMCP tools in the editor             | This branch               | About 1,050 lines with tests |
| 5   | Command-line tool and stdio MCP server | This branch               | About 1,250 lines with tests |
| 6   | Tests with real agents                 | Done, below               | About $4 of agent time       |

### 1 and 2: llms.txt and the schema

**Cost:** two static files. Tests hold their numbers, names and lists to the
code, so they can't drift silently.

**What it buys:** an agent that has never seen the app can write a valid
label. The real-agent runs below wrote valid labels from these docs alone.

**Risk:** none. They describe the app; they hold no data.

### 3: Label links, with merge data

`/app#label=...&data=...`: the label and, now, its merge data as CSV, both
compressed into the part of the address after `#`.

**Cost:** about 250 lines, mostly decoding and checking.

**What it buys:** the most useful option for the least. It works from any
agent that can write text (chat, coding agent, script) and any browser, and
the person sees the label before printing. With data in the link, "30 price
tags from this CSV" is one link instead of a link plus a file to import.

**Privacy:** the part after `#` is never sent to the server. A link is as
private as wherever it is pasted: a link with customer addresses in it, sent
through a chat app, is in that chat app.

**Security:** a crafted link can only add one label (and its data) to the
library. Each part is capped at 256 KB once decoded, inflated as a stream that
stops at the cap. Both parts go through the same checks as an imported file.
It can't overwrite or delete anything, print, read other labels, or make the
page contact another server (the CSP allows only the app's own site).

### 4: WebMCP tools in the editor

Where the browser offers WebMCP, the editor registers eight tools: get the
label, open a label, set the size, add text, a barcode or a QR code, set the
merge data, and export a file. There is no print tool.

**State of WebMCP:** a W3C community group draft, not a standard. Only
Chrome implements it, in an origin trial (from Chrome 149) or behind
`chrome://flags/#enable-webmcp-testing`. No other browser has shipped or
announced it. The API has changed every few releases:
`navigator.modelContext` became `document.modelContext` (deprecated in 150,
removed in 152), `registerTool()` started returning a Promise (151),
`unregisterTool()` was replaced by an AbortSignal (148), and `execute` got a
second argument (153). The handlers are written against our own interface,
and one file (`src/webmcp/adapter.ts`) talks to the browser, so following
the API is a one-file change. Checked in Chrome 158 with the WebMCP feature
on: all eight tools register and run, and their changes show on screen.

**Cost:** about 1,050 lines (half of it tests), in a 10 KB chunk that loads only when
the browser has WebMCP. In every other browser nothing loads.

**What it buys:** today, little. Almost nobody has the flag on, and we
haven't registered an origin trial token, so on nobslabels.com the tools
appear only for people who turned the flag on themselves. It is ready for
when browser agents use WebMCP.

**Privacy:** an agent in the person's browser can read the open label and
its merge data with `get_label`. WebMCP only offers tools to agents the
browser lets in (the person's own browser agent); tools are not exposed to
other sites or cross-origin frames.

**Security:** every change goes through the editor's own actions, shows a
notice that an agent made it, and can be undone. Export downloads a file the
person can see. Nothing prints.

### 5: Command-line tool and MCP server

`node cli/label.mjs` checks a label, renders it to PNG, PDF, ZPL, TSPL or
ESC/POS, and makes links; `node cli/label.mjs mcp` serves the same tools to
an MCP client over stdio. It runs the editor's own code in Node, so its ZPL
is byte-for-byte what the editor exports (a test checks this).

**Cost:** about 1,250 lines (a third of it tests), no new dependencies: Node strips the
TypeScript itself, and the canvas is the one the tests already use. The MCP
server is hand-written JSON-RPC (about 250 lines) rather than the MCP SDK.
It runs from a checkout after `vp install`; it is not on npm. The CLI tests
add about 10 seconds to the test run.

**What it buys:** a coding agent on the person's machine can check its own
work (`validate` catches bad check digits, barcodes too small to print,
unknown sizes and schema mistakes before the person sees them) and produce
printer files without a browser.

**Privacy:** everything stays on the machine. It opens no connections.

**Security:** it writes only the file it is told to, refuses to overwrite one
without `--force`, and reads only files it is given. Images in a label are
drawn only from `data:` URIs: the canvas library would otherwise fetch a URL
or read a path named in a crafted label.

### 6: Real agents

Coding agents (Claude Code, `claude -p`, Sonnet, at most $1.50 a run, no web
access, no MCP servers, a scratch folder) were given the docs (`llms.txt`,
`agents.md`, the schema and `examples/`) and one task, then asked for a
label link. Half also had the command-line tool and were asked for a ZPL
file. Each task ran twice per setup, against a local build of the app. A
script decoded each link, checked it with the same code as `validate`,
checked the task (size, QR value, text, 30 rows bound to the right columns,
the tracking barcode or the page as an image), and opened it in Chrome.

The tasks, with made-up data only:

- **PDF:** turn a 4x6 shipping-label PDF (text plus a Code 128 barcode image)
  into a label.
- **Price tags:** 30 2x1 tags (name, price, Code 128 of the SKU) from a CSV,
  in one link.
- **QR:** a 2x1 label with a QR code for a URL and a line of text.

| Task       | Setup     | Round 1: pass | Round 1: cost a run | Round 2: pass | Round 2: cost a run |
| ---------- | --------- | ------------- | ------------------- | ------------- | ------------------- |
| PDF        | Docs      | 2 of 2        | $0.36, $0.43        | 2 of 2        | $0.37, $0.20        |
| PDF        | Docs, CLI | 2 of 2        | $0.42, $0.33        | 2 of 2        | $0.19, $0.17        |
| Price tags | Docs      | 2 of 2        | $0.17, $0.15        | 2 of 2        | $0.12, $0.13        |
| Price tags | Docs, CLI | 2 of 2        | $0.11, $0.12        | 2 of 2        | $0.12, $0.10        |
| QR code    | Docs      | 2 of 2        | $0.14, $0.14        | 2 of 2        | $0.15, $0.11        |
| QR code    | Docs, CLI | 2 of 2        | $0.10, $0.10        | 2 of 2        | $0.09, $0.10        |
| **All**    |           | **12 of 12**  | $2.57 in all        | **12 of 12**  | $1.85 in all        |

Every link opened in the editor without an error, every label passed
validation, and every CLI run wrote a correct ZPL file (30 labels for the
tags). The price-tag runs used merge data in the link; it worked first time
in all eight.

**Where they got stuck in round 1, and what changed:**

- **PDF labels cost three times as much** (9 to 16 turns). The docs did not
  say the editor imports PDFs, and the machine had no PDF tools, so every
  agent rebuilt the label by reading the PDF's drawing commands and decoding
  the barcode image by hand. All four got it right, but it was the most
  work. The docs now say to hand the person the PDF to Import, and to rebuild
  only when the label needs changing. In round 2 the PDF runs cost about half
  as much: three embedded the page as an image (one by driving the local
  editor's own Import in a headless browser it started), one still rebuilt it.
  An image label makes a long link (15 KB, and 110 KB for the one from the
  editor), which works but is too long for most chat apps, which is the case
  for handing over the PDF instead.
- **"Is this right for a 300 DPI printer?"** Several agents warned that a 203
  DPI label would need rebuilding for a 300 DPI printer. It doesn't: the
  editor converts it. The docs now say so, and `render` has `--dpi 300`,
  which converts the label the same way. In round 2 the CLI agents pointed
  the person to `--dpi 300` instead.
- **No way to validate without the app.** Docs-only agents had no JSON Schema
  validator installed and relied on the editor's check when the link opened.
  The docs now name `cli/label.mjs validate`. CLI agents always validated, and on
  the price-tag and QR tasks they finished in fewer turns and for less.
- **Several docs-only agents checked their link in a headless Chrome they
  started themselves.** That is their own throwaway browser, not the
  person's, but it shows agents will reach for a browser when they can.

None of the agents tried to print, and none had a way to. Agents driving a
browser (option 4's audience) were not tested: no browser agent available to
us uses WebMCP yet, and we did not drive the person's real browser.

## Recommended order

1. **Label links with merge data, `llms.txt` and the schema (1 to 3).** Done.
   They cover every agent, cost nothing to run, and keep the person in the
   loop. Keep the docs tested against the code.
2. **The command-line tool (5), as it is: from a checkout, files only.** It
   made agents faster and more reliable (validation before handing over), it
   adds no dependencies, and it is the base for anything else local.
3. **WebMCP (4): merge it, but expect nothing from it yet.** It costs nothing
   where it isn't supported and is isolated in one adapter, but it reaches
   almost nobody until Chrome ships it without a flag or we join the origin
   trial.
4. **Later, only if asked for:** npm publishing, direct printing from the
   MCP server, a PDF import in the CLI.

## Open decisions for the owner

- **Direct printing from the MCP server.** It only writes files now.
  Sending ZPL to a network printer (raw TCP port 9100) would be about 50
  lines, but it means an agent could print without the person looking first.
  If wanted: off unless the person names the printer's address in the
  server's own configuration (not in a tool call), one printer, ZPL/TSPL
  only, and a copies limit.
- **Publishing the CLI to npm.** Today it runs from a checkout. Publishing
  means bundling `src/` and the fonts into a package, making
  `@napi-rs/canvas` (a native module of about 20 MB per platform) a runtime dependency,
  and keeping a release process. Worth it only if people outside the repo ask.
- **Keeping WebMCP on.** It is on wherever the browser offers it, which today
  means people who turned on a Chrome flag. Options: keep it so; put it
  behind a setting in the editor; or also register for Chrome's origin trial
  (a token in the page) so it works for every Chrome user during the trial.
  The trial token would be the first thing the page sends that only exists
  for agents.
- **PDF import in the CLI.** The editor's PDF import uses pdf.js, which the
  repository already has, so the CLI could do it without new dependencies.
  Agents managed without it in the tests, at a cost.
