import {
  type CloudEvent,
  type ExportSnapshot,
  factOfCloudEvent,
  type JournalFact,
  replay,
  replayRecord,
  replayRoutines,
} from "@nabom/domain";
import { Result } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { FIXED_NOW, signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import {
  clockAt,
  DAY_MS,
  exported,
  fileGet,
  manyPlans,
  requestExport,
  seed,
  type Who,
} from "./data-support.ts";
import { plan } from "./insight-support.ts";
import { as, person } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

interface Bundle {
  format: string;
  exportedAt: string;
  zone: string;
  owner: string;
  events: Array<CloudEvent>;
  snapshot: ExportSnapshot;
  photos: Array<{ id: string; date: string; sha256: string; file: string }>;
}

const journalCount = async (owner: string): Promise<number> =>
  (
    await api.db
      .prepare("SELECT count(*) AS n FROM journal WHERE owner = ? AND module <> 'data'")
      .bind(owner)
      .first<{ n: number }>()
  )?.n ?? 0;

const jobsOf = async (owner: string) =>
  (
    await api.db
      .prepare("SELECT id, kind, state, reason FROM jobs WHERE owner = ? ORDER BY created_at, id")
      .bind(owner)
      .all<{ id: string; kind: string; state: string; reason: string | null }>()
  ).results;

const keysOf = async (prefix: string): Promise<Array<string>> =>
  (await api.media.list({ prefix })).objects.map((object) => object.key);

/** A journal row whose payload is not JSON, as a bad deploy could leave: the journal only appends, so it is added. */
const poison = async (owner: string): Promise<void> => {
  const head =
    (
      await api.db
        .prepare("SELECT max(seq) AS head FROM journal WHERE owner = ?")
        .bind(owner)
        .first<{ head: number }>()
    )?.head ?? 0;
  await api.db
    .prepare(
      "INSERT INTO journal (owner, seq, id, module, type, subject_kind, subject_id, occurred_at, recorded_at, actor, schema_version, cause, payload) VALUES (?, ?, ?, 'schedule', 'schedule/ItemAdded', 'plan-item', 'x', NULL, 0, ?, 1, NULL, 'not json')",
    )
    .bind(owner, head + 1, `evt_poison_${owner}`, owner)
    .run();
};

const sortBy = <V>(list: ReadonlyArray<V>, key: (value: V) => string): Array<V> =>
  list.toSorted((a, b) => (key(a) < key(b) ? -1 : 1));

interface Sample {
  readonly p: Who;
  readonly made: Readonly<Record<"chain" | "moved" | "gone" | "photo", string>>;
  readonly id: string;
  readonly text: string;
}

/** One account with a history and the export made of it, made once for the two tests that read what an export holds. */
const makeSample = async (): Promise<Sample> => {
  const p = await person(api, boss, "de2");
  const made = await seed(api, p);
  return { p, made, ...(await exported(api, p)) };
};
let sample: Promise<Sample> | undefined;

describe("an export", () => {
  test("data.export.01: asking makes a job that is pending until its steps are done, and asking again is the same job", async () => {
    const p = await person(api, boss, "de1");
    await plan(api, p, "2026-11-10");
    const first = await requestExport(api, p);
    expect(first.reply.status).toBe(200);
    expect(first.reply.body.data).toMatchObject({ id: first.id, state: "pending" });
    const again = await as(api, p.cookie).write("POST", "/v1/exports", { id: first.id });
    expect(again.status).toBe(200);
    expect(await jobsOf(p.id)).toHaveLength(1);
    const early = await as(api, p.cookie).get(`/v1/exports/${first.id}`);
    expect(early.body.data.state).toBe("pending");
    expect((await fileGet(api, p.cookie, `/v1/exports/${first.id}/bundle`)).status).toBe(404);
    await api.advanceAll();
    const ready = await as(api, p.cookie).get(`/v1/exports/${first.id}`);
    expect(ready.body.data).toMatchObject({
      id: first.id,
      state: "ready",
      events: await journalCount(p.id),
    });
    expect(ready.body.data.expiresAt - ready.body.data.createdAt).toBe(7 * DAY_MS);
    expect(await jobsOf(p.id)).toMatchObject([{ id: first.id, kind: "export", state: "ready" }]);
  });

  test("data.export.02: the bundle holds every change and the state, folds to it, and names no email or name", async () => {
    const { p, made, text } = await (sample ??= makeSample());
    const bundle: Bundle = JSON.parse(text);
    expect(bundle).toMatchObject({ format: "nabom-log/export/1", owner: p.id, zone: "Asia/Seoul" });
    expect(bundle.events).toHaveLength(await journalCount(p.id));
    expect(bundle.events.map((event) => event.nabomseq)).toEqual(
      bundle.events.map((_, at) => at + 1),
    );
    for (const event of bundle.events) {
      expect(event).toMatchObject({ specversion: "1.0", datacontenttype: "application/json" });
      expect(event.source).toMatch(/^\/nabom-log\/(schedule|routine|record)$/);
    }
    const types = bundle.events.map((event) => event.type);
    expect(types).toContain("schedule/ItemMoved");
    expect(types).toContain("schedule/ItemDiscarded");
    expect(
      bundle.events.filter((event) => event.subject === `plan-item/${made.gone}`),
    ).toHaveLength(2);
    expect(bundle.snapshot.schedule.items.map((item) => item.id)).not.toContain(made.gone);
    // the chain: where it was, where it went
    const origin = bundle.snapshot.schedule.items.find((item) => item.id === made.chain);
    expect(origin?.movedTo).toEqual({ kind: "date", on: "2026-11-24" });
    expect(
      bundle.snapshot.schedule.items.find((item) => item.id === made.moved)?.movedFrom?.id,
    ).toBe(made.chain);
    // folding the events gives the state
    const facts = new Map<string, Array<JournalFact>>();
    for (const event of bundle.events) {
      const fact = factOfCloudEvent(event, bundle.owner, bundle.owner);
      if (Result.isFailure(fact)) throw new Error(fact.failure);
      facts.set(fact.success.module, [
        ...(facts.get(fact.success.module) ?? []),
        fact.success.fact,
      ]);
    }
    const schedule = replay(facts.get("schedule") ?? []);
    const routine = replayRoutines(facts.get("routine") ?? []);
    const record = replayRecord(facts.get("record") ?? []);
    if (Result.isFailure(schedule) || Result.isFailure(routine) || Result.isFailure(record))
      throw new Error("a bundle did not fold");
    expect(sortBy([...schedule.success.items.values()], (each) => each.id)).toEqual(
      bundle.snapshot.schedule.items,
    );
    expect(sortBy([...schedule.success.series.values()], (each) => each.id)).toEqual(
      bundle.snapshot.schedule.series,
    );
    expect(sortBy([...routine.success.routines.values()], (each) => each.id)).toEqual(
      bundle.snapshot.routine.routines,
    );
    expect(sortBy([...routine.success.stickers.values()], (each) => each.id)).toEqual(
      bundle.snapshot.routine.stickers,
    );
    expect(sortBy([...record.success.days.values()], (each) => each.day)).toEqual(
      bundle.snapshot.record.days,
    );
    expect(sortBy([...record.success.emotions.values()], (each) => each.id)).toEqual(
      bundle.snapshot.record.emotions,
    );
    expect(sortBy([...record.success.photos.values()], (each) => each.id)).toEqual(
      bundle.snapshot.record.photos,
    );
    // the photos listed, with the hash of the file
    expect(bundle.photos).toEqual([
      {
        id: made.photo,
        date: "2026-11-21",
        sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
        file: `photos/${made.photo}.jpg`,
      },
    ]);
    // nobody's email or name is in it
    expect(text).not.toContain("example.com");
    expect(text).not.toMatch(/"(email|emailVerified|image)"/);
  });

  test("data.export.02: a journal longer than one step is read in steps and still one bundle in order", async () => {
    const p = await person(api, boss, "de2b");
    await manyPlans(api, p, 230);
    const { id, text } = await exported(api, p);
    const bundle: Bundle = JSON.parse(text);
    expect(bundle.events).toHaveLength(230);
    expect(bundle.events.map((event) => event.nabomseq)).toEqual(
      Array.from({ length: 230 }, (_, at) => at + 1),
    );
    expect(await keysOf(`exports/${p.id}/${id}/chunk-`)).toHaveLength(2);
  });
});

describe("an export that is not opened", () => {
  test("data.export.03: another person, nobody signed in, a bundle not ready or past its days, and one that could not be made", async () => {
    const p = await person(api, boss, "de3");
    const other = await person(api, boss, "de3b");
    await plan(api, p, "2026-11-10");
    const { id } = await exported(api, p);
    for (const path of [
      `/v1/exports/${id}`,
      `/v1/exports/${id}/bundle`,
      `/v1/exports/${id}/calendar`,
      `/v1/exports/${id}/someday`,
    ])
      expect((await fileGet(api, other.cookie, path)).status).toBe(404);
    for (const path of [`/v1/exports/${id}`, `/v1/exports/${id}/bundle`])
      expect((await fileGet(api, undefined, path)).status).toBe(401);
    const stolen = await as(api, other.cookie).write("POST", "/v1/exports", { id });
    expect(stolen.status).toBe(200);
    expect((await fileGet(api, other.cookie, `/v1/exports/${id}/bundle`)).status).not.toBe(200);
    await clockAt(FIXED_NOW + 8 * DAY_MS, async () => {
      expect((await fileGet(api, p.cookie, `/v1/exports/${id}`)).status).toBe(404);
      expect((await fileGet(api, p.cookie, `/v1/exports/${id}/bundle`)).status).toBe(404);
    });
    // a journal that does not read ends the job as failed, with why
    const broken = await person(api, boss, "de3c");
    await plan(api, broken, "2026-11-10");
    await poison(broken.id);
    const asked = await requestExport(api, broken);
    await api.advanceAll();
    const failed = await as(api, broken.cookie).get(`/v1/exports/${asked.id}`);
    expect(failed.body.data.state).toBe("failed");
    expect(typeof failed.body.data.reason).toBe("string");
    expect((await fileGet(api, broken.cookie, `/v1/exports/${asked.id}/bundle`)).status).toBe(404);
  });
});

describe("the calendar files", () => {
  test("data.export.04: plans are to-dos, the 31st is the last day, not done is never cancelled, someday has no day", async () => {
    const { p, made, id } = await (sample ??= makeSample());
    // a long line is folded onto the next with a space (RFC 5545 3.1): read unfolded
    const calendar = (
      await (await fileGet(api, p.cookie, `/v1/exports/${id}/calendar`)).text()
    ).replaceAll("\r\n ", "");
    const someday = await (await fileGet(api, p.cookie, `/v1/exports/${id}/someday`)).text();
    expect(calendar.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(calendar.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(calendar).toContain("BEGIN:VTODO");
    expect(calendar).toContain("STATUS:COMPLETED");
    expect(calendar).toContain("STATUS:NEEDS-ACTION");
    expect(calendar).not.toContain("CANCELLED");
    expect(calendar).toContain("RRULE:FREQ=MONTHLY;BYMONTHDAY=31,-1;BYSETPOS=1");
    expect(calendar).toContain("RECURRENCE-ID;VALUE=DATE:20261031");
    expect(calendar).toContain(`UID:${made.chain}@nabom-log`);
    expect(calendar).toContain("X-NABOM-MOVED-TO:2026-11-24");
    expect(calendar).toContain(`RELATED-TO;RELTYPE=NEXT:${made.moved}@nabom-log`);
    expect(calendar).not.toContain("지운 일");
    for (const line of calendar.split("\r\n"))
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(someday).toContain("SUMMARY:언젠가 일");
    expect(someday).not.toContain("DTSTART");
    expect(someday).not.toContain("CANCELLED");
    const type = (await fileGet(api, p.cookie, `/v1/exports/${id}/calendar`)).headers.get(
      "content-type",
    );
    expect(type).toContain("text/calendar");
  });
});

describe("the weekly copy", () => {
  const SUNDAY = Date.UTC(2026, 10, 29, 3, 0, 0);

  test("data.export.05: every person with a journal gets the week's copy, named by its Sunday, on the first run of the week that finds none; the same week is not begun twice", async () => {
    const a = await person(api, boss, "de5a");
    const b = await person(api, boss, "de5b");
    await plan(api, a, "2026-11-10");
    await plan(api, b, "2026-11-11");
    // a Wednesday: the Sunday before it is the name of the week's copy
    expect((await clockAt(FIXED_NOW, () => api.runDaily())).backups).toBeGreaterThanOrEqual(2);
    expect((await clockAt(FIXED_NOW, () => api.runDaily())).backups).toBe(0);
    const ran = await clockAt(SUNDAY, () => api.runDaily());
    expect(ran.backups).toBeGreaterThanOrEqual(2);
    await clockAt(SUNDAY, () => api.advanceAll());
    for (const who of [a, b]) {
      expect((await jobsOf(who.id)).map((job) => job.id)).toEqual([
        "bkp_2026-11-22",
        "bkp_2026-11-29",
      ]);
      expect((await jobsOf(who.id)).at(-1)).toMatchObject({ kind: "backup", state: "ready" });
      expect(await keysOf(`backups/${who.id}/bkp_2026-11-29/`)).toEqual(
        expect.arrayContaining([
          `backups/${who.id}/bkp_2026-11-29/head.txt`,
          `backups/${who.id}/bkp_2026-11-29/tail.txt`,
        ]),
      );
    }
    // the same Sunday again is the same copy
    expect((await clockAt(SUNDAY, () => api.runDaily())).backups).toBe(0);
    // another person cannot receive it: a copy is no export of theirs
    expect((await fileGet(api, b.cookie, "/v1/exports/bkp_2026-11-29")).status).toBe(404);
  });

  test("data.export.06: a copy that fails leaves the others, and a copy past eight weeks is deleted", async () => {
    const good = await person(api, boss, "de6a");
    const bad = await person(api, boss, "de6b");
    await plan(api, good, "2026-11-10");
    await plan(api, bad, "2026-11-10");
    await poison(bad.id);
    const next = Date.UTC(2026, 11, 6, 3, 0, 0);
    await clockAt(next, () => api.runDaily());
    await clockAt(next, () => api.advanceAll());
    expect(await jobsOf(good.id)).toMatchObject(
      [{ state: "ready" }, { state: "ready" }].slice(-1).length
        ? [{ kind: "backup", state: "ready" }]
        : [],
    );
    expect((await jobsOf(bad.id)).at(-1)).toMatchObject({ kind: "backup", state: "failed" });
    const prefix = `backups/${good.id}/bkp_2026-12-06/`;
    expect((await keysOf(prefix)).length).toBeGreaterThan(0);
    const later = next + 57 * DAY_MS;
    const swept = await clockAt(later, () => api.runDaily());
    expect(swept.expired).toBeGreaterThanOrEqual(2);
    expect(await keysOf(prefix)).toEqual([]);
    // the copy past eight weeks is gone; the run that deleted it began the copy of its own week
    expect((await jobsOf(good.id)).map((job) => job.id)).toEqual(["bkp_2027-01-31"]);
  });
});

describe("a store that does not answer while a job runs", () => {
  test("data.export.13: the step goes back to the runner to be tried again and the job is not failed by it; a job given up says one sentence with no SQL, and one tried again after the store is back is made", async () => {
    const p = await person(api, boss, "de13");
    await plan(api, p, "2026-11-10");
    const { id } = await requestExport(api, p);
    await api.db.exec("ALTER TABLE journal RENAME TO journal_away");
    try {
      await expect(api.advanceJob(p.id, id)).rejects.toThrow();
      // the job waits for the runner (read in the store: with the journal away, a read of the person's answers with
      // its head and cannot be made either)
      expect((await jobsOf(p.id)).find((job) => job.id === id)?.state).toBe("pending");
      // the runner gave up on it
      await api.failJob(p.id, id);
    } finally {
      await api.db.exec("ALTER TABLE journal_away RENAME TO journal");
    }
    const failed = await as(api, p.cookie).get(`/v1/exports/${id}`);
    expect(failed.body.data.state).toBe("failed");
    expect(failed.body.data.reason).not.toMatch(/journal|SELECT|D1_ERROR/i);
    // asked again with the store back
    const again = await exported(api, p);
    expect(again.text.length).toBeGreaterThan(0);
  });
});
