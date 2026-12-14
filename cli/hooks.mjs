/**
 * Lets plain Node run the app's TypeScript sources (src/core and friends).
 *
 * Node 22.18+ strips TypeScript types on its own, and the sources use only
 * erasable syntax (tsconfig's erasableSyntaxOnly), so the one thing left is
 * the bundler-style `import url from "./font.woff2?url"` that src/core/fonts.ts
 * uses for the bundled typefaces. Here that resolves to the file's path on
 * disk, which cli/render.ts hands to the canvas's font registry.
 */

import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith("?url")) {
      const url = new URL(specifier, context.parentURL);
      return { url: url.href, shortCircuit: true, format: "module" };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith("?url")) {
      const path = fileURLToPath(url.slice(0, -"?url".length));
      return {
        format: "module",
        source: `export default ${JSON.stringify(path)};`,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});
