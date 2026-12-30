import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createD1 } from "./helpers/d1.mjs";
import { onRequestPost as applyPost } from "../functions/api/apply.js";
import { onRequestPost as payInitPost } from "../functions/api/pay/init.js";
import { onRequestGet as receiptGet } from "../functions/api/pay/receipt.js";
import { config } from "../functions/generated/chat-facts.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaSql = fs.readFileSync(path.join(root, "db", "schema.sql"), "utf8");
const courseData = JSON.parse(fs.readFileSync(path.join(root, "data", "courses.json"), "utf8")).courses;

const IN_PERSON_ONLY = ["hardware-maintenance-and-wifi-networking", "ccna-networking"];

function freshEnv() {
  const DB = createD1();
  DB.exec(schemaSql);
  return { DB, IP_SALT: "test-salt" };
}

function applyRequest(body) {
  return new Request("https://ict.ocatech.workers.dev/api/apply", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://ict.ocatech.workers.dev" },
    body: JSON.stringify(body),
  });
}

function payRequest(body) {
  return new Request("https://ict.ocatech.workers.dev/api/pay/init", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://ict.ocatech.workers.dev" },
    body: JSON.stringify(body),
  });
}

test("course data marks software courses online and keeps lab courses in person", () => {
  assert.equal(courseData.length, 17);
  const online = courseData.filter((course) => course.onlineAvailable === true).map((course) => course.slug);
  const inPersonOnly = courseData.filter((course) => course.onlineAvailable !== true).map((course) => course.slug);

  assert.equal(online.length, 15);
  assert.deepEqual(inPersonOnly.sort(), [...IN_PERSON_ONLY].sort());
  assert.deepEqual(config.onlineCourseSlugs, online);
  for (const slug of IN_PERSON_ONLY) {
    assert.equal(config.courseCatalog[slug].onlineAvailable, false, `${slug} must not advertise online delivery`);
  }
});

