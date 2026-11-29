import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { clockAt } from "./data-support.ts";
import { plan } from "./insight-support.ts";
import { person } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

const day = (month: number, date: number): number => Date.UTC(2026, month - 1, date, 3, 0, 0);
const SUNDAY = day(11, 29);

const backupsOf = async (): Promise<ReadonlyArray<{ owner: string; id: string; state: string }>> =>
  (
    await api.db
      .prepare("SELECT owner, id, state FROM jobs WHERE kind = 'backup' ORDER BY owner, id")
      .all<{ owner: string; id: string; state: string }>()
  ).results;

const people = async (names: ReadonlyArray<string>) => {
  const made = [];
  for (const name of names) {
    const who = await person(api, boss, name);
    await plan(api, who, "2026-11-10");
    made.push(who);
  }
  return made;
};

describe("the weekly copy in batches", () => {
  test("data.export.07: a run starts only as many copies as it may, and the next days take up the people left, once each", async () => {
    const group = await people(["w1", "w2", "w3", "w4", "w5", "w6", "w7"]);
    const limits = { backups: 3 };
    expect((await clockAt(SUNDAY, () => api.runDaily(limits))).backups).toBe(3);
    expect(await backupsOf()).toHaveLength(3);
    // the same day again takes up the next ones: nobody is started twice
    expect((await clockAt(SUNDAY, () => api.runDaily(limits))).backups).toBe(3);
    expect(await backupsOf()).toHaveLength(6);
    expect((await clockAt(day(11, 30), () => api.runDaily(limits))).backups).toBe(1);
    expect((await clockAt(day(12, 1), () => api.runDaily(limits))).backups).toBe(0);
    await clockAt(day(12, 1), () => api.advanceAll());
    const rows = await backupsOf();
    expect(rows.map((row) => row.owner)).toEqual(group.map((who) => who.id));
    expect(rows.every((row) => row.id === "bkp_2026-11-29" && row.state === "ready")).toBe(true);
    // somebody who came in during the week has this week's copy too, started on a later day
    const late = (await people(["w8"]))[0];
    expect((await clockAt(day(12, 2), () => api.runDaily(limits))).backups).toBe(1);
    expect((await backupsOf()).at(-1)).toMatchObject({ owner: late?.id, id: "bkp_2026-11-29" });
  });

  test("data.export.08: a week whose Sunday the Cron missed is begun by the next run, named by that Sunday, and nobody is begun twice; the next Sunday begins the next week", async () => {
    await people(["w9"]);
    const before = (await backupsOf()).length;
    // the Cron did not run on Sunday the 6th: Monday's run begins that week's copies
    const monday = await clockAt(day(12, 7), () => api.runDaily());
    expect(monday.backups).toBeGreaterThan(0);
    const late = (await backupsOf()).filter((row) => row.id === "bkp_2026-12-06");
    expect(late).toHaveLength(monday.backups);
    for (const date of [8, 9, 10, 11, 12])
      expect((await clockAt(day(12, date), () => api.runDaily())).backups).toBe(0);
    expect(await backupsOf()).toHaveLength(before + monday.backups);
    const sunday = await clockAt(day(12, 13), () => api.runDaily());
    expect(sunday.backups).toBeGreaterThan(0);
    const named = (await backupsOf()).filter((row) => row.id === "bkp_2026-12-13");
    expect(named.length).toBe(sunday.backups);
    expect((await backupsOf()).length).toBe(before + monday.backups + sunday.backups);
  });
});
