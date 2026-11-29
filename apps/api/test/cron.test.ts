import { describe, expect, test } from "vite-plus/test";
import { type CronLine, type CronWork, runCron } from "../src/cron.ts";

/** The 02:10 UTC run does the daily work too; the others only the weather. */
const DAILY = Date.UTC(2026, 10, 25, 2, 10);
const EVERY_TEN = Date.UTC(2026, 10, 25, 2, 20);

const workOf = (failing: ReadonlyArray<string> = []) => {
  const ran: Array<string> = [];
  const failed: Array<string> = [];
  const task = (name: string, answer?: unknown) => () => {
    ran.push(name);
    return failing.includes(name)
      ? Promise.reject(new Error(`${name} broke`))
      : Promise.resolve(answer);
  };
  const work: CronWork = {
    sweepUploads: task("sweepUploads", 2),
    runDaily: task("runDaily", { backups: 1 }),
    resumeFeedback: task("resumeFeedback"),
    refreshHolidays: task("refreshHolidays"),
    refreshZones: task("refreshZones"),
    refreshWeather: task("refreshWeather"),
    sendRainNotices: task("sendRainNotices", 3),
    begin: () => void ran.push("begin"),
    end: () => void ran.push("end"),
    cronFailed: (name) => {
      failed.push(name);
      return Promise.resolve();
    },
  };
  return { work, ran, failed };
};

const runWith = async (work: CronWork, at: number) => {
  const lines: CronLine[] = [];
  let tick = 0;
  await runCron(
    work,
    at,
    () => (tick += 5),
    (line) => lines.push(line),
  );
  return lines;
};

describe("one run of the Cron", () => {
  test("cron.run.01: a task that fails is told and the others go on: the rain notices are still sent when the forecasts could not be taken, and every other daily task is run", async () => {
    const { work, ran, failed } = workOf(["refreshWeather", "runDaily"]);
    const lines = await runWith(work, DAILY);
    expect(ran.at(0)).toBe("begin");
    expect(ran.at(-1)).toBe("end");
    expect(ran.filter((name) => name !== "begin" && name !== "end").toSorted()).toEqual(
      [
        "refreshHolidays",
        "refreshWeather",
        "refreshZones",
        "resumeFeedback",
        "runDaily",
        "sendRainNotices",
        "sweepUploads",
      ].toSorted(),
    );
    expect(failed.toSorted()).toEqual(["daily", "weather"]);
    const by = Object.fromEntries(lines.map((line) => [line.cron_task, line]));
    expect(by["weather"]).toMatchObject({ ok: false, scheduled_time: DAILY });
    expect(by["daily"]).toMatchObject({ ok: false });
    expect(by["rain-notices"]).toMatchObject({ ok: true, result: 3 });
    expect(by["sweep-uploads"]).toMatchObject({ ok: true, result: 2 });
    expect(lines).toHaveLength(7);
    for (const line of lines) expect(line.duration_ms).toBeGreaterThan(0);
  });

  test("cron.run.02: an ordinary run does the weather and the notices and none of the daily work", async () => {
    const { work, ran, failed } = workOf();
    const lines = await runWith(work, EVERY_TEN);
    expect(ran).toEqual(["begin", "refreshWeather", "sendRainNotices", "end"]);
    expect(failed).toEqual([]);
    expect(lines.map((line) => line.cron_task)).toEqual(["weather", "rain-notices"]);
  });
});
