import { Duration } from "effect";
import { importPrivateKey, toBase64Url } from "./keys.ts";

export interface VapidKeys {
  /** The uncompressed P-256 point, base64url. */
  readonly publicKey: string;
  /** The raw 32-byte `d`, base64url. */
  readonly privateKey: string;
  /** A `mailto:` or https URL the push service can reach the sender at. */
  readonly subject: string;
}

/** A token is reused for an hour per push service, and is good for two: the service never gets one about to end. */
export const TOKEN_REUSE = Duration.hours(1);
export const TOKEN_LIFETIME = Duration.hours(2);

const encoder = new TextEncoder();
const header = toBase64Url(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));

interface Signed {
  readonly token: string;
  readonly reuseUntil: number;
}

/**
 * Makes the `Authorization` value of RFC 8292 (`vapid t=<jwt>, k=<public key>`): an ES256 JWT whose `aud` is the
 * push service's origin. Tokens are kept in memory per origin; `nowSeconds` comes from the Effect Clock of the caller.
 */
export const vapidSigner = (keys: VapidKeys) => {
  const key = importPrivateKey("ECDSA", keys.publicKey, keys.privateKey, "sign");
  const tokens = new Map<string, Signed>();
  return async (audience: string, nowSeconds: number): Promise<string> => {
    let signed = tokens.get(audience);
    if (signed === undefined || nowSeconds >= signed.reuseUntil) {
      const claims = toBase64Url(
        encoder.encode(
          JSON.stringify({
            aud: audience,
            exp: nowSeconds + Duration.toSeconds(TOKEN_LIFETIME),
            sub: keys.subject,
          }),
        ),
      );
      const input = `${header}.${claims}`;
      // Web Crypto's ECDSA answers `r || s`, the form a JWS wants
      const signature = new Uint8Array(
        await crypto.subtle.sign(
          { name: "ECDSA", hash: "SHA-256" },
          await key,
          encoder.encode(input),
        ),
      );
      signed = {
        token: `${input}.${toBase64Url(signature)}`,
        reuseUntil: nowSeconds + Duration.toSeconds(TOKEN_REUSE),
      };
      tokens.set(audience, signed);
    }
    return `vapid t=${signed.token}, k=${keys.publicKey}`;
  };
};
