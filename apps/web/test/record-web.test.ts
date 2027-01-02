import type * as Router from "@tanstack/react-router";
import { DEFAULT_EMOTIONS } from "@nabom/domain";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { resetState } from "../mocks/store.ts";
import {
  applyPending as recordAfter,
  photosAfter,
  summariesAfter,
} from "~/entities/day-record/model/overlay.ts";
import { wouldChange } from "~/entities/day-record/model/use-autosave.ts";
import { applyPending as planAfter } from "~/entities/plan-item/model/overlay.ts";
import { bonusOn, datedEntries } from "~/entities/plan-item/model/entry.ts";
import type { Snapshot } from "~/entities/plan-item/model/snapshot.ts";
import { DayCell } from "~/widgets/day-calendar/ui/day-cell.tsx";
import { slotsOf } from "~/widgets/day-calendar/model/slots.ts";
import { Route } from "~/routes/_app.calendar.tsx";
import {
  ApiError,
  download,
  onSessionEnd,
  PHOTO_UPLOAD_PATH,
  photoFileUrl,
  photoForm,
  upload,
} from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatMonthTitle, monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { reasonOf, refusalsAt } from "~/shared/outbox/rejections.ts";
import { unsentAt } from "~/shared/outbox/unsent.tsx";
import { textOfWrite } from "~/shared/outbox/drafts.ts";
import type { OutboxRow, RejectedRow } from "~/shared/outbox/index.ts";
import { jpeg, putPhotoOn } from "./support/photos.ts";
import { inScenario, serveMock } from "./support/server.ts";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof Router>()),
  Link: ({ to, children }: { to: string; children: unknown }) =>
    createElement("a", { href: to }, children as never),
}));

serveMock();
const today = todayOf();
const noop = () => {};
const DAY = "2026-11-24";
const NEXT = "2026-11-25";
const PROUD = DEFAULT_EMOTIONS[0]?.id ?? "";
const PHOTO = "pho_01930000-0000-7000-8000-000000000001";

let seq = 0;
const row = (operation: string, input: object): OutboxRow => ({
  seq: (seq += 1),
  key: `key-${seq}`,
  owner: "usr_a",
  operation,
  input: { today: NEXT, ...input },
  createdAt: seq,
});
const refused = (operation: string, input: object, code = "INPUT_INVALID"): RejectedRow => ({
  id: 1,
  owner: "usr_a",
  operation,
  input: { today: NEXT, ...input },
  code,
  message: "the server did not accept the change",
  createdAt: 0,
});

beforeEach(() => {
  resetState(today, true);
});

const context = { today: DAY, from: "2026-11-01", to: "2026-11-30" };
const item = (id: string, on: string) => ({
  id,
  title: id,
  category: "todo" as const,
  placement: { kind: "date" as const, on },
  outcome: "open" as const,
});
const snapshot = (...items: ReadonlyArray<ReturnType<typeof item>>): Snapshot => ({
  items,
  occurrences: [],
  series: [],
});

/** The cell of `DAY` as the calendar draws it for these plans. */
const cell = (
  shown: Snapshot,
  extras: { mood?: (typeof DEFAULT_EMOTIONS)[number]; photo?: boolean; holiday?: string } = {},
) => {
  const entries = datedEntries(shown);
  return DayCell.type({
    date: DAY,
    isToday: false,
    dayEntries: entries.filter((entry) => entry.on === DAY),
    bonus: bonusOn(entries, DAY),
    held: new Set(),
    bands: [],
    lanes: 0,
    delays: new Map(),
    stickers: [],
    mood: extras.mood,
    hasPhoto: extras.photo === true,
    holiday: extras.holiday,
    onSelect: noop,
  }) as ReactElement<{ onClick: () => void; "aria-label": string; children: unknown }>;
};

describe("the month is in the address", () => {
  const validate = Route.options.validateSearch as (search: Record<string, unknown>) => {
    m?: string;
  };
  const last = shiftMonth(monthOf(today), -1);

  test("schedule.month.03: an address with a month keeps it, and the head says its year and month", () => {
    expect(validate({ m: last, d: `${last}-05` })).toEqual({ m: last, d: `${last}-05` });
    expect(validate({ m: last, d: "2026-13-40" })).toEqual({ m: last });
    expect(formatMonthTitle(last)).toBe(`${last.slice(0, 4)}년 ${Number(last.slice(5))}월`);
  });

  test("schedule.month.04: what does not read as a month is dropped, so this month opens", () => {
    for (const bad of ["2026-13", "abc", "", 7, undefined])
      expect(validate({ m: bad }).m).toBeUndefined();
  });
});

