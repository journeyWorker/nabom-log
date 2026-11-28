import { previousDay, todayIn, weekdayOf } from "@nabom/domain";
import { Clock, Effect } from "effect";
import { Blobs } from "../ports/blobs.ts";
import { DataStore, type JobRow } from "../ports/data-store.ts";
import { JobStarter } from "../ports/job-starter.ts";
import { advanceBuild, newBuild } from "./build.ts";
import { advanceImport } from "./imports.ts";
import { DAILY_LIMITS, type DailyLimits, prefixOf } from "./jobs.ts";

/**
 * Does one step of a job and says whether more remain. This is what a Workflow step calls, and what the Cron and a
 * test call to take a job on: the state of a job is in its row, so a step that stops is taken up where it stopped and a
 * step that runs twice does what the first did. A job that is not running (done, failed, closed) has nothing more.
 */
export const advanceJob = Effect.fn("Data.advanceJob")(function* (owner: string, id: string) {
  const store = yield* DataStore;
  const job = yield* store.getJob(owner, id);
  if (job === undefined) return false;
  const run = <R>(step: (row: JobRow) => Effect.Effect<boolean, unknown, R>) =>
    step(job).pipe(
      // failure-policy: a step that fails ends its job as `failed` with the reason, for the person to ask again; the runner goes on
      Effect.catchCause((cause) =>
        store
          .saveJob({ ...job, state: "failed", reason: String(cause).slice(0, 300) })
          .pipe(Effect.as(false)),
      ),
    );
  if ((job.kind === "export" || job.kind === "backup") && job.state === "pending")
    return yield* run(advanceBuild);
  if (job.kind === "import" && job.state === "applying") return yield* run(advanceImport);
  return false;
});

/** Runs every unfinished job to its end, one step after another. For a test, and for a Cron that finds work a run left. */
export const advanceAll = Effect.fn("Data.advanceAll")(function* () {
  const store = yield* DataStore;
  let steps = 0;
  for (;;) {
    const open = yield* store.openJobs(["pending", "applying"], 50);
    if (open.length === 0) return steps;
    for (const job of open) {
      let more = true;
      while (more) {
        more = yield* advanceJob(job.owner, job.id);
        steps += 1;
      }
    }
  }
});

/** The Sunday a day's week began on: the week of a copy is named by it. */
const sundayOf = (day: string): string => {
  let sunday = day;
  for (let back = weekdayOf(day); back > 0; back -= 1) sunday = previousDay(sunday);
  return sunday;
};

/**
 * What the Cron does each day (ADR 0014): deletes what is past its seven days (bundles, previews) or its eight weeks
 * (the weekly copy), hands the jobs that were left unfinished to the runner again, and starts the weekly copy of the
 * people who have none yet. The week's copies begin on Sunday and are named by that Sunday (`bkp_<Sunday>`); a run
 * starts at most `limits.backups` of them and the following days' runs take up the people left, so no run goes past what
 * a Worker may do. A week that was not begun on its Sunday is not begun on another day. A person's copy is a job of its
 * own, so one that fails leaves the others, and it is not asked again.
 */
export const runDaily = Effect.fn("Data.runDaily")(function* (limits: DailyLimits = {}) {
  const { expired: expiredLimit, resumed, backups: backupLimit } = { ...DAILY_LIMITS, ...limits };
  const store = yield* DataStore;
  const blobs = yield* Blobs;
  const starter = yield* JobStarter;
  const now = yield* Clock.currentTimeMillis;
  let expired = 0;
  for (const job of yield* store.expiredJobs(now, expiredLimit)) {
    for (const key of yield* blobs.list(prefixOf(job.kind, job.owner, job.id)))
      yield* blobs.delete(key);
    yield* store.deleteJob(job.owner, job.id);
    expired += 1;
  }
  const open = yield* store.openJobs(["pending", "applying"], resumed);
  for (const job of open) yield* starter.start({ owner: job.owner, id: job.id, kind: job.kind });
  let backups = 0;
  const today = todayIn("UTC", now);
  const id = `bkp_${sundayOf(today)}`;
  if (weekdayOf(today) === 0 || (yield* store.jobNamed(id))) {
    for (const owner of yield* store.ownersWithoutJob(id, backupLimit)) {
      const job = yield* newBuild("backup", owner, id);
      if (job.state === "pending") {
        yield* starter.start({ owner, id, kind: "backup" });
        backups += 1;
      }
    }
  }
  return { expired, resumed: open.length, backups };
});
