import { writeFileSync } from "node:fs";

const base = "https://ict.ocatech.workers.dev";
const routes = [
  "/", "/courses/", "/paths/", "/tutorials/", "/services/",
  "/corporate-training/", "/webinar/", "/about/", "/contact/",
  "/apply/", "/quote/", "/fees/", "/prospectus/",
  "/computer-skills-check/", "/verify/", "/portal/", "/portal/login/",
  "/privacy/", "/refund-policy/", "/terms/",
  // Sample 3 courses & 2 tutorials to audit depth/templates:
  "/courses/certificate-in-computer-application/",
  "/courses/full-stack-web-development/",
  "/courses/data-analysis/",
  "/tutorials/excel-cells-explained-for-beginners/",
  "/tutorials/build-web-apps-with-ai-without-coding/"
];

const stripTags = (s) => s.replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const results = [];
for (const r of routes) {
  const res = await fetch(base + r, { redirect: "manual" });
  const html = await res.text();
  const title = (html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "";
  const desc = (html.match(/<meta name="description" content="([^"]*)"/i) || [])[1] || "";
  const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => stripTags(m[1]));
  const h2s = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map(m => stripTags(m[1]));
  const forms = [...html.matchAll(/<form[\s\S]*?<\/form>/gi)].map(m => m[0]);
  const imgs = [...html.matchAll(/<img[^>]*>/gi)].map(m => m[0]);
  const scripts = [...html.matchAll(/<script[^>]*src="([^"]+)"/gi)].map(m => m[1]);
  const mainMatch = html.match(/<main[\s\S]*?<\/main>/i);
  const footerMatch = html.match(/<footer[\s\S]*?<\/footer>/i);

  results.push({
    requested: r,
    finalUrl: res.url,
    status: res.status,
    csp: res.headers.get("content-security-policy"),
    title,
    description: desc,
    h1s,
    h2s,
    scripts,
    imagesCount: imgs.length,
    imgsMissingAlt: imgs.filter(i => !/alt="[^"]+"/i.test(i) && !/alt='[^']+'/i.test(i)),
    forms,
    mainText: mainMatch ? stripTags(mainMatch[0]).slice(0, 15000) : stripTags(html).slice(0, 15000),
    footerText: footerMatch ? stripTags(footerMatch[0]) : ""
  });
}

// Also grab interactive JSON/JS data if accessible
for (const asset of ["/assets/js/picker-data.json"]) {
  const res = await fetch(base + asset, { redirect: "manual" });
  results.push({ asset, status: res.status, preview: (await res.text()).slice(0, 15000) });
}

// Also grab the chat script if it exists
try {
  const res = await fetch(base + "/assets/js/chat.f8657d836c1a.js", { redirect: "manual" });
  results.push({ asset: "/assets/js/chat.f8657d836c1a.js", status: res.status, preview: (await res.text()).slice(0, 15000) });
} catch(e) {
  results.push({ asset: "/assets/js/chat.f8657d836c1a.js", status: "error", preview: e.message });
}

writeFileSync("audit-full.json", JSON.stringify(results, null, 2));
console.log("Saved audit-full.json (" + results.length + " entries)"); 
