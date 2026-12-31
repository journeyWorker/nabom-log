import { Effect, Logger, References } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { type CronLine, type CronWork, runCron } from "../src/cron.ts";

/** The 02:10 UTC run does the daily work too; the others only the weather. */
const DAILY = Date.UTC(2026, 10, 25, 2, 10);
const EVERY_TEN = Date.UTC(2026, 10, 25, 2, 20);

const workOf = (failing: ReadonlyArray<string> = []) => {
  const ran: Array<string> = [];
  const task = (name: string, answer?: unknown) =>
    Effect.suspend(() => {
      ran.push(name);
      return failing.includes(name)
        ? Effect.fail({ _tag: `${name} broke` })
        : Effect.succeed(answer);
    });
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
  };
  return { work, ran };
};

/** A run, with its lines and the tasks its error lines name. */
const runWith = async (work: CronWork, at: number) => {
  const lines: CronLine[] = [];
  const failed: Array<string> = [];
  let tick = 0;
  const told = Logger.make(({ logLevel, fiber }) => {
    if (logLevel === "Error")
      failed.push(String(fiber.getRef(References.CurrentLogAnnotations)["cron_task"]));
  });
  await Effect.runPromise(
    runCron(
      work,
      at,
      () => (tick += 5),
      (line) => Effect.sync(() => void lines.push(line)),
    ).pipe(Effect.provide(Logger.layer([told]))),
  );
  return { lines, failed };
};

describe("one run of the Cron", () => {
  test("cron.run.01: a task that fails is told and the others go on: the rain notices are still sent when the forecasts could not be taken, and every other daily task is run", async () => {
    const { work, ran } = workOf(["refreshWeather", "runDaily"]);
    const { lines, failed } = await runWith(work, DAILY);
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
    const { work, ran } = workOf();
    const { lines, failed } = await runWith(work, EVERY_TEN);
    expect(ran).toEqual(["begin", "refreshWeather", "sendRainNotices", "end"]);
    expect(failed).toEqual([]);
    expect(lines.map((line) => line.cron_task)).toEqual(["weather", "rain-notices"]);
  });
});
