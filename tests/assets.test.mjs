// Browser scripts must at least parse. A duplicate declaration once shipped
// unnoticed because the server tests never load these files.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jsDir = path.join(root, "assets", "js");

for (const name of fs.readdirSync(jsDir).filter((file) => file.endsWith(".js"))) {
  test(`assets/js/${name} parses as browser JavaScript`, async () => {
    const file = path.join(jsDir, name);
    const source = fs.readFileSync(file, "utf8");
    if (/^\s*(?:export|import)\b/m.test(source)) {
      // A module is parsed by the module loader, not vm.Script. The page
      // controller checks for document, so importing it here is safe.
      await assert.doesNotReject(
        import(pathToFileURL(file).href),
        `${name} must compile as a module without a syntax error`,
      );
      return;
    }
    assert.doesNotThrow(
      () => new vm.Script(source, { filename: name }),
      `${name} must compile without a duplicate declaration or syntax error`,
    );
  });
}
