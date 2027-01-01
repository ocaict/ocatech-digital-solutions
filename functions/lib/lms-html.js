// Safe rich text HTML for lessons, project instructions and quiz instructions.
// One allowlist is used when staff save and again when the learner page renders.
// No dependencies and no inline styles, so the strict CSP stays the same.

const ALLOWED = new Set([
  "p", "br", "h2", "h3", "strong", "em", "b", "i",
  "ul", "ol", "li", "a", "code", "pre", "blockquote", "hr", "img",
]);
const VOID = new Set(["br", "hr", "img"]);
const RENAME = { b: "strong", i: "em" };
// Tags whose content is removed, not just the tag itself.
const DROP_CONTENT = new Set([
  "script", "style", "iframe", "object", "embed", "svg", "math",
  "template", "noscript", "textarea", "select", "option", "head", "title",
  "canvas", "audio", "video",
]);
// Open tags that close an open tag of the same or earlier block first.
const CLOSE_BEFORE = {
  p: ["p"],
  h2: ["p", "h2", "h3"],
  h3: ["p", "h2", "h3"],
  li: ["p", "li"],
  ul: ["p"],
  ol: ["p"],
  blockquote: ["p"],
  pre: ["p"],
};
const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeEntities(text) {
  return String(text ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (all, code) => {
    const key = String(code).toLowerCase();
    if (key.startsWith("#x")) {
      const point = Number.parseInt(key.slice(2), 16);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
    }
    if (key.startsWith("#")) {
      const point = Number.parseInt(key.slice(1), 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
    }
    return NAMED_ENTITIES[key] ?? all;
  });
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

function cleanValue(value) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
}

function safeHref(value) {
  const text = cleanValue(value);
  if (!text) return "";
  if (/^(https?:|mailto:)/i.test(text)) return text;
  if (text.startsWith("/") && !text.startsWith("//")) return text;
  if (text.startsWith("#")) return text;
  return "";
}

function safeImageSrc(value) {
  const text = cleanValue(value);
  if (!text) return "";
  if (text.startsWith("/") && !text.startsWith("//")) return text;
  if (/^https:\/\/i\.ytimg\.com\//i.test(text)) return text;
  return "";
}

function parseAttrs(attrText) {
  const attrs = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>`]+)))?/g;
  let match;
  while ((match = re.exec(String(attrText || "")))) {
    const name = match[1].toLowerCase();
    if (name === "style" || name.startsWith("on")) continue;
    const value = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
    if (!(name in attrs)) attrs[name] = value;
  }
  return attrs;
}

function renderOpen(tag, attrText) {
  if (tag === "br") return "<br>";
  if (tag === "hr") return "<hr>";
  const attrs = parseAttrs(attrText);
  if (tag === "img") {
    const src = safeImageSrc(attrs.src);
    if (!src) return "";
    const alt = cleanValue(attrs.alt).slice(0, 200);
    return `<img src="${esc(src)}" alt="${esc(alt)}">`;
  }
  if (tag === "a") {
    const href = safeHref(attrs.href);
    const title = cleanValue(attrs.title).slice(0, 200);
    const bits = [];
    if (href) bits.push(`href="${esc(href)}"`);
    if (title) bits.push(`title="${esc(title)}"`);
    if (href && /^(https?:|mailto:)/i.test(href)) bits.push('rel="noopener noreferrer"');
    return bits.length ? `<a ${bits.join(" ")}>` : "<a>";
  }
  return `<${tag}>`;
}

/**
 * Clean untrusted rich text with a small allowlist.
 * Disallowed tags lose the tag but keep readable text. Script-like tags and
 * all attributes outside the allowlist are removed.
 */
export function sanitizeRichHtml(input) {
  const src = String(input ?? "").replace(/\r\n?/g, "\n");
  let out = "";
  let i = 0;
  const stack = [];

  const popOne = () => {
    const tag = stack.pop();
    out += `</${tag}>`;
  };

  while (i < src.length) {
    const lt = src.indexOf("<", i);
    if (lt === -1) {
      out += src.slice(i);
      break;
    }
    if (lt > i) out += src.slice(i, lt);
    if (src.startsWith("<!--", lt)) {
      const end = src.indexOf("-->", lt + 4);
      i = end === -1 ? src.length : end + 3;
      continue;
    }
    const next = src[lt + 1] || "";
    if (next === "!" || next === "?") {
      const end = src.indexOf(">", lt + 2);
      i = end === -1 ? src.length : end + 1;
      continue;
    }
    if (next === "/") {
      const match = /^<\/([a-zA-Z][a-zA-Z0-9]*)\s*>/.exec(src.slice(lt));
      if (!match) {
        out += "&lt;";
        i = lt + 1;
        continue;
      }
      i = lt + match[0].length;
      const rawTag = match[1].toLowerCase();
      const tag = RENAME[rawTag] || rawTag;
      if (!ALLOWED.has(tag) || VOID.has(tag)) continue;
      const at = stack.lastIndexOf(tag);
      if (at === -1) continue;
      while (stack.length > at) popOne();
      continue;
    }
    if (!/[a-zA-Z]/.test(next)) {
      out += "&lt;";
      i = lt + 1;
      continue;
    }
    // Find the tag end, skipping quoted attribute values.
    let j = lt + 1;
    let quote = "";
    while (j < src.length) {
      const ch = src[j];
      if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      j += 1;
    }
    if (j >= src.length) {
      out += "&lt;";
      i = lt + 1;
      continue;
    }
    const raw = src.slice(lt + 1, j);
    const match = /^([a-zA-Z][a-zA-Z0-9]*)([\s\S]*)$/.exec(raw);
    if (!match) {
      out += "&lt;";
      i = lt + 1;
      continue;
    }
    i = j + 1;
    const rawTag = match[1].toLowerCase();
    const attrText = match[2] || "";
    if (DROP_CONTENT.has(rawTag)) {
      const closeRe = new RegExp(`</${rawTag}\\s*>`, "i");
      const rest = src.slice(i);
      const found = closeRe.exec(rest);
      i = found ? i + found.index + found[0].length : src.length;
      continue;
    }
    if (!ALLOWED.has(rawTag)) continue;
    const tag = RENAME[rawTag] || rawTag;
    if (VOID.has(tag)) {
      out += renderOpen(tag, attrText);
      continue;
    }
    if (stack.length >= 50) continue;
    if (tag === "a") {
      const at = stack.lastIndexOf("a");
      if (at !== -1) {
        while (stack.length > at) popOne();
      }
    }
    const closeList = CLOSE_BEFORE[tag] || [];
    while (stack.length && closeList.includes(stack[stack.length - 1])) popOne();
    out += renderOpen(tag, attrText);
    stack.push(tag);
  }
  while (stack.length) popOne();
  return out.trim();
}

/** Length of the readable text in an HTML string, used for the save limit. */
export function richTextLength(html) {
  const text = decodeEntities(String(html ?? "").replace(/<[^>]*>/g, " "));
  return text.replace(/\s+/g, " ").trim().length;
}
