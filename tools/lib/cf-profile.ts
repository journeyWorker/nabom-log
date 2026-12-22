import { spawnSync } from "node:child_process";
import { Schema } from "effect";
import { bin, ROOT, run, type RunOptions } from "./run.ts";

const PROFILE = "personal";

const Whoami = Schema.Struct({
  authenticated: Schema.Boolean,
  // `overridden`: an API token of the environment is used in place of the profile, whatever `--profile` says
  profile: Schema.Struct({ name: Schema.String, overridden: Schema.Boolean }),
  accounts: Schema.optionalKey(Schema.Array(Schema.Struct({ id: Schema.String }))),
});

export interface PersonalCf {
  /** Runs `cf <args>` with its output on this terminal; a failure ends the script. */
  readonly run: (args: ReadonlyArray<string>, options?: Pick<RunOptions, "cwd">) => void;
  /** Runs `cf <args>` and gives what it printed; a failure ends the script. The arguments and the output are not shown. */
  readonly read: (args: ReadonlyArray<string>) => string;
}

/**
 * The repo's own `cf` on the account of the `personal` profile. Anything else is refused before a command runs (the
 * company account is never used from here): another profile, an API token in the environment, which `cf` puts before every
 * profile, or a profile that sees more than one account. The account is then given to every command by its id, so a
 * credential `cf` finds later on its own (a `.env` in the folder it runs in) cannot act on another account.
 */
export const personalCf = (who: string): PersonalCf => {
  const asked = spawnSync(bin("cf"), ["auth", "whoami", "--json", "--profile", PROFILE], {
    cwd: ROOT,
    encoding: "utf8",
  });
  if (asked.status !== 0) {
    console.error(`${who} could not ask cf who is signed in (exit ${String(asked.status)})`);
    console.error(asked.stderr);
    process.exit(1);
  }
  const whoami = Schema.decodeUnknownSync(Schema.fromJsonString(Whoami))(asked.stdout);
  if (!whoami.authenticated || whoami.profile.overridden || whoami.profile.name !== PROFILE) {
    console.error(
      `${who} runs with the ${PROFILE} profile only: sign in with \`cf auth create ${PROFILE}\`, and unset CLOUDFLARE_API_TOKEN if it is set`,
    );
    process.exit(1);
  }
  const [account, ...others] = whoami.accounts ?? [];
  if (account === undefined || others.length > 0) {
    console.error(`${who} expects the ${PROFILE} profile to see exactly one account`);
    process.exit(1);
  }
  const env = { ...process.env, CLOUDFLARE_ACCOUNT_ID: account.id };
  const onProfile = (args: ReadonlyArray<string>) => [...args, "--profile", PROFILE];
  return {
    run: (args, options) => run(bin("cf"), onProfile(args), { ...options, env }),
    read: (args) => {
      const ran = spawnSync(bin("cf"), onProfile(args), { cwd: ROOT, env, encoding: "utf8" });
      if (ran.status !== 0) {
        // the options are left out: they carry SQL with a session's token, or a header with a key
        const options = args.findIndex((arg) => arg.startsWith("--"));
        const command = options === -1 ? args : args.slice(0, options);
        console.error(`cf ${command.join(" ")} failed (exit ${String(ran.status)})`);
        console.error(ran.stderr);
        process.exit(ran.status ?? 1);
      }
      return ran.stdout;
    },
  };
};
