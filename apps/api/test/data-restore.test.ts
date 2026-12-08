import type { CloudEvent } from "@nabom/domain";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { FIXED_NOW, signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import {
  applyFile,
  clockAt,
  DAY_MS,
  exported,
  fileGet,
  previewFile,
  restored,
  screens,
  seed,
} from "./data-support.ts";
import { plan } from "./insight-support.ts";
import { as, person, TODAY, uuid7 } from "./support.ts";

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
}

const journalOf = async (owner: string) =>
  (
    await api.db
      .prepare(
        "SELECT seq, id, module, type, occurred_at AS occurredAt, cause, actor, subject_id AS subjectId FROM journal WHERE owner = ? ORDER BY seq",
      )
      .bind(owner)
      .all<{
        seq: number;
        id: string;
        module: string;
        type: string;
        occurredAt: string | null;
        cause: string | null;
        actor: string;
        subjectId: string;
      }>()
  ).results;

const jobCount = async (owner: string): Promise<number> =>
  (
    await api.db
      .prepare("SELECT count(*) AS n FROM jobs WHERE owner = ? AND kind = 'import'")
      .bind(owner)
      .first<{ n: number }>()
  )?.n ?? 0;

/** The bundle text of a source account, made once for the tests that read it. */
let source: { who: Awaited<ReturnType<typeof person>>; text: string; bundle: Bundle };
const fileOf = (events: ReadonlyArray<CloudEvent>, owner = source.who.id): string =>
  JSON.stringify({
    format: "nabom-log/export/1",
    exportedAt: "2026-11-25T03:00:00Z",
    zone: "Asia/Seoul",
    owner,
    events,
  });

beforeAll(async () => {
  const who = await person(api, boss, "dr");
  await seed(api, who);
  const { text } = await exported(api, who);
  source = { who, text, bundle: JSON.parse(text) };
});

describe("the preview", () => {
  test("data.restore.01: it says what a file brings by kind and where it is from, shows no title or text, and changes nothing", async () => {
    const t = await person(api, boss, "dr1");
    const got = await previewFile(api, t.cookie, source.text);
    expect(got.status).toBe(200);
    expect(got.body.data).toMatchObject({
      id: got.id,
      state: "previewed",
      committed: false,
      otherAccount: true,
      exportedAt: source.bundle.exportedAt,
      alreadyThere: 0,
      notEntered: [],
      adds: {
        plans: 5,
        routines: 1,
        stickers: 1,
        emotions: 1,
        diaries: 1,
        photos: 1,
        records: source.bundle.events.length,
      },
    });
    expect(got.body.data.planDigest).toMatch(/^[0-9a-f]{64}$/);
    const days = source.bundle.events
      .map((event) => event.nabomoccurredat)
      .filter((day): day is string => day !== undefined)
      .toSorted();
    expect(got.body.data.range).toEqual({ from: days[0], to: days.at(-1) });
    const shown = JSON.stringify(got.body);
    for (const secret of ["끝낸 일", "미룬 일", "일기 글", "언젠가 일", "고마움", "example.com"])
      expect(shown).not.toContain(secret);
    expect((await screens(api, t)).items).toEqual([]);
    expect(await journalOf(t.id)).toEqual([]);
    const read = await as(api, t.cookie).get(`/v1/imports/${got.id}`);
    expect(read.body.data).toEqual(got.body.data);
    const same = await previewFile(api, t.cookie, source.text, got.id);
    expect(same.body.data).toEqual(got.body.data);
    // the owner's own file is not another account's, and all of it is already there
    const own = await previewFile(api, source.who.cookie, source.text);
    expect(own.body.data).toMatchObject({
      otherAccount: false,
      alreadyThere: source.bundle.events.length,
      adds: { records: 0 },
    });
  });
});

