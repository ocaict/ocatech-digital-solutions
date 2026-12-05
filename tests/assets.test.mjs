// Browser scripts must at least parse. A duplicate declaration once shipped
// unnoticed because the server tests never load these files.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jsDir = path.join(root, "assets", "js");

for (const name of fs.readdirSync(jsDir).filter((file) => file.endsWith(".js"))) {
  test(`assets/js/${name} parses as browser JavaScript`, () => {
    const source = fs.readFileSync(path.join(jsDir, name), "utf8");
    assert.doesNotThrow(
      () => new vm.Script(source, { filename: name }),
      `${name} must compile without a duplicate declaration or syntax error`,
    );
  });
}
