import { contractOperations, parseQuery, RecordSpec } from "@nabom/contract";
import { DEFAULT_EMOTIONS, recordedDays, type DayState, type PhotoState } from "@nabom/domain";
import { Result } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { keepWithin, wouldChange } from "~/entities/day-record/model/use-autosave.ts";
import { emotionErrors } from "~/entities/day-record/model/emotion-validate.ts";
import {
  applyPending,
  dayOfSummary,
  photosAfter,
  summariesAfter,
} from "~/entities/day-record/model/overlay.ts";
import {
  dayPhotosInput,
  EMOTIONS_INPUT,
  monthInput,
  RECORD_PAGE,
} from "~/entities/day-record/model/queries.ts";
import { daysGet, daysList, emotionsList, photosList } from "~/shared/api/operations-record.ts";
import { m } from "~/shared/i18n/index.ts";
import { refusalsAt, sectionOf } from "~/shared/outbox/rejections.ts";
import type { OutboxRow, RejectedRow } from "~/shared/outbox/index.ts";

const DAY = "2026-11-24";
const NEXT = "2026-11-25";
const [PROUD, , , , , , TIRED] = DEFAULT_EMOTIONS.map((emotion) => emotion.id) as [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];
const PHOTO = "pho_01930000-0000-7000-8000-000000000001";
const OTHER = "pho_01930000-0000-7000-8000-000000000002";

let seq = 0;
const row = (operation: string, input: Record<string, unknown>): OutboxRow => ({
  seq: (seq += 1),
  key: `key-${seq}`,
  owner: "usr_a",
  operation,
  input: { today: NEXT, ...input },
  createdAt: seq,
});

const held = (...days: ReadonlyArray<DayState>) => ({ days });

describe("the record's reads are the contract's", () => {
  test("each is a route of the contract, and each question is in its grammar, a page at the collection's largest", () => {
    const operations = contractOperations([RecordSpec]);
    const routeOf = (name: string, method: string) =>
      operations.find((each) => each.name === name)?.routes.find((r) => r.method === method)?.path;
    expect(routeOf(daysList.name, daysList.method)).toBe(daysList.path({}));
    expect(routeOf(emotionsList.name, emotionsList.method)).toBe(emotionsList.path({}));
    expect(routeOf(photosList.name, photosList.method)).toBe(photosList.path({}));
    expect(routeOf(daysGet.name, daysGet.method)?.replace("{id}", DAY)).toBe(
      daysGet.path({ id: DAY }),
    );
    expect(RECORD_PAGE).toBe(RecordSpec.collections.days.query.maxLimit);
    expect(
      Result.isSuccess(parseQuery(RecordSpec.collections.days.query, monthInput("2026-11"))),
    ).toBe(true);
    expect(
      Result.isSuccess(parseQuery(RecordSpec.collections.photos.query, monthInput("2026-11"))),
    ).toBe(true);
    expect(
      Result.isSuccess(parseQuery(RecordSpec.collections.photos.query, dayPhotosInput(DAY))),
    ).toBe(true);
    expect(
      Result.isSuccess(parseQuery(RecordSpec.collections.emotions.query, EMOTIONS_INPUT)),
    ).toBe(true);
  });
});

