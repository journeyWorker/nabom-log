// Makes a new VAPID key pair (RFC 8292) and prints it. It writes no file: put the two lines in the secret store.
// Usage: bun tools/vapid-keys.ts

const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
  "sign",
  "verify",
])) as CryptoKeyPair;
const publicKey = new Uint8Array(
  (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer,
);
const jwk = (await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey;

const base64Url = btoa(String.fromCharCode(...publicKey))
  .replaceAll("+", "-")
  .replaceAll("/", "_")
  .replace(/=+$/, "");
console.log(`VAPID_PUBLIC_KEY=${base64Url}`);
console.log(`VAPID_PRIVATE_KEY=${jwk.d}`);

export {};
