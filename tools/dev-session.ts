/**
 * `bun tools/dev-session.ts --out <file> [--email <email>] [--id <usr_…>]`: a person with a live session on the DEV Worker,
 * for checking the deployed Worker without Google. It adds an invite, a user and a session to the dev D1 and writes the
 * cookie better-auth would have set (the session token signed with the dev secret) to `--out` (mode 600); the cookie is
 * never printed.
 *
 * Dev only: the database is `nabom-log-dev` and nothing else, and the secret is the dev Worker's, read from the file named
 * by `NABOM_DEV_SECRET_FILE`. It has no production mode and there is no flag to give it one.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { personalEnv } from "./lib/cf-profile.ts";

const API = resolve(import.meta.dirname, "../apps/api");
const DEV_DATABASE = "nabom-log-dev";

const option = (name: string, fallback?: string): string => {
  const at = process.argv.indexOf(`--${name}`);
  const value = at === -1 ? fallback : process.argv[at + 1];
  if (value === undefined) {
    console.error(`dev-session needs --${name}`);
    process.exit(2);
  }
  return value;
};

const uuid7 = (): string => {
  const time = Date.now().toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};

const secretFile = process.env["NABOM_DEV_SECRET_FILE"];
if (secretFile === undefined) {
  console.error("dev-session reads the dev Worker's secret from the file NABOM_DEV_SECRET_FILE");
  process.exit(2);
}
const secret = readFileSync(secretFile, "utf8").trim();
const email = option("email", "dev-verify@example.test");
const id = option("id", "usr_devverify");
const out = option("out");
const now = Date.now();
const token = `tok_${id}_${now}`;

const sql = [
  `INSERT OR IGNORE INTO invites (id, email, invited_by, created_at) VALUES ('inv_${uuid7()}', '${email}', 'dev-session', ${now});`,
  `INSERT OR IGNORE INTO auth_user (id, name, email, email_verified, created_at, updated_at) VALUES ('${id}', '${id}', '${email}', 1, ${now}, ${now});`,
  `INSERT INTO auth_session (id, expires_at, token, created_at, updated_at, user_id) VALUES ('ses_${token}', ${now + 86_400_000}, '${token}', ${now}, ${now}, '${id}');`,
].join(" ");

const env =
  process.env["CLOUDFLARE_API_TOKEN"] === undefined ? personalEnv("dev-session") : process.env;
const ran = spawnSync(
  resolve(API, "../../node_modules/.bin/wrangler"),
  ["d1", "execute", DEV_DATABASE, "--remote", "--command", sql],
  { cwd: API, env, stdio: ["ignore", "ignore", "inherit"] },
);
if (ran.status !== 0) process.exit(ran.status ?? 1);

const key = await crypto.subtle.importKey(
  "raw",
  new TextEncoder().encode(secret),
  { name: "HMAC", hash: "SHA-256" },
  false,
  ["sign"],
);
const signature = Buffer.from(
  await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(token)),
).toString("base64");
// the dev Worker is https, so better-auth names its cookie with the secure prefix
writeFileSync(
  out,
  `__Secure-better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`,
);
chmodSync(out, 0o600);
console.log(`a session of ${id} is in ${out}`);