describe("what a writer sees before the server has it", () => {
  test("a mood chosen is on the day at once, and taking it off leaves the day empty again", () => {
    const chosen = applyPending({}, [row("days.mood", { id: DAY, emotionId: PROUD })]);
    expect(chosen.days.get(DAY)).toEqual({ day: DAY, mood: PROUD });
    const taken = applyPending(held({ day: DAY, mood: PROUD }), [
      row("days.clear-mood", { id: DAY }),
    ]);
    // a day with nothing left is no row: it is not a day that was recorded (empty-entry-rule)
    expect(taken.days.has(DAY)).toBe(false);
  });

  test("a day with only a line that is taken away, or a diary of blanks, is no day", () => {
    const base = held({ day: DAY, line: "한 줄", diary: "일기" });
    expect(summariesAfter(base, [row("days.line", { id: DAY, text: "  " })])).toEqual([
      { day: DAY, diaryLength: 2 },
    ]);
    expect(
      summariesAfter(base, [
        row("days.line", { id: DAY, text: "" }),
        row("days.diary", { id: DAY, text: "   \n " }),
      ]),
    ).toEqual([]);
  });

  test("the diary of a summary has the length the server says, and a diary written here its own", () => {
    const summary = { day: DAY, diaryLength: 120 };
    expect(summariesAfter({ days: [dayOfSummary(summary)] }, [])).toEqual([summary]);
    expect(
      summariesAfter({ days: [dayOfSummary(summary)] }, [
        row("days.diary", { id: DAY, text: "열 글자 일기입니다" }),
      ]),
    ).toEqual([{ day: DAY, diaryLength: 10 }]);
  });

  test("a hidden emotion is not chosen as the server will not, and the day that has it keeps it", () => {
    const emotions = DEFAULT_EMOTIONS;
    const after = applyPending({ emotions, days: [{ day: DAY, mood: TIRED }] }, [
      row("emotions.hide", { id: TIRED }),
      row("days.mood", { id: NEXT, emotionId: TIRED }),
    ]);
    expect(after.emotions.get(TIRED)?.hidden).toBe(true);
    expect(after.days.get(DAY)?.mood).toBe(TIRED);
    expect(after.days.has(NEXT)).toBe(false);
  });

  test("a day that has not come takes nothing", () => {
    const after = applyPending({}, [
      row("days.mood", { id: "2026-12-30", emotionId: PROUD }),
      row("days.line", { id: "2026-12-30", text: "미리" }),
    ]);
    expect(after.days.size).toBe(0);
  });

  test("record.memo.04: a memo is on a day that has not come at once, and is no recorded day", () => {
    const ahead = "2026-12-30";
    const { days } = applyPending({}, [row("days.memo", { id: ahead, text: "미리" })]);
    expect(days.get(ahead)).toEqual({ day: ahead, memo: "미리" });
    const sources = { days: [...days.values()], photoDays: [], stickerDays: [], doneDays: [] };
    expect(recordedDays(sources, "2026-12")).toEqual([]);
  });

  test("a renamed emotion and a new order are on the list at once", () => {
    const order = [...DEFAULT_EMOTIONS].reverse().map((emotion) => emotion.id);
    const after = applyPending({ emotions: DEFAULT_EMOTIONS }, [
      row("emotions.update", { id: PROUD, name: "해냈다", emoji: "🏆" }),
      row("emotions.reorder", { order }),
    ]);
    expect(after.emotions.get(PROUD)).toMatchObject({
      name: "해냈다",
      emoji: "🏆",
      face: "emoji",
      order: DEFAULT_EMOTIONS.length,
    });
  });

  test("a photo attached is on its day in the order picked, and one taken off is not", () => {
    const server: ReadonlyArray<PhotoState> = [{ id: PHOTO, day: DAY, order: 1 }];
    const rows = [
      row("photos.attach", { id: OTHER, day: DAY }),
      row("photos.detach", { id: PHOTO }),
    ];
    expect(
      photosAfter({ photos: server }, [rows[0] as OutboxRow]).map((photo) => photo.id),
    ).toEqual([PHOTO, OTHER]);
    expect(photosAfter({ photos: server }, rows)).toEqual([{ id: OTHER, day: DAY, order: 2 }]);
    // put back, it goes last: a place is given when it is put on
    const back = photosAfter({ photos: server }, [
      ...rows,
      row("photos.attach", { id: PHOTO, day: DAY }),
    ]);
    expect(back.map((photo) => photo.id)).toEqual([OTHER, PHOTO]);
  });

  test("a photo waiting to be attached stands at the place it was picked, not after what the server holds", () => {
    const server: ReadonlyArray<PhotoState> = [{ id: OTHER, day: DAY, order: 500 }];
    const rows = [row("photos.attach", { id: PHOTO, day: DAY, order: 400 })];
    expect(photosAfter({ photos: server }, rows)).toEqual([
      { id: PHOTO, day: DAY, order: 400 },
      { id: OTHER, day: DAY, order: 500 },
    ]);
  });

  test("two photos of one place stand by id, whichever of them the server holds", () => {
    const server: ReadonlyArray<PhotoState> = [{ id: OTHER, day: DAY, order: 500 }];
    const rows = [row("photos.attach", { id: PHOTO, day: DAY, order: 500 })];
    expect(photosAfter({ photos: server }, rows).map((photo) => photo.id)).toEqual([PHOTO, OTHER]);
  });
});

