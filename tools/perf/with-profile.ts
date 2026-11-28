/**
 * `bun tools/perf/with-profile.ts <command…>`: runs a command in the current directory with the wrangler environment of
 * the `personal` cf profile (the token is never printed). The profile is bound to the main checkout, so a worktree asks
 * the main checkout's `tools/lib/cf-profile.ts` (`NABOM_MAIN_REPO`, default `~/Workspace/nabom-log`).
 */
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

const main = process.env["NABOM_MAIN_REPO"] ?? join(homedir(), "Workspace/nabom-log");
const { personalEnv } = (await import(join(main, "tools/lib/cf-profile.ts"))) as {
  personalEnv: (who: string) => NodeJS.ProcessEnv;
};
const [command, ...args] = process.argv.slice(2);
const ran = spawnSync(command ?? "", args, { env: personalEnv("perf"), stdio: "inherit" });
process.exit(ran.status ?? 1);
