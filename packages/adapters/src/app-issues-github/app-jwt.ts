import { IssueTrackerFailed } from "@nabom/application";
import { Effect } from "effect";
import * as Base64 from "effect/encoding/Base64";
import * as Base64Url from "effect/encoding/Base64Url";

const encoder = new TextEncoder();

const refused = (message: string) => new IssueTrackerFailed({ message, reason: "refused" });

/**
 * The key's bytes from its PEM. WebCrypto imports an RSA private key as PKCS#8 (`BEGIN PRIVATE KEY`) and nothing else:
 * GitHub gives PKCS#1 (`BEGIN RSA PRIVATE KEY`), which is named here and not converted (a PKCS#1 key is turned into PKCS#8 once,
 * with `openssl pkcs8 -topk8 -nocrypt`, before it is stored as the secret).
 */
export const pkcs8Of = (pem: string): Effect.Effect<Uint8Array, IssueTrackerFailed> => {
  const lines = pem
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim());
  if (lines[0] === "-----BEGIN RSA PRIVATE KEY-----")
    return Effect.fail(
      refused(
        "the GitHub App's private key is PKCS#1 (BEGIN RSA PRIVATE KEY): WebCrypto reads PKCS#8 only; convert it with `openssl pkcs8 -topk8 -nocrypt`",
      ),
    );
  if (lines[0] !== "-----BEGIN PRIVATE KEY-----" || lines.at(-1) !== "-----END PRIVATE KEY-----")
    return Effect.fail(refused("the GitHub App's private key is not a PKCS#8 PEM"));
  const decoded = Base64.decode(lines.slice(1, -1).join(""));
  return decoded._tag === "Failure"
    ? Effect.fail(refused("the GitHub App's private key does not read as base64"))
    : Effect.succeed(decoded.success);
};

/**
 * The App's JWT (RS256), which asks GitHub for an installation token. GitHub allows ten minutes at most and a clock a minute
 * off, so it starts a minute back and ends in nine.
 */
export const signAppJwt = Effect.fn("IssueTrackerGithub.signAppJwt")(function* (
  appId: string,
  privateKeyPem: string,
  nowSeconds: number,
) {
  const der = yield* pkcs8Of(privateKeyPem);
  const key = yield* Effect.tryPromise({
    try: () =>
      crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, [
        "sign",
      ]),
    catch: () => refused("the GitHub App's private key is not a key WebCrypto reads"),
  });
  const header = Base64Url.encode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = Base64Url.encode(
    JSON.stringify({ iat: nowSeconds - 60, exp: nowSeconds + 540, iss: appId }),
  );
  const signed = `${header}.${payload}`;
  const signature = yield* Effect.tryPromise({
    try: () => crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(signed)),
    catch: () => refused("sign the GitHub App's JWT"),
  });
  return `${signed}.${Base64Url.encode(new Uint8Array(signature))}`;
});
