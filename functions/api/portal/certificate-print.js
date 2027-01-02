// GET /portal/certificates/{code}/print — Printable A4 certificate with QR verification code.
// Only the owning signed-in learner (or active staff) may view a certificate print page.

import { CSS, LMS_CSS } from "../../generated/lms-shell.mjs";
import { resolveLmsAccount } from "../../lib/lms.js";
import { verifyAdminSession } from "../../lib/auth.js";
import { esc, htmlResponse, redirectResponse, renderMessagePage } from "../../lib/lms-player.js";
import { generateSvgQr } from "../../../tools/qr.mjs";

export async function onRequestGet(context) {
  const { request, env, params } = context;
  const code = String(params?.code || "").trim().toUpperCase();

  if (!env?.DB) {
    return htmlResponse(renderMessagePage({ heading: "Unavailable", text: "Database is unavailable right now." }), 503);
  }

  const account = await resolveLmsAccount(request, env);
  if (!account) {
    const next = encodeURIComponent(`/portal/certificates/${encodeURIComponent(code)}/print`);
    return redirectResponse(`/portal/login/?next=${next}`);
  }

  if (!code || !/^[A-Z0-9-]{4,40}$/.test(code)) {
    return htmlResponse(renderMessagePage({ heading: "Invalid code", text: "That certificate code is not valid." }), 400);
  }

  const cert = await env.DB.prepare(
    `SELECT c.code, c.name, c.course, c.issued_on, c.revoked, c.student_id, s.account_id
     FROM certificates c
     LEFT JOIN students s ON s.student_id = c.student_id
     WHERE UPPER(c.code) = ?
     LIMIT 1`,
  )
    .bind(code)
    .first();

  if (!cert) {
    return htmlResponse(renderMessagePage({ heading: "Certificate not found", text: "No certificate matches that code." }), 404);
  }

  const staffSession = await verifyAdminSession(env.DB, request).catch(() => null);
  const owns = cert.account_id != null && Number(cert.account_id) === Number(account.id);
  if (!owns && !staffSession) {
    return htmlResponse(renderMessagePage({ heading: "Access denied", text: "You can only print certificates issued to your own account." }), 403);
  }

  if (Number(cert.revoked) === 1) {
    return htmlResponse(renderMessagePage({ heading: "Certificate revoked", text: "This certificate has been revoked and cannot be printed." }), 403);
  }

  const origin = new URL(request.url).origin;
  const verifyUrl = `${origin}/verify/?code=${encodeURIComponent(cert.code)}`;
  const qrSvg = generateSvgQr(verifyUrl, 108, "#071125");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Certificate ${esc(cert.code)} | OCATECH Digital Solutions</title>
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/assets/img/favicon-32.png" sizes="32x32">
<link rel="preload" href="/assets/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${CSS}">
<link rel="stylesheet" href="${LMS_CSS}">
</head>
<body class="cert-print-body">
  <div class="cert-toolbar no-print">
    <a class="button button-small button-outline" href="/portal/certificates/">Back to certificates</a>
    <a class="button button-small button-outline" href="/verify/?code=${encodeURIComponent(cert.code)}">Verify link</a>
    <p class="cert-toolbar-hint">Use your browser’s Print menu (Ctrl+P / Share → Print) to print or save as PDF.</p>
  </div>
  <main class="cert-sheet" role="main" aria-label="Certificate of completion">
    <div class="cert-border">
      <header class="cert-header">
        <img src="/assets/img/logo-192.webp" alt="OCATECH Digital Solutions logo" width="64" height="66">
        <div>
          <p class="cert-org">OCATECH Digital Solutions</p>
          <p class="cert-sub">62 New Market Road, Onitsha, Anambra State, Nigeria</p>
        </div>
      </header>
      <p class="cert-kicker">Certificate of Completion</p>
      <p class="cert-lead">This certifies that</p>
      <h1 class="cert-recipient">${esc(cert.name)}</h1>
      <p class="cert-lead">has completed the course</p>
      <h2 class="cert-course">${esc(cert.course)}</h2>
      <footer class="cert-footer">
        <div class="cert-meta">
          <p><strong>Issued:</strong> ${esc(cert.issued_on || "")}</p>
          <p><strong>Certificate code:</strong> <span class="cert-code">${esc(cert.code)}</span></p>
          <p class="cert-verify-url">Verify at ${esc(verifyUrl)}</p>
        </div>
        <div class="cert-qr">
          ${qrSvg}
          <span>Scan to verify</span>
        </div>
      </footer>
    </div>
  </main>
</body>
</html>`;

  return htmlResponse(html, 200);
}
