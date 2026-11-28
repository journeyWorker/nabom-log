import { describe, expect, test } from "vite-plus/test";
import {
  decideRecord,
  doneDayOf,
  EMPTY_RECORD,
  evolveRecord,
  type PlanItemState,
  type RecordCommand,
  recordedDayCount,
  recordedDays,
  type RecordWorld,
} from "../src/index.ts";

type RecordSources = Parameters<typeof recordedDays>[0];

const TODAY = "2026-11-25";
const PROUD = "emo_00000000-0000-7000-8000-000000000001";
const PHOTO = "pho_0193a1b2-0000-7000-8000-000000000001";

/** The record after commands, the way the server folds them: the rule decides, the events fold in. */
const after = (world: RecordWorld, ...commands: ReadonlyArray<RecordCommand>): RecordWorld =>
  commands.reduce((held, command) => {
    const decision = decideRecord(held, command);
    if (decision.refused) throw new Error(`refused: ${decision.refusal}`);
    return decision.events.reduce(evolveRecord, held);
  }, world);

const uploaded: RecordWorld = { ...EMPTY_RECORD, uploads: new Set([PHOTO]) };

const sourcesOf = (world: RecordWorld, more: Partial<RecordSources> = {}): RecordSources => ({
  days: [...world.days.values()],
  photoDays: [...world.photos.values()].map((photo) => photo.day),
  stickerDays: [],
  doneDays: [],
  ...more,
});

const item = (over: Partial<PlanItemState>): PlanItemState => ({
  id: "itm_0193a1b2-0000-7000-8000-000000000001",
  title: "일",
  category: "todo",
  placement: { kind: "date", on: "2026-11-12" },
  outcome: "open",
  chainRoot: "itm_0193a1b2-0000-7000-8000-000000000001",
  chainRootOn: "2026-11-12",
  ...over,
});

describe("days that were recorded", () => {
  test("record.empty.01: a mood chosen and taken off is not a recorded day, and before it was taken off it was", () => {
    const chosen = after(EMPTY_RECORD, {
      kind: "set-mood",
      day: "2026-11-10",
      emotionId: PROUD,
      today: TODAY,
    });
    expect(recordedDays(sourcesOf(chosen), "2026-11")).toEqual(["2026-11-10"]);
    const cleared = after(chosen, { kind: "clear-mood", day: "2026-11-10", today: TODAY });
    expect(recordedDays(sourcesOf(cleared), "2026-11")).toEqual([]);
  });

  test("record.empty.02: a diary emptied or blanks, and a photo taken off, leave the day unrecorded; a photo left keeps it", () => {
    const written = after(EMPTY_RECORD, {
      kind: "save-diary",
      day: "2026-11-11",
      text: "글",
      today: TODAY,
    });
    const emptied = after(written, {
      kind: "save-diary",
      day: "2026-11-11",
      text: "",
      today: TODAY,
    });
    expect(recordedDays(sourcesOf(emptied), "2026-11")).toEqual([]);
    const blanks = after(EMPTY_RECORD, {
      kind: "save-diary",
      day: "2026-11-11",
      text: "  \n ",
      today: TODAY,
    });
    expect(recordedDays(sourcesOf(blanks), "2026-11")).toEqual([]);
    // a stored row that holds only blanks (an older save) does not count either
    expect(
      recordedDays(
        { ...sourcesOf(EMPTY_RECORD), days: [{ day: "2026-11-11", diary: "   " }] },
        "2026-11",
      ),
    ).toEqual([]);
    const withPhoto = after(uploaded, {
      kind: "attach-photo",
      id: PHOTO,
      day: "2026-11-11",
      today: TODAY,
    });
    const both = after(withPhoto, {
      kind: "save-diary",
      day: "2026-11-11",
      text: "글",
      today: TODAY,
    });
    const diaryGone = after(both, {
      kind: "save-diary",
      day: "2026-11-11",
      text: "",
      today: TODAY,
    });
    expect(recordedDays(sourcesOf(diaryGone), "2026-11")).toEqual(["2026-11-11"]);
    const photoGone = after(diaryGone, { kind: "detach-photo", id: PHOTO, today: TODAY });
    expect(recordedDays(sourcesOf(photoGone), "2026-11")).toEqual([]);
  });

  test("record.empty.03: a sticker taken off and a plan turned back to not done leave nothing, and a plan done keeps its day", () => {
    const done = item({ outcome: "done", doneOn: "2026-11-12" });
    const reopened = item({ outcome: "open" });
    expect(
      recordedDays(sourcesOf(EMPTY_RECORD, { stickerDays: ["2026-11-12"] }), "2026-11"),
    ).toEqual(["2026-11-12"]);
    expect(recordedDays(sourcesOf(EMPTY_RECORD, { stickerDays: [] }), "2026-11")).toEqual([]);
    expect(
      recordedDays(
        sourcesOf(EMPTY_RECORD, { doneDays: [doneDayOf(done)].filter((day) => day !== undefined) }),
        "2026-11",
      ),
    ).toEqual(["2026-11-12"]);
    expect(doneDayOf(reopened)).toBeUndefined();
  });

  test("record.empty.04: a day with only a mood and a day with only a photo are counted, a day with nothing is not", () => {
    const world = after(
      after(uploaded, { kind: "set-mood", day: "2026-11-03", emotionId: PROUD, today: TODAY }),
      { kind: "attach-photo", id: PHOTO, day: "2026-11-05", today: TODAY },
    );
    expect(recordedDayCount(sourcesOf(world), "2026-11")).toBe(2);
    expect(recordedDayCount(sourcesOf(world), "2026-12")).toBe(0);
  });

  test("record.empty.05: a day with only a plan not done is not counted, and what was done on the 30th and marked later is the 30th's", () => {
    const open = item({ outcome: "open", placement: { kind: "date", on: "2026-11-14" } });
    expect(doneDayOf(open)).toBeUndefined();
    const doneEarly = item({
      outcome: "done",
      placement: { kind: "date", on: "2026-12-01" },
      doneOn: "2026-11-30",
    });
    const doneDays = [doneDayOf(doneEarly)].filter((day) => day !== undefined);
    expect(recordedDays(sourcesOf(EMPTY_RECORD, { doneDays }), "2026-11")).toEqual(["2026-11-30"]);
    expect(recordedDays(sourcesOf(EMPTY_RECORD, { doneDays }), "2026-12")).toEqual([]);
  });
});
