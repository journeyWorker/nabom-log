/**
 * `bun tools/perf/local-session.ts <name> <out>`: a signed-in person on the LOCAL Worker (its local D1 and the secret of
 * `apps/api/.dev.vars`), for profiling. The cookie goes to `<out>` (mode 600) and is never printed.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { DATABASES } from "../lib/d1.ts";
import { bin, ROOT } from "../lib/run.ts";

const [name, out] = process.argv.slice(2);
if (name === undefined || out === undefined) {
  console.error("usage: bun tools/perf/local-session.ts <name> <out>");
  process.exit(2);
}
const API = resolve(ROOT, "apps/api");
const secret =
  /^BETTER_AUTH_SECRET=(.+)$/m.exec(readFileSync(resolve(API, ".dev.vars"), "utf8"))?.[1] ?? "";
const id = `usr_${name}`;
const email = `${name}@example.test`;
const now = Date.now();
const token = `tok_${id}_${now}`;
// the shape of the id the sign-in library makes, letters and digits: the contract's list of logins refuses another
const session = crypto.randomUUID().replaceAll("-", "");
const sql = [
  `INSERT OR IGNORE INTO invites (id, email, invited_by, created_at) VALUES ('inv_${name}', '${email}', 'local', ${now});`,
  `INSERT OR IGNORE INTO auth_user (id, name, email, email_verified, created_at, updated_at) VALUES ('${id}', '${id}', '${email}', 1, ${now}, ${now});`,
  `INSERT INTO auth_session (id, expires_at, token, created_at, updated_at, user_id) VALUES ('${session}', ${now + 86_400_000}, '${token}', ${now}, ${now}, '${id}');`,
].join(" ");
// in apps/api: the local D1 is the one beside its cloudflare.config.ts, which the local Worker reads too
const ran = spawnSync(bin("cf"), ["d1", "raw", DATABASES.dev.id, "--local", "--sql", sql], {
  cwd: API,
  stdio: ["ignore", "ignore", "inherit"],
});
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
writeFileSync(out, `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`);
chmodSync(out, 0o600);
