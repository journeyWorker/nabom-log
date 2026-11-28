import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Schema } from "effect";

const ROOT = resolve(import.meta.dirname, "../..");

const Whoami = Schema.Struct({
  authenticated: Schema.Boolean,
  authSource: Schema.String,
  accounts: Schema.Array(Schema.Struct({ id: Schema.String })),
});
const Credentials = Schema.Struct({ oauth_token: Schema.String });

/**
 * The environment wrangler runs in: the account of the `personal` profile that `cf` has bound to this directory, and its
 * token. Any other profile is refused (the company account is never used from here). The token is read from the
 * profile's file and never printed.
 */
export const personalEnv = (who: string): NodeJS.ProcessEnv => {
  const whoami = spawnSync("cf", ["auth", "whoami", "--profile", "personal"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  const profile = Schema.decodeUnknownSync(Schema.fromJsonString(Whoami))(whoami.stdout);
  const source = /from (.+\.json)$/.exec(profile.authSource)?.[1];
  if (!profile.authenticated || source === undefined || !source.endsWith("/personal.json")) {
    console.error(
      `${who} refuses this profile (${profile.authSource}): it deploys with the personal one only`,
    );
    process.exit(1);
  }
  const account = profile.accounts[0];
  if (account === undefined || profile.accounts.length !== 1) {
    console.error(`${who} expects the personal profile to see exactly one account`);
    process.exit(1);
  }
  const credentials = Schema.decodeUnknownSync(Schema.fromJsonString(Credentials))(
    readFileSync(source, "utf8"),
  );
  return {
    ...process.env,
    CLOUDFLARE_API_TOKEN: credentials.oauth_token,
    CLOUDFLARE_ACCOUNT_ID: account.id,
  };
};
