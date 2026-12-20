// @vitest-environment jsdom
/**
 * A write is drawn once, at the press, and stays as drawn until the server has it and the screen has read it back: the
 * flush, the reads that follow it and the writes that let go of the rows must not draw it away and draw it again. The
 * server takes 120ms for every answer here, so the flush and the reads happen while the screen is watched.
 */
import { DEFAULT_EMOTIONS } from "@nabom/domain";
import { QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, formatShort, todayOf } from "~/shared/lib/dates.ts";
import {
  forgetSentRequests,
  mockState,
  openApp,
  requestsSent,
  screen,
  serverTakesTime,
  settle,
  untilReadsHaveLanded,
  untilSettled,
  useApp,
  waitFor,
  waitingWrites,
  within,
  theDay,
  goTo,
  pageOfPlan,
} from "./support/dom.tsx";
import {
  labelOf,
  labeled,
  looksLike,
  skeletonsDrawn,
  watchPlace,
  withWords,
} from "./support/flicker.ts";
import { deviceOf } from "./support/device-store.ts";
import { toReviewStep } from "./support/review.ts";

useApp();

const today = todayOf();
const dayAddress = `/day/${today}`;

/** The day's own place for a plan: its mark says 안함 or 함. */
const markOf = (title: string) => watchPlace(labeled(new RegExp(`^${title}, `)), labelOf);

/** The server has been asked for a write, and what the screen reads after it is on its way. */
const untilReadingAgain = async (): Promise<void> => {
  // dynamic on purpose, as `openApp`'s are: the query client is the open launch's own
  const { queryClient } = await import("~/app/query-client.ts");
  await waitFor(
    () => {
      expect(requestsSent().some((request) => !/^(GET|QUERY) /.test(request))).toBe(true);
      expect(queryClient.isFetching()).toBeGreaterThan(0);
    },
    { timeout: 4000, interval: 5 },
  );
};

describe("a plan turned into 함 on the day's page", () => {
  test("the row is 함 at the press and is not 안함 again while the server and the reads catch up", async () => {
    const { user } = await openApp(dayAddress);
    // a routine of every day (the seed's 스트레칭 is planned on Tuesdays and Thursdays only, so the row is not there on the other days)
    const day = await theDay();
    const open = await within(day).findByLabelText(m.day_row_open({ title: "방 정리" }));
    serverTakesTime(120);
    const mark = markOf("방 정리");
    forgetSentRequests();
    await user.click(open);
    await untilSettled();
    looksLike(mark, m.day_row_open({ title: "방 정리" }), m.day_row_done({ title: "방 정리" }));
  });

  test("a second press while the reads after the first are on the way does not take the first back", async () => {
    const { user } = await openApp(dayAddress);
    const day = await theDay();
    const first = await within(day).findByLabelText(m.day_row_open({ title: "방 정리" }));
    const second = await within(day).findByLabelText(m.day_row_open({ title: "엄마랑 통화" }));
    serverTakesTime(120);
    const firstMark = markOf("방 정리");
    const secondMark = markOf("엄마랑 통화");
    forgetSentRequests();
    await user.click(first);
    await untilReadingAgain();
    await user.click(second);
    await untilSettled();
    looksLike(
      firstMark,
      m.day_row_open({ title: "방 정리" }),
      m.day_row_done({ title: "방 정리" }),
    );
    looksLike(
      secondMark,
      m.day_row_open({ title: "엄마랑 통화" }),
      m.day_row_done({ title: "엄마랑 통화" }),
    );
  });
});

describe("the mark of a plan at the press", () => {
  /** What the place of the mark shows: the kind's circle (it is never gone), the circle with a sticker a person can see, a sticker still at nothing, or no circle. */
  const mark = (button: Element): string => {
    const circle = button.querySelector("[data-slot=kind-circle]");
    if (circle === null) return "no circle";
    /* the burst's own pieces fade to nothing on purpose (review ds-base C-411): they are not the sticker */
    const faded = [...circle.querySelectorAll<HTMLElement>("span")].some(
      (each) => each.closest("[data-slot=burst]") === null && each.style.opacity === "0",
    );
    if (faded) return "sticker not yet seen";
    return circle.querySelectorAll("svg").length > 1 ? "kind circle with sticker" : "kind circle";
  };

  test("is never empty and never a sticker not yet seen: the kind's circle is there from the first frame and the sticker is on it when it is there to be seen", async () => {
    const { user } = await openApp(dayAddress);
    const day = await theDay();
    const open = await within(day).findByLabelText(m.day_row_open({ title: "방 정리" }));
    const place = watchPlace(
      () =>
        document.querySelector(
          `[aria-label="${m.day_row_open({ title: "방 정리" })}"], [aria-label="${m.day_row_done({ title: "방 정리" })}"]`,
        ),
      mark,
    );
    await user.click(open);
    await untilSettled();
    expect(place.looks()).toEqual(["kind circle", "kind circle with sticker"]);
  });
});

