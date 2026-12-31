/**
 * What one Cron Trigger run does, with each piece apart: a piece that fails is logged (and told to PostHog as an
 * exception) and the others go on, so a failure of the holiday calendar does not stop the weather, nor the weather the
 * rain notices of the forecasts already kept, nor the sweep of uploads. Each piece ends with one line: which task, whether
 * it went, when the run was due, how long it took and what it answered. A line a person can search for the task that has
 * not gone for days (`cron_task`, `ok`).
 *
 * This module imports nothing of the Workers runtime so a test can run it.
 */
import { isDailyRun } from "@nabom/domain";
import type { OperationFailure } from "@nabom/kernel";
import { Cause, Effect } from "effect";

/** One piece of a run: it answers what it did. */
type CronTask<R> = Effect.Effect<unknown, OperationFailure, R>;

/** The work a run asks of the app. */
export interface CronWork<R = never> {
  readonly sweepUploads: CronTask<R>;
  readonly runDaily: CronTask<R>;
  readonly resumeFeedback: CronTask<R>;
  readonly refreshHolidays: CronTask<R>;
  readonly refreshZones: CronTask<R>;
  readonly refreshWeather: CronTask<R>;
  readonly sendRainNotices: CronTask<R>;
  /** The run begins and ends: the outgoing requests are counted between the two. */
  readonly begin: () => void;
  readonly end: () => void;
}

export interface CronLine {
  readonly message: "cron task";
  readonly cron_task: string;
  readonly ok: boolean;
  readonly scheduled_time: number;
  readonly duration_ms: number;
  readonly result?: unknown;
}

export const runCron = <R>(
  work: CronWork<R>,
  scheduledTime: number,
  now: () => number,
  log: (line: CronLine) => Effect.Effect<void>,
): Effect.Effect<void, never, R> => {
  const task = (name: string, run: CronTask<R>) =>
    Effect.suspend(() => {
      const started = now();
      const line = (ok: boolean, result?: unknown): CronLine => ({
        message: "cron task",
        cron_task: name,
        ok,
        scheduled_time: scheduledTime,
        duration_ms: now() - started,
        ...(result === undefined ? {} : { result }),
      });
      return run.pipe(
        Effect.flatMap((result) => log(line(true, result))),
        // failure-policy: the other tasks of the run go on; this one is in the error log and PostHog, and the next run asks again
        Effect.catchCause((cause) =>
          log(line(false)).pipe(
            Effect.andThen(
              Effect.logError("a cron task failed", Cause.die(Cause.squash(cause))).pipe(
                Effect.annotateLogs({ cron_task: name }),
              ),
            ),
          ),
        ),
      );
    });
  const daily = isDailyRun(scheduledTime)
    ? [
        task("sweep-uploads", work.sweepUploads),
        task("daily", work.runDaily),
        task("resume-feedback", work.resumeFeedback),
        task("holidays", work.refreshHolidays),
        task("zones", work.refreshZones),
      ]
    : [];
  // the notices are sent from the forecasts that are kept: a run that could not take new ones still tells of the rain the old ones say
  const weather = task("weather", work.refreshWeather).pipe(
    Effect.andThen(task("rain-notices", work.sendRainNotices)),
  );
  // the outgoing requests are counted from here: the tasks start at once
  return Effect.sync(work.begin).pipe(
    Effect.andThen(Effect.all([...daily, weather], { concurrency: "unbounded", discard: true })),
    Effect.ensuring(Effect.sync(work.end)),
  );
};
