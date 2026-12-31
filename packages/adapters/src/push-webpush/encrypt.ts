import { fromBase64Url, importPrivateKey } from "./keys.ts";

/** The push service takes at least 4096 bytes of body (RFC 8030 §7.2): 86 of header, 1 of padding delimiter, 16 of tag. */
export const RECORD_SIZE = 4096;
export const MAX_PLAINTEXT_BYTES = RECORD_SIZE - 86 - 1 - 16;

/** The sender's one-time key pair and salt. A test passes the RFC's; a real send leaves it out and gets fresh ones. */
export interface EphemeralKey {
  /** The uncompressed P-256 point, base64url. */
  readonly publicKey: string;
  /** The raw 32-byte `d`, base64url. */
  readonly privateKey: string;
  readonly salt: Uint8Array;
}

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
): Promise<Uint8Array<ArrayBuffer>> => {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bits),
  );
};

/**
 * The whole body of a push request (RFC 8291 with the `aes128gcm` coding of RFC 8188): the 86-byte header
 * `salt || record size || key id length || sender public key`, then the single encrypted record.
 * `p256dh` and `auth` are the device's keys (base64url).
 */
export const encryptPush = async (
  plaintext: Uint8Array,
  target: { readonly p256dh: string; readonly auth: string },
  ephemeral?: EphemeralKey,
): Promise<Uint8Array<ArrayBuffer>> => {
  if (plaintext.byteLength > MAX_PLAINTEXT_BYTES) {
    throw new RangeError(`a push message is at most ${MAX_PLAINTEXT_BYTES} bytes`);
  }
  const uaPublic = fromBase64Url(target.p256dh);
  const authSecret = fromBase64Url(target.auth);

  let asPublic: Uint8Array<ArrayBuffer>;
  let asPrivate: CryptoKey;
  let salt: Uint8Array<ArrayBuffer>;
  if (ephemeral === undefined) {
    const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
      "deriveBits",
    ]);
    if (!("publicKey" in pair)) throw new RangeError("an ECDH key is a pair");
    const raw = await crypto.subtle.exportKey("raw", pair.publicKey);
    if (!(raw instanceof ArrayBuffer)) throw new RangeError("a raw key is bytes");
    asPublic = new Uint8Array(raw);
    asPrivate = pair.privateKey;
    salt = crypto.getRandomValues(new Uint8Array(16));
  } else {
    asPublic = fromBase64Url(ephemeral.publicKey);
    asPrivate = await importPrivateKey(
      "ECDH",
      ephemeral.publicKey,
      ephemeral.privateKey,
      "deriveBits",
    );
    salt = new Uint8Array(ephemeral.salt);
  }

  const uaKey = await crypto.subtle.importKey(
    "raw",
    uaPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  // the Workers typings spell the spec's `public` member `$public`; the runtime reads `public`
  const agreement = { name: "ECDH", public: uaKey, $public: uaKey };
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(agreement, asPrivate, 256));

  const keyInfo = concat(encoder.encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 256);
  const cek = await hkdf(salt, ikm, concat(encoder.encode("Content-Encoding: aes128gcm\0")), 128);
  const nonce = await hkdf(salt, ikm, concat(encoder.encode("Content-Encoding: nonce\0")), 96);

  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const record = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      aesKey,
      concat(plaintext, new Uint8Array([2])),
    ),
  );

  const header = new Uint8Array(21 + asPublic.byteLength);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = asPublic.byteLength;
  header.set(asPublic, 21);
  return concat(header, record);
};
