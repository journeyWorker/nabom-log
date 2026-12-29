/**
 * What a deploy makes sure of on the account: before it changes anything, which version of the Worker to go back to; before
 * it puts the new one up, that no migration is left waiting.
 */
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { Option, Schema } from "effect";
import type { PersonalCf } from "./cf-profile.ts";
import { pendingMigrationCommands, type Database } from "./d1.ts";
import { ROOT } from "./run.ts";

/** What `cf workers deployments list` prints: the first deployment is the one that takes the traffic now. */
const Deployments = Schema.fromJsonString(
  Schema.Struct({
    deployments: Schema.Array(
      Schema.Struct({
        versions: Schema.Array(
          Schema.Struct({ version_id: Schema.NonEmptyString, percentage: Schema.Finite }),
        ),
      }),
    ),
  }),
);

/**
 * The version that takes all the traffic, in what `cf workers deployments list` printed; or why there is no one version
 * to go back to.
 */
export const liveVersionIn = (
  printed: string,
): { readonly version: string } | { readonly refused: string } => {
  const listed = Schema.decodeUnknownOption(Deployments)(printed);
  if (Option.isNone(listed))
    return { refused: `the version that runs now was not read\n${printed}` };
  const serving =
    listed.value.deployments[0]?.versions.filter(({ percentage }) => percentage > 0) ?? [];
  const [live, ...others] = serving;
  if (live === undefined) return { refused: "no version takes traffic" };
  if (others.length > 0)
    return {
      refused: `the traffic is split (${serving.map((v) => `${v.version_id} ${v.percentage}%`).join(", ")}): give one version all of it first`,
    };
  return { version: live.version_id };
};

/** What `cf workers list` prints: the Workers of the account. */
const Workers = Schema.fromJsonString(Schema.Array(Schema.Struct({ name: Schema.String })));

/** The names in what `cf workers list` printed; nothing when that is not its list. */
export const workersIn = (printed: string): ReadonlyArray<string> | undefined =>
  Option.getOrUndefined(Schema.decodeUnknownOption(Workers)(printed))?.map(({ name }) => name);

/** What `cf d1 migrations list` prints: the migrations the database has not taken. */
const Waiting = Schema.fromJsonString(Schema.Array(Schema.Struct({ Name: Schema.String })));

/** The names in what `cf d1 migrations list` printed; nothing when that is not its list. */
export const waitingIn = (printed: string): ReadonlyArray<string> | undefined =>
  Option.getOrUndefined(Schema.decodeUnknownOption(Waiting)(printed))?.map(({ Name }) => Name);

const stop: (why: string) => never = (why) => {
  console.error(why);
  process.exit(1);
};

const keep = (kept: string): void => {
  appendFileSync(resolve(ROOT, ".deploy-bookmarks.log"), kept);
  console.log(`before this deploy (kept in .deploy-bookmarks.log):\n${kept}`);
};

/**
 * Reads the version of `worker` that takes all the traffic, keeps it in `.deploy-bookmarks.log` (with the D1 `bookmark`,
 * where the deploy takes one) next to the command that gives it all the traffic again, and prints the same. A deploy that
 * cannot name that version does not start: it was not read, there is none, or the traffic is split between several.
 */
export const keepWayBack = (
  cf: PersonalCf,
  who: string,
  worker: string,
  bookmark?: string,
): void => {
  const live = liveVersionIn(cf.read(["workers", "deployments", "list", "--worker", worker]));
  if ("refused" in live)
    stop(`${who} stops before it changes anything: ${worker}: ${live.refused}`);

  const versions = JSON.stringify([{ version_id: live.version, percentage: 100 }]);
  keep(`${new Date().toISOString()} ${worker} version ${live.version}${bookmark === undefined ? "" : ` ${bookmark}`}
  back: node_modules/.bin/cf workers deployments create --worker ${worker} --strategy percentage --versions '${versions}' --profile personal
`);
};

/**
 * The same for a Worker the product does without (`nabom-files`): when the account does not have it, the way back is to
 * delete the one this deploy makes.
 */
export const keepWayBackOrNone = (cf: PersonalCf, who: string, worker: string): void => {
  const printed = cf.read(["workers", "list", "--per-page", "100"]);
  const there = workersIn(printed);
  if (there === undefined)
    stop(`${who} stops before it changes anything: the Workers were not read\n${printed}`);
  if (there.includes(worker)) keepWayBack(cf, who, worker);
  else
    keep(`${new Date().toISOString()} ${worker} is not there
  back: node_modules/.bin/cf workers delete ${worker} --profile personal
`);
};

/** `cf d1 migrations apply` ends with 0 also when its question is answered no: nothing is deployed while a migration waits. */
export const refuseWaitingMigrations = (cf: PersonalCf, who: string, database: Database): void => {
  for (const command of pendingMigrationCommands(database)) {
    const printed = cf.read(command);
    const waiting = waitingIn(printed);
    if (waiting === undefined)
      stop(
        `${who} does not deploy: the waiting migrations of ${database.name} were not read\n${printed}`,
      );
    if (waiting.length > 0)
      stop(`${who} does not deploy: ${database.name} has not taken ${waiting.join(", ")}`);
  }
};
