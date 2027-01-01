// Rich text sanitizer: allowlist, script and attribute removal, limits.

import test from "node:test";
import assert from "node:assert/strict";

import { sanitizeRichHtml, richTextLength } from "../functions/lib/lms-html.js";
import { renderLessonBody } from "../functions/lib/lms-player.js";
import { cleanRichField } from "../functions/lib/lms-staff.js";

test("renderLessonBody renders rich HTML and keeps plain text escaped", () => {
  assert.equal(
    renderLessonBody('<h2>Title</h2><p>Hello <strong>you</strong><script>alert(1)</script></p><ul><li>One</li></ul>', "html"),
    "<h2>Title</h2><p>Hello <strong>you</strong></p><ul><li>One</li></ul>",
  );
  assert.equal(renderLessonBody("<p>Plain</p>", "text"), "<p>&lt;p&gt;Plain&lt;/p&gt;</p>");
});

test("cleanRichField sanitizes HTML and enforces the text limit", () => {
  const saved = cleanRichField('<p onclick="x()">Hello <b>you</b></p>', 100, "html");
  assert.equal(saved.ok, true);
  assert.equal(saved.format, "html");
  assert.equal(saved.value, "<p>Hello <strong>you</strong></p>");
  const tooLong = cleanRichField(`<p>${"a".repeat(101)}</p>`, 100, "html");
  assert.equal(tooLong.ok, false);
  const plain = cleanRichField("Line one\n\nLine two", 100, "text");
  assert.equal(plain.format, "text");
  assert.equal(plain.value, "Line one\n\nLine two");
});

test("keeps allowed formatting tags", () => {
  const input = '<h2>Title</h2><p>Hello <strong>bold</strong> and <em>soft</em>.</p><ul><li>One</li><li>Two</li></ul><ol><li>First</li></ol><blockquote><p>Note</p></blockquote><pre><code>let a = 1;</code></pre><hr>';
  const out = sanitizeRichHtml(input);
  assert.match(out, /<h2>Title<\/h2>/);
  assert.match(out, /<strong>bold<\/strong>/);
  assert.match(out, /<em>soft<\/em>/);
  assert.match(out, /<ul><li>One<\/li><li>Two<\/li><\/ul>/);
  assert.match(out, /<blockquote><p>Note<\/p><\/blockquote>/);
  assert.match(out, /<pre><code>let a = 1;<\/code><\/pre>/);
  assert.match(out, /<hr>/);
});

test("renames b and i to strong and em", () => {
  assert.equal(sanitizeRichHtml("<p><b>B</b><i>I</i></p>"), "<p><strong>B</strong><em>I</em></p>");
});

test("removes script and style content", () => {
  const out = sanitizeRichHtml('<p>Hi</p><script>alert(1)</script><style>p{color:red}</style><p>Bye</p>');
  assert.equal(out, "<p>Hi</p><p>Bye</p>");
});

test("removes event handlers, style attributes and unknown tags", () => {
  const out = sanitizeRichHtml('<p onclick="x()" style="color:red">Text</p><div class="x"><span>Inner</span></div>');
  assert.equal(out, "<p>Text</p>Inner");
});

test("blocks javascript and data links", () => {
  const bad = sanitizeRichHtml('<a href="javascript:alert(1)">Click</a>');
  assert.equal(bad, "<a>Click</a>");
  const good = sanitizeRichHtml('<a href="https://example.com" onclick="x()">Site</a>');
  assert.equal(good, '<a href="https://example.com" rel="noopener noreferrer">Site</a>');
  const internal = sanitizeRichHtml('<a href="/courses/">Course</a>');
  assert.equal(internal, '<a href="/courses/">Course</a>');
});

test("only keeps same-site images", () => {
  assert.equal(sanitizeRichHtml('<img src="/assets/img/a.png" alt="Lab" onerror="x()">'), '<img src="/assets/img/a.png" alt="Lab">');
  assert.equal(sanitizeRichHtml('<img src="https://evil.example/x.png" alt="x">'), "");
});

test("closes open tags and drops stray closing tags", () => {
  assert.equal(sanitizeRichHtml("<p>Open <strong>bold"), "<p>Open <strong>bold</strong></p>");
  assert.equal(sanitizeRichHtml("Text</div></p>"), "Text");
});

test("keeps entities and escapes broke notation", () => {
  assert.equal(sanitizeRichHtml("<p>5 &lt; 6 &amp; 7 &gt; 2</p>"), "<p>5 &lt; 6 &amp; 7 &gt; 2</p>");
  assert.equal(sanitizeRichHtml("a < b"), "a &lt; b");
});

test("counts visible text length", () => {
  assert.equal(richTextLength("<p>Hello <strong>world</strong></p><p>Again</p>"), 17);
});
