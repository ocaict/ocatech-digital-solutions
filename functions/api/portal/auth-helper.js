// Compatibility shim.
// The auth module moved to functions/lib/auth.js. Existing imports keep working;
// delete this file once every caller imports from ../../lib/auth.js directly.
export * from "../../lib/auth.js";