describe("schedule.month.05: a cell is one press", () => {
  test("schedule.month.05: the whole cell opens its day, and it is read as the date, the plans and the done", () => {
    const shown = planAfter(
      snapshot(item("a", DAY), item("b", DAY)),
      [row("plan-items.complete", { id: "a", today: DAY })],
      context,
    );
    const opened = vi.fn();
    const direct = DayCell.type({
      date: DAY,
      isToday: false,
      dayEntries: datedEntries(shown).filter((entry) => entry.on === DAY),
      bonus: bonusOn(datedEntries(shown), DAY),
      held: new Set(),
      bands: [],
      lanes: 0,
      delays: new Map(),
      stickers: [],
      mood: undefined,
      holiday: undefined,
      hasPhoto: false,
      onSelect: opened,
    }) as ReactElement<{ onClick: () => void; "aria-label": string }>;
    direct.props.onClick();
    expect(opened).toHaveBeenCalledWith(DAY);
    expect(direct.props["aria-label"]).toBe(
      `${m.calendar_cell_label({ month: 11, day: 24, count: 2 })}, ${m.calendar_cell_done({ count: 1 })}`,
    );
  });
});

describe("the cell follows the day page", () => {
  const places = (shown: Snapshot) => {
    const entries = datedEntries(shown);
    return slotsOf(
      entries.filter((entry) => entry.on === DAY),
      [],
      new Set(),
    ).map((slot) => slot.kind);
  };
  const base = snapshot(item("a", DAY));

  test("schedule.month.07: doing the plan turns the dotted place into a sticker", () => {
    expect(places(planAfter(base, [], context))).toEqual(["open"]);
    expect(
      places(planAfter(base, [row("plan-items.complete", { id: "a", today: DAY })], context)),
    ).toEqual(["done"]);
  });

  test("schedule.month.08: when the write is refused it leaves the outbox and the cell is the server's again", () => {
    const written = [row("plan-items.complete", { id: "a", today: DAY })];
    expect(places(planAfter(base, written, context))).toEqual(["done"]);
    expect(places(planAfter(base, [], context))).toEqual(["open"]);
  });
});

describe("the mood", () => {
  test("record.mood.09: taking off a mood that is already off ends with no day and no error", () => {
    const after = recordAfter({}, [
      row("days.clear-mood", { id: DAY }),
      row("days.clear-mood", { id: DAY }),
    ]);
    expect(after.days.has(DAY)).toBe(false);
    const chosen = recordAfter({}, [row("days.mood", { id: DAY, emotionId: PROUD })]);
    expect(chosen.days.get(DAY)?.mood).toBe(PROUD);
  });

  test("record.mood.10: a day with no mood has no face and no word about one in its cell", () => {
    const emotion = DEFAULT_EMOTIONS[0];
    if (emotion === undefined) throw new Error("Missing built-in mood fixture");
    const withMood = cell(snapshot(), { mood: emotion });
    const without = cell(snapshot());
    expect(withMood.props["aria-label"]).toContain(
      m.calendar_cell_mood({ name: emotion?.name ?? "" }),
    );
    expect(without.props["aria-label"]).not.toContain(m.calendar_cell_mood({ name: "" }).trim());
    expect(renderToStaticMarkup(without)).not.toContain("<img");
    expect(renderToStaticMarkup(withMood)).toContain("<img");
  });
});

describe("the diary", () => {
  test("record.diary.07: a refused diary says why at the diary only, and the text it carried stays the person's draft", () => {
    const rows = [refused("days.diary", { id: DAY, text: "써 둔 일기" })];
    expect(refusalsAt(rows, "diary", DAY, "써 둔 일기")).toEqual([m.record_rejected_text()]);
    expect(reasonOf(rows[0] as RejectedRow)).toBe(m.record_rejected_text());
    expect(refusalsAt(rows, "diary", NEXT)).toEqual([]);
    expect(refusalsAt(rows, "mood", DAY)).toEqual([]);
    expect(refusalsAt(rows, "diary", DAY, "고친 일기")).toEqual([]);
    expect(textOfWrite(rows[0] as RejectedRow)).toEqual({
      key: `diary:${DAY}`,
      text: "써 둔 일기",
    });
  });

  test("record.diary.08: blanks are not a text: a day without a diary stays without, and a day with one loses it", () => {
    expect(wouldChange(undefined, "   \n ")).toBe(false);
    const blank = row("days.diary", { id: DAY, text: "   \n " });
    expect(recordAfter({}, [blank]).days.has(DAY)).toBe(false);
    const held = { days: [{ day: DAY, diary: "쓴 글" }] };
    expect(summariesAfter(held, [blank])).toEqual([]);
  });

  test("record.diary.09: two saves with no connection are both waiting, and the last text is the diary", () => {
    const rows = [
      row("days.diary", { id: DAY, text: "첫 저장" }),
      row("days.diary", { id: DAY, text: "마지막 저장" }),
    ];
    expect(unsentAt(rows, "diary", DAY)).toBe(true);
    expect(unsentAt(rows, "diary", NEXT)).toBe(false);
    expect(recordAfter({}, rows).days.get(DAY)?.diary).toBe("마지막 저장");
    expect(m.sync_pending({ count: rows.length })).toBe("아직 올리지 못한 기록 2개");
  });
});

