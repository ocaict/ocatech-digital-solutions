import { pbkdf2Sync } from "crypto";

const storedHash = "pbkdf2-sha256$10000$CedqvgjRZ48px7zYk2rimA==$YGDrRC4z64ty9iqfMxgvnVZXwGi7lOwjHhr6kc5EHng=";

const [scheme, iterations, saltB64, hashB64] = storedHash.split("$");
console.log("Scheme:", scheme);
console.log("Iterations:", iterations);
console.log("Salt (b64):", saltB64);
console.log("Stored hash (b64):", hashB64);

const password = "Mafeng4455@#";
const salt = Buffer.from(saltB64, "base64");
const key = pbkdf2Sync(password, salt, 10000, 32, "sha256");
const computedHashB64 = Buffer.from(key).toString("base64");

console.log("Computed hash (b64):", computedHashB64);
console.log("Match:", computedHashB64 === hashB64);