describe("the restore", () => {
  test("data.restore.02: into an empty account the same screens come back, and the restore is a fact of the journal", async () => {
    const t = await person(api, boss, "dr2");
    const done = await restored(api, t, source.text);
    expect(done.applied).toMatchObject({ state: "applying", committed: true });
    const view = (await as(api, t.cookie).get(`/v1/imports/${done.id}`)).body.data;
    expect(view).toMatchObject({
      state: "done",
      progress: { done: view.progress.total, total: view.progress.total },
      result: { added: source.bundle.events.length, notEntered: [] },
    });
    expect(await screens(api, t)).toEqual(await screens(api, source.who));
    const mine = await journalOf(t.id);
    const theirs = await journalOf(source.who.id);
    expect(mine).toHaveLength(theirs.length + 1);
    expect(
      mine.slice(0, -1).map((row) => [row.seq, row.id, row.type, row.occurredAt, row.cause]),
    ).toEqual(theirs.map((row) => [row.seq, row.id, row.type, row.occurredAt, row.cause]));
    expect(mine.slice(0, -1).every((row) => row.actor === t.id)).toBe(true);
    expect(mine.at(-1)).toMatchObject({
      type: "data/BundleImported",
      actor: t.id,
      occurredAt: TODAY,
    });
    const fact =
      (
        await api.db
          .prepare("SELECT payload FROM journal WHERE owner = ? AND type = 'data/BundleImported'")
          .bind(t.id)
          .first<{ payload: string }>()
      )?.payload ?? "";
    expect(JSON.parse(fact)).toMatchObject({
      importId: done.id,
      bundleOwner: source.who.id,
      added: source.bundle.events.length,
    });
    // the device's next look sees what changed
    const summary = await as(api, t.cookie).query("/v1/events/summarize", {
      where: { seq: { $gt: 0 } },
      groupBy: ["scope"],
    });
    expect(summary.status).toBe(200);
    expect(summary.body.data.items.length).toBeGreaterThan(0);
  });

  test("data.restore.03: an account with records keeps them, and the same file again is all already there", async () => {
    const u = await person(api, boss, "dr3");
    const own = await plan(api, u, "2026-11-12", "내 일정");
    await restored(api, u, source.text);
    const after = await screens(api, u);
    expect(after.items.map((item: { id: string }) => item.id)).toContain(own);
    expect(after.items).toHaveLength((await screens(api, source.who)).items.length + 1);
    const again = await previewFile(api, u.cookie, source.text);
    expect(again.body.data).toMatchObject({
      alreadyThere: source.bundle.events.length,
      notEntered: [],
      adds: { records: 0 },
    });
    const before = (await journalOf(u.id)).length;
    const second = await applyFile(api, u, again.id, again.body.data.planDigest, {
      confirmOtherAccount: true,
    });
    expect(second.status).toBe(200);
    await api.advanceAll();
    expect(await screens(api, u)).toEqual(after);
    expect((await journalOf(u.id)).length).toBe(before + 1);
  });

  test("data.restore.04: a wrong number, a missing confirmation and a restore under way are refused, and one restore is written once", async () => {
    const t = await person(api, boss, "dr4");
    const got = await previewFile(api, t.cookie, source.text);
    const wrong = await applyFile(api, t, got.id, "0".repeat(64), { confirmOtherAccount: true });
    expect(wrong.status).toBe(409);
    expect(wrong.body.error).toMatchObject({
      code: "IMPORT_CONFLICT",
      details: { reason: "digest" },
    });
    const unconfirmed = await applyFile(api, t, got.id, got.body.data.planDigest);
    expect(unconfirmed.status).toBe(400);
    expect(unconfirmed.body.error).toMatchObject({
      code: "INPUT_INVALID",
      field: "/confirmOtherAccount",
    });
    expect(await journalOf(t.id)).toEqual([]);
    const other = await previewFile(api, t.cookie, fileOf([source.bundle.events[0] as CloudEvent]));
    const first = await applyFile(api, t, got.id, got.body.data.planDigest, {
      confirmOtherAccount: true,
    });
    expect(first.body.data.state).toBe("applying");
    const busy = await applyFile(api, t, other.id, other.body.data.planDigest, {
      confirmOtherAccount: true,
    });
    expect(busy.status).toBe(409);
    expect(busy.body.error).toMatchObject({ code: "IMPORT_CONFLICT" });
    const twice = await applyFile(api, t, got.id, got.body.data.planDigest, {
      confirmOtherAccount: true,
    });
    expect(twice.status).toBe(200);
    await api.advanceAll();
    await api.advanceAll();
    expect(
      (await journalOf(t.id)).filter((row) => row.type === "data/BundleImported"),
    ).toHaveLength(1);
    expect(await journalOf(t.id)).toHaveLength(source.bundle.events.length + 1);
  });

  test("data.restore.08: a file longer than one step is written in steps, and the progress is in counts", async () => {
    const owner = await person(api, boss, "dr8s");
    for (let n = 0; n < 60; n += 1) await plan(api, owner, "2026-11-10", `일정 ${n}`);
    const { text } = await exported(api, owner);
    const t = await person(api, boss, "dr8");
    const got = await previewFile(api, t.cookie, text);
    expect(got.body.data.adds.records).toBe(60);
    const started = await applyFile(api, t, got.id, got.body.data.planDigest, {
      confirmOtherAccount: true,
    });
    expect(started.body.data).toMatchObject({ state: "applying", progress: { done: 0, total: 3 } });
    expect((await as(api, t.cookie).get(`/v1/imports/${got.id}`)).body.data.state).toBe("applying");
    await api.advanceAll();
    const done = (await as(api, t.cookie).get(`/v1/imports/${got.id}`)).body.data;
    expect(done).toMatchObject({
      state: "done",
      progress: { done: 3, total: 3 },
      result: { added: 60 },
    });
    expect((await screens(api, t)).items).toHaveLength(60);
  });
});

