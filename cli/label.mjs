#!/usr/bin/env node
/**
 * No BS Labels on the command line: check a label, render it to a file, make
 * a label link, or run as an MCP server for an agent. See cli/README.md.
 *
 *   node cli/label.mjs help
 *
 * Runs from a checkout after `vp install`, on Node 22.18 or later: Node strips
 * the TypeScript types itself, and hooks.mjs handles the one bundler-only
 * import the app's sources use.
 */

if (!process.features?.typescript) {
  process.stderr.write(
    `label: needs Node 22.18 or later (TypeScript type stripping); this is ${process.version}.\n`,
  );
  process.exit(1);
}

await import("./hooks.mjs");
const { main } = await import("./main.ts");
process.exitCode = await main(process.argv.slice(2));
