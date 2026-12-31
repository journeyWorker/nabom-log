import { type JournalFact, replay } from "@nabom/domain";
import { Result } from "effect";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { signInAs, startApi, type StartedApi } from "../../../tools/test-support/api.ts";
import { as, itemId, journalOf, person, TODAY, uuid7 } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

type Who = { readonly id: string; readonly cookie: string };

interface Item {
  id: string;
  title: string;
  memo?: string;
  place?: { text: string; region?: string };
  outdoor?: boolean;
  placement: { kind: string; on?: string };
}

const JEJU = "50110";
const DAY = "2026-12-05";

const add = (p: Who, body: Record<string, unknown> = {}, id = itemId()) =>
  as(api, p.cookie).write("POST", "/v1/plan-items", {
    id,
    title: "모임",
    category: "appointment",
    placement: { kind: "date", on: DAY },
    ...body,
  });

const change = (p: Who, id: string, body: Record<string, unknown>) =>
  as(api, p.cookie).write("PATCH", `/v1/plan-items/${id}`, body);

const dayOf = async (p: Who, day = DAY): Promise<Array<Item>> =>
  (await as(api, p.cookie).query("/v1/plan-items", { where: { on: { $eq: day } } })).body.data
    .items;

/** Folding the person's journal from its first event gives the rows the projection holds. */
const expectFoldIsProjection = async (p: Who) => {
  const facts = (
    await api.db
      .prepare(
        "SELECT type, subject_kind AS subjectKind, subject_id AS subjectId, occurred_at AS occurredAt, cause, payload FROM journal WHERE owner = ? AND module = 'schedule' ORDER BY seq",
      )
      .bind(p.id)
      .all<{
        type: string;
        subjectKind: string;
        subjectId: string;
        occurredAt: string | null;
        cause: string | null;
        payload: string;
      }>()
  ).results.map((row): JournalFact => ({
    ...row,
    occurredAt: row.occurredAt ?? undefined,
    cause: row.cause ?? undefined,
  }));
  const world = replay(facts);
  if (Result.isFailure(world)) throw new Error(world.failure);
  const items = [...world.success.items.values()]
    .map((item) => ({
      id: item.id,
      place_text: item.place?.text ?? null,
      place_region: item.place?.region ?? null,
      outdoor: item.outdoor === true ? 1 : 0,
    }))
    .toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const stored = (
    await api.db
      .prepare(
        "SELECT id, place_text, place_region, outdoor FROM plan_items WHERE owner = ? ORDER BY id",
      )
      .bind(p.id)
      .all()
  ).results;
  expect(stored).toEqual(items);
  const series = [...world.success.series.values()]
    .map((each) => ({
      id: each.id,
      place_text: each.place?.text ?? null,
      outdoor: each.outdoor === true ? 1 : 0,
    }))
    .toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const storedSeries = (
    await api.db
      .prepare("SELECT id, place_text, outdoor FROM plan_series WHERE owner = ? ORDER BY id")
      .bind(p.id)
      .all()
  ).results;
  expect(storedSeries).toEqual(series);
  const overrides = [...world.success.overrides.values()]
    .filter((each) => each.place !== undefined || each.outdoor !== undefined)
    .map((each) => ({
      original_date: each.originalDate,
      place_text: each.place?.text ?? null,
      outdoor: each.outdoor === undefined ? null : each.outdoor ? 1 : 0,
    }))
    .toSorted((a, b) => (a.original_date < b.original_date ? -1 : 1));
  const storedOverrides = (
    await api.db
      .prepare(
        "SELECT original_date, place_text, outdoor FROM occurrence_overrides WHERE owner = ? AND (place_text IS NOT NULL OR outdoor IS NOT NULL) ORDER BY original_date",
      )
      .bind(p.id)
      .all()
  ).results;
  expect(storedOverrides).toEqual(overrides);
};

