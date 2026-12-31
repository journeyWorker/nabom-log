import { Duration } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { fromBase64Url } from "../../src/push-webpush/keys.ts";
import { TOKEN_LIFETIME, TOKEN_REUSE, vapidSigner } from "../../src/push-webpush/vapid.ts";
import { makeVapidKeys } from "./support.ts";

const NOW = Date.UTC(2026, 10, 28, 9, 0, 0) / 1000;
const SUBJECT = "mailto:push@example.com";

const parse = (authorization: string) => {
  const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(authorization);
  if (match === null) throw new Error(`not a VAPID header: ${authorization}`);
  const [, header, claims, signature, key] = match as unknown as [
    string,
    string,
    string,
    string,
    string,
  ];
  return {
    token: `${header}.${claims}.${signature}`,
    signed: `${header}.${claims}`,
    header: JSON.parse(new TextDecoder().decode(fromBase64Url(header))) as unknown,
    claims: JSON.parse(new TextDecoder().decode(fromBase64Url(claims))) as {
      aud: string;
      exp: number;
      sub: string;
    },
    signature: fromBase64Url(signature),
    key,
  };
};

describe("the VAPID token (RFC 8292)", () => {
  test("push.webpush.04: the header carries an ES256 token that the public key verifies, for the push service's origin", async () => {
    const keys = await makeVapidKeys();
    const sign = vapidSigner({ ...keys, subject: SUBJECT });
    const done = parse(await sign("https://fcm.googleapis.com", NOW));
    expect(done.header).toEqual({ typ: "JWT", alg: "ES256" });
    expect(done.claims.aud).toBe("https://fcm.googleapis.com");
    expect(done.claims.sub).toBe(SUBJECT);
    expect(done.claims.exp).toBe(NOW + Duration.toSeconds(TOKEN_LIFETIME));
    // RFC 8292: a token lives at most 24 hours
    expect(Duration.toHours(TOKEN_LIFETIME)).toBeLessThanOrEqual(12);
    expect(done.key).toBe(keys.publicKey);
    expect(done.signature.byteLength).toBe(64);
    const verifier = await crypto.subtle.importKey(
      "raw",
      fromBase64Url(keys.publicKey),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const verify = (text: string) =>
      crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        verifier,
        done.signature,
        new TextEncoder().encode(text),
      );
    expect(await verify(done.signed)).toBe(true);
    expect(await verify(`${done.signed}x`)).toBe(false);
  });

  test("push.webpush.05: a token is reused for the same origin for an hour, and a new origin or a new hour gets a new one", async () => {
    const sign = vapidSigner({ ...(await makeVapidKeys()), subject: SUBJECT });
    const first = parse(await sign("https://fcm.googleapis.com", NOW));
    const reused = NOW + Duration.toSeconds(TOKEN_REUSE);
    const again = parse(await sign("https://fcm.googleapis.com", reused - 1));
    expect(again.token).toBe(first.token);
    const other = parse(await sign("https://updates.push.services.mozilla.com", NOW));
    expect(other.token).not.toBe(first.token);
    expect(other.claims.aud).toBe("https://updates.push.services.mozilla.com");
    const later = parse(await sign("https://fcm.googleapis.com", reused));
    expect(later.token).not.toBe(first.token);
    expect(later.claims.exp).toBe(reused + Duration.toSeconds(TOKEN_LIFETIME));
  });
});
