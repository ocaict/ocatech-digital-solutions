// Serves files stored in Cloudflare R2 bucket with streaming and caching

export async function onRequestGet(context) {
  const { request, env } = context;

  if (!env.BUCKET) {
    return new Response("Storage bucket unavailable.", { status: 503 });
  }

  const url = new URL(request.url);
  const rawKey = url.pathname.replace(/^\/api\/portal\/files\//, "");
  const key = decodeURIComponent(rawKey);

  if (!key) {
    return new Response("Missing file path.", { status: 400 });
  }

  try {
    const object = await env.BUCKET.get(key);
    if (!object) {
      return new Response("File not found in storage.", { status: 404 });
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("Cache-Control", "public, max-age=31536000, immutable");

    const contentType = headers.get("content-type") || "application/octet-stream";
    const filename = key.split("/").pop() || "download";
    const isInline = contentType.includes("pdf") || contentType.includes("image");
    headers.set("Content-Disposition", `${isInline ? "inline" : "attachment"}; filename="${filename}"`);

    return new Response(object.body, { headers });
  } catch (err) {
    console.error("R2 file retrieval error:", err);
    return new Response("Error retrieving file from storage.", { status: 500 });
  }
}
