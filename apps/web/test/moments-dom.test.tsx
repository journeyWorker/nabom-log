// @vitest-environment jsdom
import { DEFAULT_EMOTIONS, type DayState, type PhotoState } from "@nabom/domain";
import { fireEvent } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, monthOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  keptReadsAreOld,
  mockState,
  openApp,
  refusedWrites,
  screen,
  serverDoes,
  serverIs,
  theDay,
  useApp,
  waitFor,
  waitingWrites,
  within,
} from "./support/dom.tsx";
import { toReviewStep } from "./support/review.ts";

useApp();

/** The days of the last month: all of it is over, so what these tests read does not depend on the day they run. */
const month = shiftMonth(monthOf(todayOf()), -1);
const day = (n: number) => `${month}-${String(n).padStart(2, "0")}`;
const cardOf = (date: string) => m.growth_moments_open({ date: formatShortWeekday(date) });
/** The look back of a day, where its photos and its diary are written. */
const dayPage = (date: string) => `/day/${date}/review`;
/** The write the person made has gone to the server: none waits on the device. */
const sent = () =>
  waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 5000 });

const [FEELING] = DEFAULT_EMOTIONS.map((emotion) => emotion.id);
const PHOTO_ONLY = day(14);
const FEELING_ONLY = day(16);
const PHOTOS_AND_DIARY = day(17);
const DIARY_ONLY = day(18);

/** An account whose record is these four days of the last month: a day of one photo, a feeling and nothing else, four photos with a diary, and a diary. */
const withRecordOfFourDays = () =>
  serverIs({
    seed: (state) => {
      const photo = (on: string, order: number): PhotoState => ({
        id: newId("pho"),
        day: on,
        order,
      });
      const days: DayState[] = [
        { day: FEELING_ONLY, mood: FEELING as string },
        { day: PHOTOS_AND_DIARY, mood: FEELING as string, diary: "하루 종일 사진을 찍었다." },
        { day: DIARY_ONLY, diary: "일기만 쓴 날이다." },
      ];
      const photos = [
        photo(PHOTO_ONLY, 1),
        ...[1, 2, 3, 4].map((order) => photo(PHOTOS_AND_DIARY, order)),
      ];
      state.record.days = days;
      state.record.photos = photos;
      state.record.uploads = photos.map((each) => each.id);
    },
  });

describe("insight.moments.06: a photo that cannot be read", () => {
  test("insight.moments.06: the place of that photo says why and the card stays, and the card still opens its day", async () => {
    withRecordOfFourDays();
    const { user } = await openApp(`/album?m=${month}`);
    /* the photos are the day's pile, the words under it the press that opens the day */
    const pile = await screen.findByRole("button", {
      name: m.growth_moments_photos({ date: formatShortWeekday(PHOTOS_AND_DIARY) }),
    });
    const thumbnails = [...pile.querySelectorAll("img")].filter((img) =>
      (img.getAttribute("src") ?? "").includes("/thumbnail"),
    );
    expect(thumbnails.length).toBeGreaterThan(0);
    // the browser could not open the front one (the last drawn: the ones behind come first)
    fireEvent.error(thumbnails.at(-1) as HTMLImageElement);
    expect(within(pile).getAllByRole("img", { name: m.record_photo_load_failed() }).length).toBe(1);
    expect(
      [...pile.querySelectorAll("img:not([inert] *)")].filter((img) =>
        (img.getAttribute("src") ?? "").includes("/thumbnail"),
      ).length,
    ).toBe(thumbnails.length - 1);
    const card = screen.getByRole("button", { name: cardOf(PHOTOS_AND_DIARY) });
    expect(card.textContent).toContain(formatShortWeekday(PHOTOS_AND_DIARY));
    // the card still opens the day
    await user.click(card);
    expect(await theDay(PHOTOS_AND_DIARY)).toBeTruthy();
  });
});

describe("insight.moments.07: what is taken away from a day", () => {
  test("insight.moments.07: a day whose only photo was taken off and a day whose diary was emptied have no card any more", async () => {
    withRecordOfFourDays();
    // before: the two days have a card each
    await openApp(`/album?m=${month}`);
    await screen.findByRole("button", { name: cardOf(PHOTO_ONLY) });
    await screen.findByRole("button", { name: cardOf(DIARY_ONLY) });
    const first = await openApp(dayPage(PHOTO_ONLY));
    await toReviewStep(first.user, "diary");
    await first.user.click(
      await screen.findByRole("button", { name: m.record_photo_open({ n: 1 }) }),
    );
    await first.user.click(await screen.findByRole("button", { name: m.record_photo_detach() }));
    await sent();
    const second = await openApp(dayPage(DIARY_ONLY));
    await toReviewStep(second.user, "diary");
    const diary = await screen.findByRole(
      "textbox",
      { name: m.record_diary_label() },
      { timeout: 4000 },
    );
    expect((diary as HTMLTextAreaElement).value).not.toBe("");
    await second.user.clear(diary);
    // the diary is saved a moment after the typing stops (1.5s): it has gone up when the server's day has no text
    await waitFor(
      () =>
        expect(mockState().record.days.find((each) => each.day === DIARY_ONLY)?.diary ?? "").toBe(
          "",
        ),
      { timeout: 6000 },
    );
    await sent();
    // the person comes back later: what the device kept of the album is old, so it is read again
    await keptReadsAreOld();
    await openApp(`/album?m=${month}`);
    // the card that stayed is there, and the cards the server no longer has go once the list is read again
    await screen.findByRole("button", { name: cardOf(PHOTOS_AND_DIARY) });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: cardOf(PHOTO_ONLY) })).toBeNull();
      expect(screen.queryByRole("button", { name: cardOf(DIARY_ONLY) })).toBeNull();
    });
  });
});

describe("insight.moments.08: a day that kept only a feeling", () => {
  test("insight.moments.08: it has a place in the calendar and none among the cards", async () => {
    withRecordOfFourDays();
    await openApp(`/calendar?m=${month}`);
    const cell = await screen.findByRole("button", {
      name: new RegExp(
        `^${Number(month.slice(5))}월 16일.*${m.calendar_cell_mood({ name: "" }).trim()}`,
      ),
    });
    expect(cell).toBeTruthy();
    await openApp(`/album?m=${month}`);
    await screen.findByRole("button", { name: cardOf(PHOTOS_AND_DIARY) });
    expect(screen.queryByRole("button", { name: cardOf(FEELING_ONLY) })).toBeNull();
  });
});

describe("insight.moments.09: what the server did not let be taken away", () => {
  test("insight.moments.09: a diary that was emptied but whose emptying the server refused still has its card", async () => {
    withRecordOfFourDays();
    const { user } = await openApp(dayPage(DIARY_ONLY));
    await toReviewStep(user, "diary");
    const diary = await screen.findByRole(
      "textbox",
      { name: m.record_diary_label() },
      { timeout: 4000 },
    );
    expect((diary as HTMLTextAreaElement).value).not.toBe("");
    // from here the server takes no write
    serverDoes("reject");
    await user.clear(diary);
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), { timeout: 5000 });
    await openApp(`/album?m=${month}`);
    expect(await screen.findByRole("button", { name: cardOf(DIARY_ONLY) })).toBeTruthy();
    expect(screen.getByRole("button", { name: cardOf(PHOTOS_AND_DIARY) })).toBeTruthy();
  });
});
