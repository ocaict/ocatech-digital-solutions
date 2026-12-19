import fs from "node:fs";
import path from "node:path";

// All generated parts go in this one folder.
const OUT_DIR = "audit-report";

// Folders that are not part of the site audit: tooling caches, build output,
// media/fonts, old docs, tests and local-only folders.
const IGNORE_DIRS = new Set([
  "node_modules", ".git", ".wrangler", "dist", "build", ".astro", ".next",
  "coverage", ".vscode", ".github", ".freebuff", "backups", "inspirations",
  "docs", "tests", OUT_DIR,
]);
// Media folders under assets/ (keep assets/css and assets/js).
const IGNORE_ASSET_DIRS = new Set(["img", "fonts", "video", "incoming"]);

// Files that do not need audit or must never be shared.
const IGNORE_FILES = new Set([
  "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "export-repo.mjs",
  "audit-dump.json", "audit-full.json", "inspect-ocatech-full.mjs",
  "SITE-CONTENT.md", "OWNER-ACTIONS.md", "IMPLEMENTATION-PLAN.md", "SETUP.md",
  ".gitignore", ".dev.vars.example", "process_assets.py",
]);

const TEXT_EXTS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".html", ".htm", ".css",
  ".sql", ".toml", ".json", ".jsonc", ".md", ".txt", ".xml", ".yaml", ".yml",
  ".gs",
]);
// Files with no extension that are plain text.
const TEXT_NAMES = new Set(["_redirects", "_headers"]);

const MAX_FILE_BYTES = 400_000; // build.mjs and styles.css are large but needed
const MAX_CHUNK_BYTES = 160_000; // ~160 KB per file so uploads/pastes never truncate
const tree = [];
const skipped = [];
const blocks = [];

// Remove parts from an earlier run (and old parts in the repo root).
fs.mkdirSync(OUT_DIR, { recursive: true });
for (const dir of [".", OUT_DIR]) {
  for (const name of fs.readdirSync(dir)) {
    if (/^repo-part-\d+\.txt$/.test(name)) fs.unlinkSync(path.join(dir, name));
  }
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(".", full).replace(/\\/g, "/");
    if (entry.isDirectory()) {
      const underAssets = rel.startsWith("assets/");
      if (!IGNORE_DIRS.has(entry.name) && !(underAssets && IGNORE_ASSET_DIRS.has(entry.name))) {
        walk(full);
      }
      continue;
    }
    const ext = path.extname(entry.name).toLowerCase();
    if (
      IGNORE_FILES.has(entry.name) ||
      entry.name.startsWith(".env") ||
      entry.name.startsWith(".dev.vars") ||
      entry.name.startsWith("repo-part-") ||
      entry.name.endsWith(".local.gs") ||
      entry.name.endsWith(".pem") ||
      entry.name.endsWith(".key") ||
      entry.name.endsWith(".pk")
    ) {
      skipped.push(rel + " (ignored/secret)");
      continue;
    }
    const size = fs.statSync(full).size;
    if (!(TEXT_EXTS.has(ext) || TEXT_NAMES.has(entry.name)) || size > MAX_FILE_BYTES) {
      skipped.push(`${rel} (${Math.round(size / 1024)} KB, ${ext || "binary"})`);
      continue;
    }
    tree.push(rel);
    blocks.push(`\n===== FILE: ${rel} =====\n${fs.readFileSync(full, "utf8")}\n`);
  }
}

walk(".");

const header =
  `PROJECT FILE TREE (${tree.length} included, ${skipped.length} skipped):\n` +
  tree.map(f => `+ ${f}`).join("\n") + "\n\nSKIPPED:\n" +
  skipped.map(f => `- ${f}`).join("\n") + "\n\n";

let part = 1;
let current = header;

const out = (name) => path.join(OUT_DIR, name);

function flush() {
  fs.writeFileSync(out(`repo-part-${part}.txt`), current);
  part++;
  current = "";
}

for (const block of blocks) {
  if (Buffer.byteLength(block) > MAX_CHUNK_BYTES) {
    // Split one large file across parts so no part goes over the limit.
    if (current.length > header.length) flush();
    const lines = block.split("\n");
    const head = lines[0];
    const label = head.replace(/^===== FILE: | =====$/g, "");
    let piece = head + "\n";
    let first = true;
    for (let i = 1; i < lines.length; i++) {
      const next = (first ? "" : "") + lines[i] + "\n";
      if (Buffer.byteLength(piece + next) > MAX_CHUNK_BYTES) {
        if (current.length > header.length) flush();
        current += piece;
        piece = `${head} [continued: ${label}]\n`;
        first = false;
      }
      piece += next;
    }
    if (piece.trim().length > 0) {
      if (current.length > header.length) flush();
      current += piece;
    }
    continue;
  }
  if (Buffer.byteLength(current + block) > MAX_CHUNK_BYTES && current.length > header.length) flush();
  current += block;
}
if (current.length > 0) fs.writeFileSync(out(`repo-part-${part}.txt`), current);

console.log(`Done! Created ${part} file(s) in ${OUT_DIR}/: repo-part-1.txt ... repo-part-${part}.txt`);