test("apply accepts live online for an online course", async () => {
  const env = freshEnv();
  const response = await applyPost({
    request: applyRequest({
      type: "learn",
      name: "Ngozi Eze",
      phone: "08031234567",
      course: "digital-marketing",
      mode: "Online",
      consent: "true",
    }),
    env,
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  const lead = await env.DB.prepare("SELECT mode FROM leads WHERE phone = '2348031234567'").first();
  assert.equal(lead.mode, "Online");
});

test("apply rejects live online for a course that needs physical equipment", async () => {
  const env = freshEnv();
  const response = await applyPost({
    request: applyRequest({
      type: "learn",
      name: "Chinedu Okafor",
      phone: "08165321429",
      course: "hardware-maintenance-and-wifi-networking",
      mode: "Online",
      consent: "true",
    }),
    env,
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.ok, false);
  assert.equal(body.message, "mode");
  const lead = await env.DB.prepare("SELECT id FROM leads WHERE phone = '2348165321429'").first();
  assert.equal(lead, null, "rejected application must not be saved");
});

test("apply still accepts in-person for a lab course", async () => {
  const env = freshEnv();
  const response = await applyPost({
    request: applyRequest({
      type: "learn",
      name: "Chinedu Okafor",
      phone: "08165321429",
      course: "hardware-maintenance-and-wifi-networking",
      mode: "In person",
      consent: "true",
    }),
    env,
  });
  assert.equal(response.status, 200);
});

test("payment rejects an unknown mode and online checkout for a lab course", async () => {
  const env = freshEnv();
  env.PAYSTACK_SECRET_KEY = "sk_test_dummy";

  const unknown = await payInitPost({
    request: payRequest({
      name: "Chinedu Okafor",
      phone: "08165321429",
      email: "chinedu@example.com",
      course: "digital-marketing",
      mode: "Hybrid",
      consent: true,
    }),
    env,
  });
  assert.equal(unknown.status, 400);

  const labOnline = await payInitPost({
    request: payRequest({
      name: "Chinedu Okafor",
      phone: "08165321429",
      email: "chinedu@example.com",
      course: "hardware-maintenance-and-wifi-networking",
      mode: "Online",
      consent: true,
    }),
    env,
  });
  assert.equal(labOnline.status, 400);
  const labBody = await labOnline.json();
  assert.match(labBody.message, /in person/i);
});

test("payment accepts online checkout for an online course", async () => {
  const env = freshEnv();
  env.DB.prepare("INSERT INTO lms_courses (course_slug, title, fee_kobo, delivery, published, is_custom) VALUES ('digital-marketing', 'Digital Marketing', 10000000, 'self_paced', 1, 0)").run();
  env.DB.prepare("INSERT INTO lms_modules (id, course_slug, title, position, published) VALUES (1, 'digital-marketing', 'Week 1', 1, 1)").run();
  env.DB.prepare("INSERT INTO lms_lessons (module_id, title, kind, body, position, published) VALUES (1, 'Lesson one', 'text', 'Hello', 1, 1)").run();
  env.PAYSTACK_SECRET_KEY = "sk_test_dummy";

  const origFetch = globalThis.fetch;
  let paystackBody = null;
  globalThis.fetch = async (url, options) => {
    paystackBody = JSON.parse(options.body);
    return new Response(JSON.stringify({
      status: true,
      data: { authorization_url: "https://checkout.paystack.com/test", access_code: "acc", reference: "ref" },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const response = await payInitPost({
      request: payRequest({
        name: "Ngozi Eze",
        phone: "08031234567",
        email: "ngozi@example.com",
        course: "digital-marketing",
        mode: "Online",
        consent: true,
      }),
      env,
    });
    assert.equal(response.status, 200);
    const { reference } = await response.json();
    const payment = await env.DB.prepare("SELECT status, mode FROM payments WHERE reference = ?").bind(reference).first();
    assert.equal(payment.status, "pending");
    assert.equal(payment.mode, "Online");
    assert.equal(paystackBody.metadata.mode, "Online");
    assert.ok(
      paystackBody.metadata.custom_fields.some((field) => field.variable_name === "learning_mode" && field.value === "Online"),
      "Paystack dashboard must show the chosen learning mode",
    );

    const receipt = await receiptGet({
      request: new Request(`https://ict.ocatech.workers.dev/api/pay/receipt?ref=${reference}`),
      env,
    });
    assert.equal(receipt.status, 200);
    const receiptBody = await receipt.json();
    assert.equal(receiptBody.payment.mode, "Online");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("corporate team enquiry keeps organisation, team size and topic on the lead", async () => {
  const env = freshEnv();
  const response = await applyPost({
    request: applyRequest({
      type: "team",
      name: "Ada Obi",
      organisation: "Cutix Plc",
      phone: "08031234567",
      team_size: "6–15 staff",
      topic: "Data and reporting",
      location: "Nnewi",
      mode: "In person",
      message: "Month-end reports are retyped by hand.",
      consent: "true",
      sourcePage: "/corporate-training/",
    }),
    env,
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);

  const lead = await env.DB.prepare("SELECT type, mode, course, message FROM leads WHERE phone = ?")
    .bind("2348031234567")
    .first();
  assert.equal(lead.type, "team");
  assert.equal(lead.mode, "In person");
  assert.ok(!lead.course, "a team enquiry must not carry a course slug");
  assert.match(lead.message, /Organisation: Cutix Plc/);
  assert.match(lead.message, /Team size: 6–15 staff/);
  assert.match(lead.message, /Topic: Data and reporting/);
  assert.match(lead.message, /Month-end reports are retyped by hand\./);
});

test("corporate team enquiry accepts training at the client's own venue", async () => {
  const env = freshEnv();
  const response = await applyPost({
    request: applyRequest({
      type: "team",
      name: "Chidi Nwosu",
      organisation: "Iyi-Enu Hospital",
      phone: "08031234568",
      team_size: "16–30 staff",
      topic: "Office productivity",
      location: "Ogidi",
      mode: "At your premises",
      consent: "true",
      sourcePage: "/corporate-training/",
    }),
    env,
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);

  const lead = await env.DB.prepare("SELECT type, mode, message FROM leads WHERE phone = ?")
    .bind("2348031234568")
    .first();
  assert.equal(lead.type, "team");
  assert.equal(lead.mode, "At your premises");
  assert.match(lead.message, /Organisation: Iyi-Enu Hospital/);
});
