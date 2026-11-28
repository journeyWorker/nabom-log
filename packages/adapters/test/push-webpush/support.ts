import { fromBase64Url, importPrivateKey, toBase64Url } from "../../src/push-webpush/keys.ts";

const encoder = new TextEncoder();

const concat = (...parts: ReadonlyArray<Uint8Array>): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
};

const hkdf = async (
  salt: Uint8Array<ArrayBuffer>,
  secret: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  bits: number,
) =>
  new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]),
      bits,
    ),
  );

/** What a device does with a push body (RFC 8291 §3.4): reads the header, derives the keys, opens the one record. */
export const decryptPush = async (
  body: Uint8Array<ArrayBuffer>,
  device: { readonly publicKey: string; readonly privateKey: string; readonly auth: string },
): Promise<string> => {
  const salt = body.slice(0, 16);
  const recordSize = new DataView(body.buffer, body.byteOffset).getUint32(16);
  const keyLength = body[20] ?? 0;
  const senderPublic = body.slice(21, 21 + keyLength);
  const record = body.slice(21 + keyLength);
  if (recordSize !== 4096) throw new Error(`record size ${recordSize}`);

  const devicePublic = fromBase64Url(device.publicKey);
  const privateKey = await importPrivateKey(
    "ECDH",
    device.publicKey,
    device.privateKey,
    "deriveBits",
  );
  const senderKey = await crypto.subtle.importKey(
    "raw",
    senderPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  // the runtime reads `public`; the Workers typings spell it `$public`, so the parameters are made apart from their type
  const params = { name: "ECDH", public: senderKey };
  const agreement: SubtleCryptoDeriveKeyAlgorithm = { ...params };
  const secret = new Uint8Array(await crypto.subtle.deriveBits(agreement, privateKey, 256));
  const ikm = await hkdf(
    fromBase64Url(device.auth),
    secret,
    concat(encoder.encode("WebPush: info\0"), devicePublic, senderPublic),
    256,
  );
  const cek = await hkdf(salt, ikm, concat(encoder.encode("Content-Encoding: aes128gcm\0")), 128);
  const nonce = await hkdf(salt, ikm, concat(encoder.encode("Content-Encoding: nonce\0")), 96);
  const padded = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: nonce },
      await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]),
      record,
    ),
  );
  if (padded.at(-1) !== 2) throw new Error("the padding delimiter is not 0x02");
  return new TextDecoder().decode(padded.slice(0, -1));
};

/** A device's keys as a browser makes them: a P-256 pair (`p256dh` is the public point) and 16 random bytes. */
export const makeDevice = async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey;
  return {
    publicKey: toBase64Url(
      new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer),
    ),
    privateKey: jwk.d ?? "",
    auth: toBase64Url(crypto.getRandomValues(new Uint8Array(16))),
  };
};

/** A VAPID pair as `tools/vapid-keys.ts` makes it. */
export const makeVapidKeys = async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey;
  return {
    publicKey: toBase64Url(
      new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer),
    ),
    privateKey: jwk.d ?? "",
  };
};
