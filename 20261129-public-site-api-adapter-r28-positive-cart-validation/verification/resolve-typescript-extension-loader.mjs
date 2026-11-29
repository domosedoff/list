import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

/** Resolve extensionless relative imports in small Node-only route tests. */
export async function resolve(specifier, context, nextResolve) {
  if (!specifier.startsWith(".") || /\.[A-Za-z0-9]+$/u.test(specifier)) {
    return nextResolve(specifier, context);
  }

  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND") throw error;
  }

  for (const extension of [".ts", ".tsx", ".js", ".mjs"]) {
    try {
      return await nextResolve(`${specifier}${extension}`, context);
    } catch (error) {
      if (error?.code !== "ERR_MODULE_NOT_FOUND") throw error;
    }
  }
  return nextResolve(specifier, context);
}

/** Load JSON imports as modules for Node route tests, matching the app bundler's JSON import behavior. */
export async function load(url, context, nextLoad) {
  if (new URL(url).pathname.endsWith(".json")) {
    const json = JSON.parse(await readFile(fileURLToPath(url), "utf8"));
    return { format: "module", shortCircuit: true, source: `export default ${JSON.stringify(json)};` };
  }
  return nextLoad(url, context);
}