describe("a preview that is not applied", () => {
  test("data.restore.05: a closed preview, and one past its days, are not restored, and nothing changes", async () => {
    const t = await person(api, boss, "dr5");
    const got = await previewFile(api, t.cookie, source.text);
    const closed = await as(api, t.cookie).write("DELETE", `/v1/imports/${got.id}`, {});
    expect(closed.status).toBe(200);
    const after = await applyFile(api, t, got.id, got.body.data.planDigest, {
      confirmOtherAccount: true,
    });
    expect(after.status).toBe(404);
    expect(after.body.error.code).toBe("IMPORT_NOT_FOUND");
    expect((await as(api, t.cookie).get(`/v1/imports/${got.id}`)).status).toBe(404);
    const old = await previewFile(api, t.cookie, source.text);
    await clockAt(FIXED_NOW + 8 * DAY_MS, async () => {
      const late = await applyFile(api, t, old.id, old.body.data.planDigest, {
        confirmOtherAccount: true,
        today: "2026-12-03",
      });
      expect(late.status).toBe(404);
      expect((await as(api, t.cookie).get(`/v1/imports/${old.id}`)).status).toBe(404);
    });
    expect(await journalOf(t.id)).toEqual([]);
    expect((await screens(api, t)).items).toEqual([]);
  });
});

describe("a file that does not fit", () => {
  test("data.restore.06: another format, not JSON, records that do not read, a file too large and no login are refused and nothing is stored", async () => {
    const t = await person(api, boss, "dr6");
    const refused = async (text: string, status: number, reason?: string) => {
      const got = await previewFile(api, t.cookie, text);
      expect(got.status).toBe(status);
      if (reason !== undefined) expect(got.body.error.details).toEqual({ reason });
      return got;
    };
    await refused("this is not json", 422, "unreadable");
    await refused(JSON.stringify({ format: "nabom-log/export/2", events: [] }), 422, "format");
    await refused(JSON.stringify({ entries: [] }), 422, "format");
    const broken = structuredClone(source.bundle.events[0] as CloudEvent);
    await refused(fileOf([{ ...broken, data: {} }]), 422, "unreadable");
    await refused(fileOf([{ ...broken, subject: "no-slash" }]), 422, "unreadable");
    await refused(fileOf([{ ...broken, source: "/other/schedule" }]), 422, "unreadable");
    await refused(
      `{"format":"nabom-log/export/1","exportedAt":"x","zone":"z","owner":"o","events":[],"pad":"${"x".repeat(1_600_000)}"}`,
      413,
    );
    const anonymous = await previewFile(api, undefined, source.text);
    expect(anonymous.status).toBe(401);
    expect(await jobCount(t.id)).toBe(0);
    expect((await api.media.list({ prefix: `imports/${t.id}/` })).objects).toEqual([]);
    expect((await screens(api, t)).items).toEqual([]);
  });
});