describe("a plan postponed on its own page", () => {
  test("the day it returns to draws the row as postponed at its first frame and keeps it", async () => {
    const { user } = await openApp(dayAddress);
    const day = await theDay();
    await user.click(
      await within(day).findByRole("button", { name: m.day_detail({ title: "방 정리" }) }),
    );
    await user.click(await screen.findByRole("button", { name: m.day_postpone() }));
    serverTakesTime(120);
    const row = watchPlace(withWords("li", "방 정리"));
    const skeletons = watchPlace(skeletonsDrawn);
    forgetSentRequests();
    await user.click(
      await screen.findByRole("button", { name: new RegExp(m.deferral_tomorrow()) }),
    );
    await untilSettled();
    // the day is under the page and stays: its row is there all along and changes in place, the one element
    expect(row.looks()).toHaveLength(2);
    expect(row.looks()[0]).toContain("방 정리");
    expect(row.elements()).toHaveLength(1);
    expect(row.looks()[1]).toContain(formatShort(addDays(today, 1)));
    expect(skeletons.looks()).toEqual(["0"]);
  });
});

describe("a routine stuck on the day's page", () => {
  test("the sticker is there at the press and is not taken off while the reads catch up", async () => {
    const { user } = await openApp(dayAddress);
    // a routine of every day (the seed's 스트레칭 is planned on Tuesdays and Thursdays only, so the row is not there on the other days)
    const day = await theDay();
    const open = await within(day).findByLabelText(m.routine_row_open({ name: "책 읽기" }));
    serverTakesTime(120);
    const mark = markOf("책 읽기");
    forgetSentRequests();
    await user.click(open);
    await untilSettled();
    looksLike(
      mark,
      m.routine_row_open({ name: "책 읽기" }),
      m.routine_row_done({ name: "책 읽기" }),
    );
  });
});

describe("a day's emotion chosen in the look back", () => {
  test("the chosen face is saved once at the press and the line's step comes with it", async () => {
    const { user } = await openApp(`${dayAddress}/review`);
    await toReviewStep(user, "mood");
    const faces = await screen.findByRole("radiogroup", { name: m.record_mood_group() });
    const target = within(faces).getAllByRole("radio")[0] as HTMLElement;
    serverTakesTime(120);
    forgetSentRequests();
    await user.click(target);
    await user.click(screen.getByRole("button", { name: m.record_choose() }));
    await untilSettled();
    expect(await screen.findByRole("textbox", { name: m.record_line_label() })).toBeTruthy();
    expect(mockState().record.days.find((each) => each.day === today)?.mood).toBe(
      DEFAULT_EMOTIONS[0]?.id,
    );
  });
});

describe("the diary typed in the look back", () => {
  test("the field holds what was typed from the first key to the end, through the save and the reads after it", async () => {
    const { user } = await openApp(`${dayAddress}/review`);
    await toReviewStep(user, "diary");
    const field = await screen.findByRole("textbox", { name: m.record_diary_label() });
    serverTakesTime(120);
    const typed = watchPlace(
      () => document.querySelector("textarea"),
      (element) => (element as HTMLTextAreaElement).value,
    );
    const skeletons = watchPlace(skeletonsDrawn);
    forgetSentRequests();
    await user.type(field, "오늘의 일기");
    await settle(1800);
    await untilSettled();
    // one look for each key, in order, and none of them is the server's answer or a blank
    expect(typed.looks()).toEqual([
      "",
      "오",
      "오늘",
      "오늘의",
      "오늘의 ",
      "오늘의 일",
      "오늘의 일기",
    ]);
    expect(typed.elements()).toHaveLength(1);
    expect(skeletons.looks()).toEqual(["0"]);
    expect(mockState().record.days.find((each) => each.day === today)?.diary).toBe("오늘의 일기");
  });
});

