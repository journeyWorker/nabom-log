// @vitest-environment jsdom
/**
 * A write is drawn once, at the press, and stays as drawn until the server has it and the screen has read it back: the
 * flush, the reads that follow it and the writes that let go of the rows must not draw it away and draw it again. The
 * server takes 120ms for every answer here, so the flush and the reads happen while the screen is watched.
 */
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
  untilSettled,
  useApp,
  waitFor,
  waitingWrites,
  within,
  theDay,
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
  /** What the place of the mark shows: the dotted place, a sticker a person can see, a sticker still at nothing, or nothing. */
  const mark = (button: Element): string => {
    const place = button.querySelector("span.grid");
    if (place === null) return "no place";
    if (place.querySelector("svg circle[stroke-dasharray]") !== null) return "dotted place";
    /* the burst's own pieces fade to nothing on purpose (review ds-base C-411): they are not the sticker */
    const faded = [...place.querySelectorAll<HTMLElement>("span")].some(
      (each) => each.closest("[data-slot=burst]") === null && each.style.opacity === "0",
    );
    if (faded) return "sticker not yet seen";
    return place.children.length === 0 ? "empty" : "sticker";
  };

  test("is never empty and never a sticker not yet seen: the dotted place goes when the sticker is there to be seen", async () => {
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
    expect(place.looks()).toEqual(["dotted place", "sticker"]);
  });
});

describe("a plan added on its own page", () => {
  // 120ms: the server has the plan before the day is back; 400ms: it is still on the device when the day is back
  test.each([120, 400])(
    "with a server that takes %ims the day it returns to draws the new row at its first frame and keeps it",
    async (delay) => {
      const { user } = await openApp(dayAddress);
      const day = await theDay();
      await within(day).findByText("방 정리");
      await user.click(within(day).getByRole("button", { name: m.day_details() }));
      await user.type(await screen.findByRole("textbox", { name: m.day_title_label() }), "새 일정");
      serverTakesTime(delay);
      const row = watchPlace(withWords("li", "새 일정"));
      // the list of the day, counted: a first frame without the new row is a count of 9 before the 10
      const rows = watchPlace(
        () => document.querySelector("section[aria-label] ul"),
        (list) => String(list.children.length),
      );
      const skeletons = watchPlace(skeletonsDrawn);
      forgetSentRequests();
      await user.click(screen.getByRole("button", { name: m.common_save() }));
      await untilSettled();
      // not there on the form, then there once and for good: the row and the list
      expect(row.looks()).toHaveLength(2);
      expect(row.looks()[0]).toBeNull();
      expect(row.elements()).toHaveLength(1);
      expect(rows.looks()).toEqual([null, "7"]);
      expect(skeletons.looks()).toEqual(["0"]);
      expect(mockState().items.some((item) => item.title === "새 일정")).toBe(true);
    },
  );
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
    expect(row.looks()).toHaveLength(2);
    expect(row.looks()[0]).toBeNull();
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

describe("a day's emotion chosen", () => {
  test("the chosen face changes once at the press", async () => {
    const { user } = await openApp(dayAddress);
    const day = await theDay();
    await user.click(await within(day).findByRole("button", { name: m.record_change() }));
    const faces = await within(day).findByRole("radiogroup", { name: m.record_mood_group() });
    const target = within(faces).getAllByRole("radio")[0] as HTMLElement;
    serverTakesTime(120);
    const chosen = watchPlace(() => {
      const section = withWords("section", m.record_section_mood())();
      return section?.querySelector("span.font-bold.text-primary-text") ?? null;
    });
    forgetSentRequests();
    await user.click(target);
    await untilSettled();
    expect(chosen.looks()).toHaveLength(2);
    expect(chosen.elements().length).toBeLessThanOrEqual(2);
  });
});

describe("the diary typed on the day's page", () => {
  test("the field holds what was typed from the first key to the end, through the save and the reads after it", async () => {
    const { user } = await openApp(dayAddress);
    const day = await theDay();
    const field = await within(day).findByRole("textbox", { name: m.record_diary_label() });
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
    await user.click(screen.getByRole("button", { name: m.someday_add() }));
    await user.type(await screen.findByRole("textbox"), "새 언젠가 일");
    serverTakesTime(120);
    const row = watchPlace(withWords("li", "새 언젠가 일"));
    const count = watchPlace(() => {
      const holder = document.createElement("i");
      holder.textContent = String(document.querySelectorAll("main li").length);
      return holder;
    });
    forgetSentRequests();
    await user.click(screen.getByRole("button", { name: m.common_add() }));
    await untilSettled();
    expect(row.looks()).toHaveLength(2);
    expect(row.looks()[0]).toBeNull();
    expect(row.elements()).toHaveLength(1);
    expect(count.looks()).toEqual(["4", "5"]);
  });

  test("a plan sent to a day is gone from the list at the press and does not come back", async () => {
    const waiting = mockState().items.find((each) => each.title === "새 운동화 알아보기");
    if (waiting === undefined) throw new Error("the plan the test sends is not in the seed");
    const { user } = await openApp(`/someday/${waiting.id}`);
    await user.click(await screen.findByRole("button", { name: m.someday_promote() }));
    const sheet = await screen.findByRole("dialog");
    serverTakesTime(120);
    const row = watchPlace(withWords("li", "새 운동화 알아보기"));
    forgetSentRequests();
    // the picker opens on this month: today is a day it takes
    const [, month, day] = today.split("-").map(Number);
    await user.click(
      within(sheet).getByRole("button", { name: new RegExp(`^${month}월 ${day}일 `) }),
    );
    await untilSettled();
    expect(row.looks()).toEqual([null]);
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
    // the old title is never on the day after the page is left
    expect(old.looks()).toEqual([null]);
    expect(skeletons.looks()).toEqual(["0"]);
  });
});

describe("a screen opened", () => {
  test("the day's page, back from a page of its own, draws no skeleton for the diary and the line, which the device answers in a moment", async () => {
    const { user } = await openApp(dayAddress);
    const day = await theDay();
    await within(day).findByRole("textbox", { name: m.record_diary_label() });
    await user.click(within(day).getByRole("button", { name: m.day_details() }));
    await screen.findByRole("textbox", { name: m.day_title_label() });
    const skeletons = watchPlace(skeletonsDrawn);
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await within(await theDay()).findByRole("textbox", {
      name: m.record_diary_label(),
    });
    await settle(400);
    expect(skeletons.looks()).toEqual(["0"]);
  });

  test("the page of a new plan draws its form with no skeleton before it", async () => {
    const skeletons = watchPlace(skeletonsDrawn);
    await openApp(`/day/${today}/new`);
    await screen.findByRole("textbox", { name: m.day_title_label() });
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
    const first = renderToStaticMarkup(
      createElement(PhotoThumb, { photoId: "pho_1", size: "fill", file: new Blob(["x"]) }),
    );
    expect(first).not.toContain(m.record_photo_load_failed());
  });
});