describe("the photos", () => {
  test("record.photo.08: taking off a photo that is already off ends with no photo and no error", () => {
    const rows = [row("photos.detach", { id: PHOTO }), row("photos.detach", { id: PHOTO })];
    expect(photosAfter({ photos: [] }, rows)).toEqual([]);
    expect(photosAfter({ photos: [{ id: PHOTO, day: DAY, order: 1 }] }, rows)).toEqual([]);
  });

  test("record.photo.09: a photo the server will not take is not on the day, and its refusal is said at the photos", async () => {
    await inScenario("reject", async () => {
      const form = await photoForm(newId("pho"), { image: jpeg(), thumbnail: jpeg() });
      const error = await upload(PHOTO_UPLOAD_PATH, form).catch((each: unknown) => each);
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).code).toBe("PHOTO_INVALID");
    });
    const rows = [refused("photos.attach", { id: PHOTO, day: DAY }, "PHOTO_INVALID")];
    expect(refusalsAt(rows, "photos", DAY)).toHaveLength(1);
    expect(refusalsAt(rows, "photos", DAY)[0]).not.toContain("PHOTO_INVALID");
    // the refused write has left the outbox: the day has no such photo
    expect(photosAfter({ photos: [] }, [])).toEqual([]);
    // a photo refused as input has no date, title or memo to look at: its own words
    const input = refused("photos.attach", { id: PHOTO, day: DAY }, "INPUT_INVALID");
    expect(reasonOf(input)).toBe(m.record_rejected_photo_invalid());
    // a day that has not come by the server's clock is the device's clock, not the photo
    const early = { ...input, field: "/day" };
    expect(reasonOf(early)).toBe(m.rejected_clock());
  });

  test("record.photo.10: when the login has ended the file does not open and the app is told once", async () => {
    const id = await putPhotoOn(today);
    await fetch("/api/auth/sign-out", { method: "POST" });
    const heard: Array<string> = [];
    const stop = onSessionEnd((refusal) => heard.push(refusal.code));
    await expect(download(photoFileUrl(id, "image"))).rejects.toMatchObject({
      code: "AUTH_REQUIRED",
    });
    stop();
    expect(heard).toEqual(["AUTH_REQUIRED"]);
  });
});

describe("the mark of a photo on the calendar", () => {
  const marked = (photo: boolean) => cell(snapshot(), { photo });
  test("record.photo.11: a day with photos has one mark in its cell, whatever their number, and a day without has none", () => {
    const days = (rows: ReadonlyArray<OutboxRow>) =>
      new Set(photosAfter({ photos: [] }, rows).map((each) => each.day));
    const three = [PHOTO, `${PHOTO}2`, `${PHOTO}3`].map((id) =>
      row("photos.attach", { id, day: DAY }),
    );
    expect(days(three)).toEqual(new Set([DAY]));
    expect(marked(true).props["aria-label"]).toContain(m.calendar_cell_photo());
    expect(renderToStaticMarkup(marked(true)).match(/<svg/g)).toHaveLength(1);
    expect(renderToStaticMarkup(marked(false))).not.toContain("<svg");
    expect(marked(false).props["aria-label"]).not.toContain(m.calendar_cell_photo());
  });

  test("record.photo.12: once the only photo is taken off its day is not a day with a photo", () => {
    const server = { photos: [{ id: PHOTO, day: DAY, order: 1 }] };
    expect(photosAfter(server, []).map((each) => each.day)).toEqual([DAY]);
    const left = photosAfter(server, [row("photos.detach", { id: PHOTO })]);
    expect(left).toEqual([]);
    expect(marked(left.length > 0).props["aria-label"]).not.toContain(m.calendar_cell_photo());
  });
});
