/** base64url without padding (RFC 4648 §5): how every Web Push key, salt and token part is written. */
export const toBase64Url = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};

export const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
};

/**
 * A P-256 private key from the two pieces the config and the RFC examples carry: the uncompressed public point
 * (65 bytes, base64url) and the raw 32-byte `d` (base64url). Web Crypto only imports a private key as a JWK.
 */
export const importPrivateKey = (
  algorithm: "ECDSA" | "ECDH",
  publicKey: string,
  privateKey: string,
  usage: "sign" | "deriveBits",
): Promise<CryptoKey> => {
  const point = fromBase64Url(publicKey);
  return crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: toBase64Url(point.subarray(1, 33)),
      y: toBase64Url(point.subarray(33, 65)),
      d: privateKey,
    },
    { name: algorithm, namedCurve: "P-256" },
    false,
    [usage],
  );
};
