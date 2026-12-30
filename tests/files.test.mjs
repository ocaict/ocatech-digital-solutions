import test from "node:test";
import assert from "node:assert/strict";

import { mayRead } from "../functions/api/portal/files.js";

const studentA = { student_id: "OCA-2026-001" };
const studentB = { student_id: "OCA-2026-002" };

test("anonymous callers may read nothing", () => {
  for (const key of [
    "materials/web/intro.pdf",
    "submissions/OCA-2026-001/work.zip",
    "receipts/OCA-2026-001/r.pdf",
  ]) {
    assert.equal(mayRead({ key, student: null, staff: false }), false, key);
  }
});

test("old materials keys are staff only after the materials cleanup", () => {
  assert.equal(mayRead({ key: "materials/web/intro.pdf", student: studentA, staff: false }), false);
  assert.equal(mayRead({ key: "materials/cyber/notes.pdf", student: studentA, staff: false }), false);
});

test("a student may read only their own private objects", () => {
  assert.equal(
    mayRead({ key: "submissions/OCA-2026-001/work.zip", student: studentA, staff: false }),
    true,
  );
  assert.equal(
    mayRead({ key: "submissions/OCA-2026-002/work.zip", student: studentA, staff: false }),
    false,
  );
  assert.equal(
    mayRead({ key: "receipts/OCA-2026-001/r.pdf", student: studentA, staff: false }),
    true,
  );
  assert.equal(
    mayRead({ key: "receipts/OCA-2026-002/r.pdf", student: studentA, staff: false }),
    false,
  );
});

test("legacy, unattributed keys are staff only", () => {
  // Written before student namespacing existed, so ownership cannot be proven.
  assert.equal(
    mayRead({ key: "submissions/lx3f9-a1b2-old.pdf", student: studentB, staff: false }),
    false,
  );
  assert.equal(
    mayRead({ key: "submissions/lx3f9-a1b2-old.pdf", student: studentB, staff: true }),
    true,
  );
  assert.equal(mayRead({ key: "private/keys.txt", student: studentA, staff: false }), false);
});

test("staff may read everything", () => {
  for (const key of ["materials/a/b.pdf", "submissions/x/y.zip", "receipts/z/r.pdf", "other/q"]) {
    assert.equal(mayRead({ key, student: null, staff: true }), true, key);
  }
});
