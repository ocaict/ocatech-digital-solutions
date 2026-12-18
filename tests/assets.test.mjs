// Browser scripts must at least parse. A duplicate declaration once shipped
// unnoticed because the server tests never load these files.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shell } from "../templates/layout.mjs";
import { systemPrompt } from "../functions/generated/chat-facts.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jsDir = path.join(root, "assets", "js");
const distDir = path.join(root, "dist");
const site = JSON.parse(fs.readFileSync(path.join(root, "data", "site.json"), "utf8"));

test("built pages use the google-site-verification value from data/site.json", () => {
  const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
  const tags = [...html.matchAll(/<meta name="google-site-verification" content="([^"]*)">/g)];
  assert.equal(tags.length, 1);
  assert.equal(tags[0][1], site.googleSiteVerification);
});

test("chat prompt uses the generated FACTS instead of hard-coded fees or power claims", () => {
  const [instructions] = systemPrompt.split("\n\nFACTS:\n");
  assert.match(instructions, /exact figures from the FACTS/i);
  assert.doesNotMatch(instructions, /₦\s?[\d,]+/, "do not hard-code fees in the chat prompt instructions");
  assert.doesNotMatch(instructions, /generator/i, "do not claim a generator that is not in site data");
  assert.match(instructions, /stable power supply/i);
});

test("shell omits the google-site-verification tag when no value is set", () => {
  const html = shell({
    title: "Title",
    description: "Description",
    canonical: "https://example.com/",
    body: "",
    assets: { font: "/font.woff2", css: "/styles.css", main: "/main.js" },
  });
  assert.doesNotMatch(html, /google-site-verification/);
});

test("contact page wires the quick form to form.js", () => {
  const html = fs.readFileSync(path.join(distDir, "contact", "index.html"), "utf8");
  assert.match(html, /<form[^>]*id="apply-form"[^>]*action="\/api\/apply"/);
  assert.match(html, /<script[^>]*src="\/assets\/form\.[a-f0-9]+\.js"[^>]*defer/);
  assert.match(html, /id="form-errors"/);
});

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
