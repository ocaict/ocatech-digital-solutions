import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { shared } from "../content/site.mjs";
import { header, footer } from "../templates/layout.mjs";

const site = JSON.parse(fs.readFileSync(new URL("../data/site.json", import.meta.url), "utf8"));
const assets = {};

function renderHeader(pathname) {
  return header(site, shared, assets, pathname);
}

function topLevelLabels(html) {
  const nav = html.match(/<nav id="site-nav"[^>]*>([\s\S]*?)<\/nav>/i)?.[1] || "";
  return [...nav.matchAll(/<a class="nav-direct"[^>]*>([^<]+)<\/a>|<summary class="nav-trigger"><span>([^<]+)<\/span>/g)]
    .map((match) => (match[1] || match[2]).replace(/&amp;/g, "&"));
}

test("header has five clean top-level items in order", () => {
  const html = renderHeader("/");
  assert.deepEqual(topLevelLabels(html), [
    "Courses",
    "Tutorials",
    "Services",
    "Verify Certificate",
    "About & Contact",
  ]);
});

test("header dropdowns carry the expected high-intent links", () => {
  const html = renderHeader("/");
  for (const href of [
    "/courses/", "/paths/", "/fees/", "/computer-skills-check/",
    "/services/", "/quote/", "/corporate-training/",
    "/about/", "/contact/",
  ]) {
    assert.ok(html.includes(`href="${href}"`), `header should link to ${href}`);
  }
  assert.equal((html.match(/<details class="nav-group/g) || []).length, 3);
});

test("header utility actions are Student sign in and Apply, with WhatsApp only outside the nav", () => {
  const html = renderHeader("/");
  const nav = html.match(/<nav id="site-nav"[^>]*>([\s\S]*?)<\/nav>/i)?.[1] || "";
  const actions = nav.match(/<div class="nav-actions">([\s\S]*?)<\/div>/i)?.[1] || "";

  assert.ok(actions.includes('href="/portal/login/"'));
  assert.ok(actions.includes('>Student sign in</a>'));
  assert.ok(actions.includes('href="/apply/"'));
  assert.ok(!/wa\.me|WhatsApp/i.test(nav), "nav should not contain a WhatsApp link");
  assert.match(html, /class="header-wa"[^>]*href="https:\/\/wa\.me\//);
});

test("active page and parent group are marked", () => {
  const fees = renderHeader("/fees/");
  assert.match(fees, /<details class="nav-group is-active"><summary class="nav-trigger"><span>Courses<\/span>/);
  assert.match(fees, /<a aria-current="page" href="\/fees\/">Course Fees<\/a>/);

  const tutorials = renderHeader("/tutorials/");
  assert.match(tutorials, /<a class="nav-direct" aria-current="page" href="\/tutorials\/">Tutorials<\/a>/);

  const quote = renderHeader("/quote/");
  assert.match(quote, /<details class="nav-group is-active"><summary class="nav-trigger"><span>Services<\/span>/);
  assert.match(quote, /<a aria-current="page" href="\/quote\/">Request Quote<\/a>/);
});

test("footer links every high-intent page, including skills check and quote", () => {
  const html = footer(site, shared);
  for (const href of [
    "/courses/", "/paths/", "/fees/", "/computer-skills-check/",
    "/tutorials/", "/services/", "/quote/", "/corporate-training/",
    "/verify/", "/about/", "/contact/", "/prospectus/",
  ]) {
    assert.ok(html.includes(`href="${href}"`), `footer should link to ${href}`);
  }
});