describe("a text that saves itself", () => {
  test("a hundred characters, without half of a pair", () => {
    expect(keepWithin("가".repeat(105), 100).text).toBe("가".repeat(100));
    expect(keepWithin("짧은 글", 100).text).toBe("짧은 글");
    expect(keepWithin(`${"a".repeat(99)}😀`, 100).text).toBe("a".repeat(99));
    expect(keepWithin("앞쓴말뒤", 3, 3)).toEqual({ text: "앞쓴뒤", caret: 2 });
  });

  test("blanks are the same as nothing, and the same text is not saved again", () => {
    expect(wouldChange(undefined, "   ")).toBe(false);
    expect(wouldChange("쓴 글", "  ")).toBe(true);
    expect(wouldChange("쓴 글", "쓴 글")).toBe(false);
    expect(wouldChange("쓴 글", "고친 글")).toBe(true);
  });
});

describe("a refusal is said where it was pressed", () => {
  const refused = (operation: string, input: object, code = "PLAN_ITEM_CONFLICT"): RejectedRow => ({
    id: 1,
    owner: "someone",
    operation,
    input,
    code,
    message: "the server did not accept the change",
    createdAt: 0,
  });

  test("every write of a day belongs to one of its sections", () => {
    expect(sectionOf("days.mood")).toBe("mood");
    expect(sectionOf("days.line")).toBe("line");
    expect(sectionOf("days.diary")).toBe("diary");
    expect(sectionOf("photos.attach")).toBe("photos");
    expect(sectionOf("stickers.create")).toBe("routine");
    expect(sectionOf("rest-periods.create")).toBe("routine");
    expect(sectionOf("occurrences.complete")).toBe("schedule");
    expect(sectionOf("feedback-reports.create")).toBeUndefined();
  });

  test("a section says the reasons of its own writes, once each, and of its own day", () => {
    const rows = [
      refused("days.mood", { id: DAY, emotionId: PROUD }),
      refused("days.mood", { id: DAY, emotionId: TIRED }),
      refused("days.mood", { id: NEXT, emotionId: TIRED }),
      refused("stickers.create", { routineId: "r", on: DAY }),
    ];
    expect(refusalsAt(rows, "mood", DAY)).toHaveLength(1);
    expect(refusalsAt(rows, "mood", "2026-11-30")).toHaveLength(0);
    expect(refusalsAt(rows, "routine", DAY)).toHaveLength(1);
    expect(refusalsAt(rows, "photos", DAY)).toHaveLength(0);
  });

  test("a refused text says so only while the field still holds that text", () => {
    const rows = [refused("days.line", { id: DAY, text: "써 둔 한 줄" })];
    expect(refusalsAt(rows, "line", DAY, "써 둔 한 줄")).toHaveLength(1);
    expect(refusalsAt(rows, "line", DAY, "고친 한 줄")).toHaveLength(0);
    expect(refusalsAt(rows, "line", NEXT, "써 둔 한 줄")).toHaveLength(0);
  });
});

describe("an emotion may be saved by the server's rule", () => {
  test("a name of one to eight characters and one emoji", () => {
    expect(emotionErrors({ name: "감사", emoji: "🙏" })).toEqual({});
    expect(emotionErrors({ name: "  ", emoji: "🙏" })).toEqual({ name: m.record_name_blank });
    expect(emotionErrors({ name: "아홉글자이름입니다", emoji: "🙏" })).toEqual({
      name: m.record_name_too_long,
    });
    expect(emotionErrors({ name: "여덟글자이름입니", emoji: "🙏" })).toEqual({});
    expect(emotionErrors({ name: "감사", emoji: "" })).toEqual({ emoji: m.record_emoji_one });
    expect(emotionErrors({ name: "감사", emoji: "🙏🙏" })).toEqual({ emoji: m.record_emoji_one });
    // a family is one emoji; so is a flag
    expect(emotionErrors({ name: "가족", emoji: "👨‍👩‍👧" })).toEqual({});
    expect(emotionErrors({ name: "여행", emoji: "🇰🇷" })).toEqual({});
  });
});