describe("a plan put in 언젠가", () => {
  test("the row is there at the press and is not gone while the server and the reads catch up", async () => {
    const { user } = await openApp("/someday");
    await screen.findByText("옷장 정리");
    // the launch's reads have landed and no group shows its waiting lines any more, not even as they fade out: the lines counted are the list's own, as a person sees it once it is read
    await untilReadsHaveLanded();
    await waitFor(() => expect(screen.queryAllByLabelText(m.common_loading())).toHaveLength(0));
    await user.type(await screen.findByRole("textbox", { name: m.someday_add() }), "새 언젠가 일");
    serverTakesTime(120);
    const row = watchPlace(withWords("li", "새 언젠가 일"));
    const lines = document.querySelectorAll("main li").length;
    const count = watchPlace(() => {
      const holder = document.createElement("i");
      holder.textContent = String(document.querySelectorAll("main li").length);
      return holder;
    });
    forgetSentRequests();
    await user.keyboard("{Enter}");
    await untilSettled();
    expect(row.looks()).toHaveLength(2);
    expect(row.looks()[0]).toBeNull();
    expect(row.elements()).toHaveLength(1);
    expect(count.looks()).toEqual([String(lines), String(lines + 1)]);
  });

  test("a plan sent to a day is gone from the list at the press and does not come back", async () => {
    const waiting = mockState().items.find((each) => each.title === "새 운동화 알아보기");
    if (waiting === undefined) throw new Error("the plan the test sends is not in the seed");
    const { user } = await openApp(`/someday/${waiting.id}`);
    await user.click(await screen.findByRole("button", { name: m.someday_promote() }));
    const slot = await screen.findByRole("button", {
      name: m.day_slot_place({ hour: `${m.time_pm()} 2시` }),
    });
    serverTakesTime(120);
    // the list's row (the hours beside it draw the plan as a block once it is put)
    const row = watchPlace(
      (): Element | null =>
        [...(document.querySelector("[data-slot=column-main]")?.querySelectorAll("li") ?? [])].find(
          (each) => (each.textContent ?? "").includes("새 운동화 알아보기"),
        ) ?? null,
    );
    forgetSentRequests();
    // a free place of the hours is pressed: today is the day it opens on
    await user.click(slot);
    await untilSettled();
    // the list is beside the page: its row is there at the press, goes at once, and does not come back
    expect(row.looks()).toHaveLength(2);
    expect(row.looks().at(-1)).toBeNull();
    expect(
      mockState().items.some(
        (each) => each.title === "새 운동화 알아보기" && each.placement.kind === "date",
      ),
    ).toBe(true);
  });
});

describe("a plan's title changed on its own page", () => {
  test("the row has the new title at its first frame on the day and keeps it", async () => {
    const { user } = await openApp(dayAddress);
    const day = await theDay();
    await user.click(
      await within(day).findByRole("button", { name: m.day_detail({ title: "방 정리" }) }),
    );
    const field = await screen.findByRole("textbox", { name: m.day_title_label() });
    await user.clear(field);
    await user.type(field, "방 대청소");
    serverTakesTime(120);
    const row = watchPlace(withWords("li", "대청소"));
    const old = watchPlace(withWords("li", "방 정리"));
    const skeletons = watchPlace(skeletonsDrawn);
    forgetSentRequests();
    await user.click(await screen.findByRole("button", { name: m.common_save() }));
    await untilSettled();
    expect(row.looks()).toHaveLength(2);
    expect(row.looks()[0]).toBeNull();
    expect(row.elements()).toHaveLength(1);
    // the old title is not on the day when the page is left
    expect(old.looks().at(-1)).toBeNull();
    expect(skeletons.looks()).toEqual(["0"]);
  });
});

describe("a screen opened", () => {
  test("the day's page, back from a page of its own, draws no skeleton for the routines and the face, which the device answers in a moment", async () => {
    const { user } = await openApp(dayAddress);
    const day = await theDay();
    await within(day).findByRole("textbox", { name: m.day_add() });
    await goTo(pageOfPlan());
    await screen.findByRole("textbox", { name: m.day_title_label() });
    const skeletons = watchPlace(skeletonsDrawn);
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await within(await theDay()).findByRole("textbox", { name: m.day_add() });
    await settle(400);
    expect(skeletons.looks()).toEqual(["0"]);
  });
});

describe("a write that waited on the device while the app was closed", () => {
  test("goes up as the app opens and never makes the status that says writes are not up", async () => {
    await deviceOf().outbox.add({
      key: "key-old",
      owner: "usr_seed001",
      operation: "days.line",
      input: { id: today, text: "닫혀 있던 동안의 줄", today },
      createdAt: Date.now() - 60_000,
    });
    serverTakesTime(120);
    const band = watchPlace(
      () =>
        [...document.querySelectorAll("[data-slot=status-slot] button")].find((button) =>
          (button.getAttribute("aria-label") ?? "").includes(m.sync_pending({ count: 1 })),
        ) ?? null,
    );
    await openApp("/settings");
    await waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 4000 });
    await settle(600);
    expect(band.looks()).toEqual([null]);
  });
});

describe("the small picture of a photo that has not gone up", () => {
  test("is not drawn, in the frame before the device has made its address, as a photo that cannot be opened", async () => {
    const { PhotoThumb } = await import("~/entities/day-record/ui/photo-thumb.tsx");
    // the first frame of the tile: what is drawn before any effect has run
    const { queryClient } = await import("~/app/query-client.ts");
    const first = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(PhotoThumb, { photoId: "pho_1", size: "fill", waiting: true }),
      ),
    );
    expect(first).not.toContain(m.record_photo_load_failed());
  });
});
