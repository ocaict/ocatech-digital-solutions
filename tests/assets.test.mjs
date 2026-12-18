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

test("assets/js/verify.js renders as text, never HTML, and auto-checks a ?code= link", async () => {
  const source = fs.readFileSync(path.join(jsDir, "verify.js"), "utf8");
  assert.doesNotMatch(source, /innerHTML|outerHTML|insertAdjacentHTML/);

  const node = (tag = "") => ({
    tag,
    className: "",
    textContent: "",
    children: [],
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
  });
  const resultBox = node("div");
  const input = { value: "" };
  const form = { elements: { code: input }, addEventListener() {} };
  const fetchCalls = [];

  const context = {
    document: {
      querySelector(selector) {
        if (selector === "#verify-form") return form;
        if (selector === "#verify-result") return resultBox;
        return null;
      },
      createElement: (tag) => node(tag),
      createTextNode: (text) => ({ textContent: text }),
    },
    location: { search: "?code=OCA-2026-001" },
    URLSearchParams,
    fetch: async (url, init) => {
      fetchCalls.push({ url, body: JSON.parse(init.body) });
      return {
        ok: true,
        json: async () => ({
          ok: true,
          name: "<img src=x onerror=alert(1)>",
          course: "Web Development",
          issuedOn: "2026-01-01",
        }),
      };
    },
  };

  vm.runInNewContext(source, context);
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(input.value, "OCA-2026-001");
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].url, "/api/verify");
  assert.deepEqual(fetchCalls[0].body, { code: "OCA-2026-001" });

  const result = resultBox.children[0];
  assert.equal(result.className, "verify-found");
  const textNodes = result.children.flatMap((item) => (item.children ? item.children : [item]));
  assert.ok(textNodes.some((item) => item.textContent === "Name: <img src=x onerror=alert(1)>"));
});

test("assets/js/verify.js ignores ?result=found query claims", async () => {
  const source = fs.readFileSync(path.join(jsDir, "verify.js"), "utf8");
  const node = (tag = "") => ({
    tag,
    className: "",
    textContent: "",
    children: [],
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
  });
  const resultBox = node("div");
  const form = { elements: { code: { value: "" } }, addEventListener() {} };
  let fetched = false;
  const context = {
    document: {
      querySelector(selector) {
        if (selector === "#verify-form") return form;
        if (selector === "#verify-result") return resultBox;
        return null;
      },
      createElement: (tag) => node(tag),
      createTextNode: (text) => ({ textContent: text }),
    },
    location: { search: "?result=found&name=Fake%20Name&course=Fake&issued=Today" },
    URLSearchParams,
    fetch: async () => {
      fetched = true;
      return { ok: true, json: async () => ({ ok: true }) };
    },
  };

  vm.runInNewContext(source, context);
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(fetched, false);
  assert.equal(resultBox.children.length, 0);
});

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