describe("the place of a plan", () => {
  test("schedule.place.01: a place written with a plan is read with it on its day, and a plan with none has none", async () => {
    const p = await person(api, boss, "pl1");
    const made = await add(p, { place: { text: "합정 책방" } });
    expect(made.status).toBe(200);
    expect(made.body.data).toMatchObject({ place: { text: "합정 책방" } });
    expect(made.body.data.place).not.toHaveProperty("region");
    const bare = await add(p, { title: "장소 없음" });
    expect(bare.body.data).not.toHaveProperty("place");
    expect(bare.body.data).not.toHaveProperty("outdoor");
    const read = await dayOf(p);
    expect(read.find((item) => item.title === "모임")?.place).toEqual({ text: "합정 책방" });
    expect(read.find((item) => item.title === "장소 없음")).not.toHaveProperty("place");
    // a to-do with no day may have one too
    const todo = await as(api, p.cookie).write("POST", "/v1/plan-items", {
      id: itemId(),
      title: "사야 할 것",
      placement: { kind: "someday" },
      place: { text: "문구점" },
    });
    expect(todo.body.data.place).toEqual({ text: "문구점" });
  });

  test("schedule.place.02: a hundred characters are a place and the hundred and first is refused; blanks are no place and text of no characters takes it off", async () => {
    const p = await person(api, boss, "pl2");
    const full = "가".repeat(100);
    expect((await add(p, { place: { text: full } })).body.data.place?.text).toBe(full);
    const before = (await journalOf(api, p.id)).length;
    const over = await add(p, { place: { text: `${full}나` } });
    expect(over.status).toBe(400);
    expect(over.body.error).toMatchObject({ code: "INPUT_INVALID" });
    expect(over.body.error.message).toContain('["place"]["text"]');
    expect((await journalOf(api, p.id)).length).toBe(before);
    // blanks written with a plan are no place
    expect((await add(p, { place: { text: "   " } })).body.data).not.toHaveProperty("place");
    // text of no characters takes the place off, and taking off what is not there writes nothing
    const id: string = (await add(p, { place: { text: "합정 책방", region: JEJU } })).body.data.id;
    const written = (await journalOf(api, p.id)).length;
    const off = await change(p, id, { place: { text: "" } });
    expect(off.status).toBe(200);
    expect(off.body.data).not.toHaveProperty("place");
    expect((await journalOf(api, p.id)).length).toBe(written + 1);
    expect((await change(p, id, { place: { text: "  " } })).status).toBe(200);
    expect((await journalOf(api, p.id)).length).toBe(written + 1);
  });

  test("schedule.place.03: a new place takes the place of the old with its region, the same place writes nothing, and a place written in the memo stays there", async () => {
    const p = await person(api, boss, "pl3");
    const id: string = (
      await add(p, { memo: "합정 책방에서 만나요", place: { text: "합정 책방", region: JEJU } })
    ).body.data.id;
    const moved = await change(p, id, { place: { text: "연남동 카페" } });
    expect(moved.status).toBe(200);
    expect(moved.body.data.place).toEqual({ text: "연남동 카페" });
    expect(moved.body.data.memo).toBe("합정 책방에서 만나요");
    const before = (await journalOf(api, p.id)).length;
    const same = await change(p, id, { place: { text: " 연남동 카페 " } });
    expect(same.status).toBe(200);
    expect((await journalOf(api, p.id)).length).toBe(before);
    await expectFoldIsProjection(p);
  });

  test("schedule.place.04: the outdoor mark is off at first, stays on after reopening, and goes off when it is turned off", async () => {
    const p = await person(api, boss, "pl4");
    const id: string = (await add(p, { place: { text: "한강공원" } })).body.data.id;
    expect((await dayOf(p))[0]).not.toHaveProperty("outdoor");
    const on = await change(p, id, { outdoor: true });
    expect(on.status).toBe(200);
    expect(on.body.data.outdoor).toBe(true);
    expect((await dayOf(p))[0]?.outdoor).toBe(true);
    // turning it on again writes nothing
    const before = (await journalOf(api, p.id)).length;
    expect((await change(p, id, { outdoor: true })).status).toBe(200);
    expect((await journalOf(api, p.id)).length).toBe(before);
    const off = await change(p, id, { outdoor: false });
    expect(off.body.data).not.toHaveProperty("outdoor");
    const written = await add(p, { title: "처음부터 야외", outdoor: true });
    expect(written.body.data.outdoor).toBe(true);
    await expectFoldIsProjection(p);
  });

  test("schedule.place.05: a region of the table is kept with the place and read back, and the region goes when the place is written again without it", async () => {
    const p = await person(api, boss, "pl5");
    const id: string = (await add(p, { place: { text: "성산일출봉", region: JEJU } })).body.data.id;
    expect((await dayOf(p))[0]?.place).toEqual({ text: "성산일출봉", region: JEJU });
    const again = await change(p, id, { place: { text: "성산일출봉" } });
    expect(again.body.data.place).toEqual({ text: "성산일출봉" });
    const back = await change(p, id, { place: { text: "성산일출봉", region: "11110" } });
    expect(back.body.data.place).toEqual({ text: "성산일출봉", region: "11110" });
  });

  test("schedule.place.06: a region that is not in the table is refused wherever it is written and nothing is written", async () => {
    const p = await person(api, boss, "pl6");
    const id: string = (await add(p, { place: { text: "책방" } })).body.data.id;
    const before = (await journalOf(api, p.id)).length;
    for (const region of ["99999", "1234", "제주시", "5011000000", ""]) {
      const created = await add(p, { place: { text: "어딘가", region } });
      expect(created.status, region).toBe(400);
      expect(created.body.error.message, region).toContain('["place"]["region"]');
      const changed = await change(p, id, { place: { text: "어딘가", region } });
      expect(changed.status, region).toBe(400);
    }
    expect((await journalOf(api, p.id)).length).toBe(before);
  });

  test("schedule.place.07: a repeat has a place and an outdoor mark, one day of it can have another or none, and what follows from a day takes the change", async () => {
    const p = await person(api, boss, "pl7");
    const series = `ser_${uuid7()}`;
    const made = await as(api, p.cookie).write("POST", "/v1/plan-series", {
      id: series,
      title: "정기 모임",
      category: "appointment",
      rrule: "FREQ=WEEKLY;BYDAY=MO",
      start: "2026-12-07",
      place: { text: "합정 책방" },
      outdoor: true,
    });
    expect(made.status).toBe(200);
    expect(made.body.data).toMatchObject({ place: { text: "합정 책방" }, outdoor: true });
    const expand = async () =>
      (
        await as(api, p.cookie).query("/v1/plan-series/expand", {
          from: "2026-12-07",
          to: "2026-12-28",
        })
      ).body.data.items as Array<{
        originalDate: string;
        place?: { text: string };
        outdoor?: boolean;
      }>;
    expect((await expand()).map((each) => each.place?.text)).toEqual(Array(4).fill("합정 책방"));
    const one = await as(api, p.cookie).write(
      "PATCH",
      `/v1/plan-series/${series}/occurrences/2026-12-14`,
      { place: { text: "연남동 카페", region: "11440" }, outdoor: false },
    );
    expect(one.status).toBe(200);
    expect(one.body.data.place).toEqual({ text: "연남동 카페", region: "11440" });
    expect(one.body.data).not.toHaveProperty("outdoor");
    const none = await as(api, p.cookie).write(
      "PATCH",
      `/v1/plan-series/${series}/occurrences/2026-12-21`,
      { place: { text: "" } },
    );
    expect(none.body.data).not.toHaveProperty("place");
    const days = await expand();
    expect(days.map((each) => each.place?.text)).toEqual([
      "합정 책방",
      "연남동 카페",
      undefined,
      "합정 책방",
    ]);
    expect(days.map((each) => each.outdoor)).toEqual([true, undefined, true, true]);
    // from a day on the repeat is somewhere else; the days before stay
    const following = await as(api, p.cookie).write("PATCH", `/v1/plan-series/${series}`, {
      scope: "following",
      from: "2026-12-28",
      place: { text: "집" },
    });
    expect(following.status).toBe(200);
    expect((await expand()).map((each) => each.place?.text)).toEqual([
      "합정 책방",
      "연남동 카페",
      undefined,
      "집",
    ]);
    await expectFoldIsProjection(p);
  });

  test("schedule.place.08: postponing a plan or making it repeat keeps its place and outdoor mark", async () => {
    const p = await person(api, boss, "pl8");
    const id: string = (
      await add(p, { place: { text: "한강공원", region: "11110" }, outdoor: true })
    ).body.data.id;
    const moved = await as(api, p.cookie).write("POST", `/v1/plan-items/${id}/move`, {
      newId: itemId(),
      to: { kind: "date", on: "2026-12-12" },
      today: TODAY,
    });
    expect(moved.status).toBe(200);
    expect(moved.body.data).toMatchObject({
      place: { text: "한강공원", region: "11110" },
      outdoor: true,
    });
    const other: string = (await add(p, { title: "반복할 것", place: { text: "체육관" } })).body
      .data.id;
    const repeated = await as(api, p.cookie).write("POST", `/v1/plan-items/${other}/repeat`, {
      seriesId: `ser_${uuid7()}`,
      rrule: "FREQ=WEEKLY;BYDAY=SA",
    });
    expect(repeated.status).toBe(200);
    expect(repeated.body.data.place).toEqual({ text: "체육관" });
    await expectFoldIsProjection(p);
  });

  test("schedule.place.09: a change that names nothing a place or an outdoor mark could be is refused, and a plan with nothing changed writes nothing", async () => {
    const p = await person(api, boss, "pl9");
    const id: string = (await add(p, { place: { text: "책방" } })).body.data.id;
    const before = (await journalOf(api, p.id)).length;
    const empty = await change(p, id, {});
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe("INPUT_INVALID");
    expect((await change(p, id, { place: { text: "책방" } })).status).toBe(200);
    expect((await change(p, id, { outdoor: false })).status).toBe(200);
    expect((await journalOf(api, p.id)).length).toBe(before);
  });
});
