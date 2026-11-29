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

/** The work a run asks of the app; each is a Promise of what it did. */
export interface CronWork {
  readonly sweepUploads: () => Promise<unknown>;
  readonly runDaily: () => Promise<unknown>;
  readonly resumeFeedback: () => Promise<unknown>;
  readonly refreshHolidays: () => Promise<unknown>;
  readonly refreshZones: () => Promise<unknown>;
  readonly refreshWeather: () => Promise<unknown>;
  readonly sendRainNotices: () => Promise<unknown>;
  /** The run begins and ends: the outgoing requests are counted between the two. */
  readonly begin: () => void;
  readonly end: () => void;
  /** Tells the error log (and PostHog) that a task failed. */
  readonly cronFailed: (task: string, error: unknown) => Promise<void>;
}

export interface CronLine {
  readonly message: "cron task";
  readonly cron_task: string;
  readonly ok: boolean;
  readonly scheduled_time: number;
  readonly duration_ms: number;
  readonly result?: unknown;
}

export const runCron = async (
  work: CronWork,
  scheduledTime: number,
  now: () => number,
  log: (line: CronLine) => void,
): Promise<void> => {
  const task = async (name: string, run: () => Promise<unknown>): Promise<boolean> => {
    const started = now();
    const line = (ok: boolean, result?: unknown): CronLine => ({
      message: "cron task",
      cron_task: name,
      ok,
      scheduled_time: scheduledTime,
      duration_ms: now() - started,
      ...(result === undefined ? {} : { result }),
    });
    try {
      log(line(true, await run()));
      return true;
    } catch (error) {
      log(line(false));
      // failure-policy: the other tasks of the run go on; this one is in the error log and PostHog, and the next run asks again
      await work.cronFailed(name, error).catch(() => undefined);
      return false;
    }
  };
  // the outgoing requests are counted from here: the tasks below start at once
  work.begin();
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
  const weather = task("weather", work.refreshWeather).then(() =>
    task("rain-notices", work.sendRainNotices),
  );
  try {
    await Promise.allSettled([weather, ...daily]);
  } finally {
    work.end();
  }
};