describe("a record that does not fit", () => {
  test("data.restore.07: records that make what is there, need what is not, take a taken place, or are of another plugin or version are left out with their reasons", async () => {
    const t = await person(api, boss, "dr7");
    await restored(api, t, source.text);
    const events = source.bundle.events;
    const find = (type: string) => events.find((event) => event.type === type) as CloudEvent;
    const fresh = (event: CloudEvent, over: Partial<CloudEvent>): CloudEvent => ({
      ...event,
      id: `evt_${uuid7()}`,
      ...over,
    });
    const added = find("schedule/ItemAdded");
    const sticker = find("routine/StickerPlaced");
    const emotion = find("record/EmotionAdded");
    const forged: Array<CloudEvent> = [
      fresh(added, {}),
      fresh(find("schedule/ItemDone"), { subject: `plan-item/itm_${uuid7()}` }),
      fresh(sticker, { subject: `sticker/stk_${uuid7()}` }),
      fresh(added, { source: "/nabom-log/foo", type: "foo/Bar", subject: "thing/x" }),
      fresh(added, { subject: `plan-item/itm_${uuid7()}`, nabomschemaversion: 2 }),
      fresh(emotion, { subject: `emotion/emo_${uuid7()}` }),
    ];
    const got = await previewFile(api, t.cookie, fileOf(forged));
    expect(got.status).toBe(200);
    expect(got.body.data.notEntered).toEqual([
      { reason: "newer-version", count: 1 },
      { reason: "plugin-off", count: 1 },
      { reason: "sticker-taken", count: 1 },
      { reason: "subject-exists", count: 1 },
      { reason: "subject-missing", count: 1 },
    ]);
    expect(got.body.data.adds).toMatchObject({ emotions: 1, records: 1 });
    const before = await screens(api, t);
    await applyFile(api, t, got.id, got.body.data.planDigest, { confirmOtherAccount: true });
    await api.advanceAll();
    const done = (await as(api, t.cookie).get(`/v1/imports/${got.id}`)).body.data;
    expect(done.result).toMatchObject({ added: 1, notEntered: got.body.data.notEntered });
    const after = await screens(api, t);
    expect(after.items).toEqual(before.items);
    expect(after.stickers).toEqual(before.stickers);
    expect(after.emotions).toHaveLength(before.emotions.length + 1);
  });
});

describe("whose a restore is", () => {
  test("data.restore.09: another person cannot read, apply or close it, and a restore writes only the records of the one who asked", async () => {
    const t = await person(api, boss, "dr9");
    const o = await person(api, boss, "dr9b");
    await plan(api, o, "2026-11-13", "남의 일정");
    const theirs = await journalOf(o.id);
    const got = await previewFile(api, t.cookie, source.text);
    expect((await as(api, o.cookie).get(`/v1/imports/${got.id}`)).status).toBe(404);
    expect(
      (await applyFile(api, o, got.id, got.body.data.planDigest, { confirmOtherAccount: true }))
        .status,
    ).toBe(404);
    expect((await as(api, o.cookie).write("DELETE", `/v1/imports/${got.id}`, {})).status).toBe(404);
    expect((await fileGet(api, undefined, `/v1/imports/${got.id}`)).status).toBe(401);
    await applyFile(api, t, got.id, got.body.data.planDigest, { confirmOtherAccount: true });
    await api.advanceAll();
    expect(await journalOf(o.id)).toEqual(theirs);
    expect((await screens(api, o)).items).toHaveLength(1);
    expect((await screens(api, t)).items.length).toBeGreaterThan(1);
  });
});

describe("an account that is new", () => {
  test("data.onboarding.01: there is no sample record anywhere, and only the default emotions are present", async () => {
    const n = await person(api, boss, "dn1");
    const shown = await screens(api, n);
    expect(shown.items).toEqual([]);
    expect(shown.series).toEqual([]);
    expect(shown.routines).toEqual([]);
    expect(shown.stickers).toEqual([]);
    expect(shown.days).toEqual([]);
    expect(shown.photos).toEqual([]);
    expect(shown.emotions.map((emotion: { name: string }) => emotion.name)).toEqual([
      "뿌듯함",
      "행복해",
      "평온함",
      "여유로움",
      "열정가득",
      "설렘",
      "피곤함",
      "속상함",
      "즐거움",
      "화남",
      "우울함",
      "생각많음",
      "무념무상",
      "불안함",
      "기분좋음",
      "그럭저럭괜찮음",
      "무기력",
      "답답함",
    ]);
    expect(shown.insight).toMatchObject([{ planned: 0, done: 0, open: 0, recovered: 0, bonus: 0 }]);
    expect(await journalOf(n.id)).toEqual([]);
  });

  test("data.onboarding.02: a file that does not fit is refused and the new account stays empty", async () => {
    const n = await person(api, boss, "dn2");
    const got = await previewFile(
      api,
      n.cookie,
      JSON.stringify({ format: "nabom-log/export/2", events: [] }),
    );
    expect(got.status).toBe(422);
    const shown = await screens(api, n);
    expect(shown.items).toEqual([]);
    expect(shown.days).toEqual([]);
    expect(await journalOf(n.id)).toEqual([]);
  });
});
