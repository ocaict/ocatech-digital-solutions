// Small, script-free pages for the signed links in webinar emails.
// Inline styles only; each response sets its own strict CSP.

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[character]));
}

/**
 * @param {object} options
 * @param {string} options.title
 * @param {string} options.message
 * @param {string} [options.linkHref]
 * @param {string} [options.linkLabel]
 * @param {number} [options.status]
 * @param {{ action: string, label: string }} [options.form]
 *   When set, the page shows one POST button instead of a plain link. Mail
 *   scanners fetch links with GET, so destructive actions wait for this tap.
 */
export function webinarActionPage({
  title,
  message,
  linkHref = "/webinar/",
  linkLabel = "Back to webinars",
  status = 200,
  form = null,
}) {
  const fields = form
    ? `<form method="post" action="${escapeHtml(form.action)}" style="margin:0 0 18px;">
      <button type="submit" style="display:block;width:100%;max-width:22rem;background:#ff6600;color:#071125;border:0;border-radius:6px;padding:14px 20px;font:inherit;font-weight:700;cursor:pointer;">${escapeHtml(form.label)}</button>
    </form>`
    : "";

  return new Response(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} | OCATECH Digital Solutions</title>
<meta name="robots" content="noindex">
</head>
<body style="font-family:system-ui,sans-serif;background:#071125;color:#f4f7ff;margin:0;padding:2rem;">
  <main style="max-width:36rem;margin:0 auto;background:#0d1a35;border:1px solid #1e3358;border-radius:12px;padding:1.5rem;">
    <h1 style="font-size:1.4rem;margin-top:0;">${escapeHtml(title)}</h1>
    <p style="line-height:1.6;">${escapeHtml(message)}</p>
    ${fields}
    <p><a href="${escapeHtml(linkHref)}" style="color:#ff6600;">${escapeHtml(linkLabel)}</a></p>
  </main>
</body>
</html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action ${form ? "'self'" : "'none'"}`,
    },
  });
}
