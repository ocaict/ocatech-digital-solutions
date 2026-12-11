// Low-level JAAS (8x8 Jitsi as a Service) JWT signing.
//
// 8x8 rejects tokens whose header has no `kid` ("Authentication failed …
// Missing Key ID (kid)"), so every token must name the API key that signed it.
// The matching Key ID comes from the JaaS console and arrives as JAAS_KEY_ID.

const ALGORITHM = "RSASSA-PKCS1-v1_5";
const HASH = "SHA-256";

export function base64UrlEncode(bytes) {
  const binary = String.fromCodePoint(...bytes);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function pemToArrayBuffer(pem) {
  const header = "-----BEGIN PRIVATE KEY-----";
  const footer = "-----END PRIVATE KEY-----";
  const start = pem.indexOf(header);
  const end = pem.indexOf(footer, start + header.length);
  if (start < 0 || end < 0) throw new Error("Invalid PEM private key");
  const b64 = pem.slice(start + header.length, end).replace(/\s/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function importPrivateKey(pem) {
  const keyData = pemToArrayBuffer(pem);
  return crypto.subtle.importKey(
    "pkcs8",
    keyData,
    { name: ALGORITHM, hash: { name: HASH } },
    false,
    ["sign"],
  );
}

export async function signRs256Jwt(headerObj, payloadObj, privateKey) {
  const signingInput = `${base64UrlEncode(new TextEncoder().encode(JSON.stringify(headerObj)))}.${base64UrlEncode(new TextEncoder().encode(JSON.stringify(payloadObj)))}`;
  const signature = await crypto.subtle.sign(ALGORITHM, privateKey, new TextEncoder().encode(signingInput));
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}
