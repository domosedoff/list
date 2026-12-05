import { register } from "node:module";

register("./resolve-typescript-extension-loader.mjs", import.meta.url);
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

/** Load JSON imports as modules for Node route tests, matching the app bundler. */
export async function load(url, context, nextLoad) {
  if (new URL(url).pathname.endsWith(".json")) {
    const json = JSON.parse(await readFile(fileURLToPath(url), "utf8"));
    return { format: "module", shortCircuit: true, source: `export default ${JSON.stringify(json)};` };
  }
  return nextLoad(url, context);
}
