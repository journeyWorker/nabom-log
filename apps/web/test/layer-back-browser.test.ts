/**
 * The back of the browser and of the phone over an open layer, in a real Chrome over the app with its mock server
 * (`day-lab.ts`): a sheet, a question or a page that asks before it is left. The back is the browser's own, as its
 * button and the phone's back key go (past the entries Chrome skips), not a script of the page, and the tab's own list
 * of entries is read to say where the person is. jsdom has no history of its own to ask.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import type { Tab } from "./support/browser.ts";
import {
  LAYERS,
  pause,
  placeOf,
  press,
  PRESSABLE,
  pressAt,
  QUESTION,
  SHEET,
} from "./support/back-steps.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
// Previous scenarios' live tabs share the draft store and keep running in the background.
afterEach(async () => {
  await lab?.closeTabs();
});
afterAll(async () => {
  await lab?.quit();
});

const needLab = (): DayLab => {
  if (lab === undefined) throw new Error("the lab did not start");
  return lab;
};

/** The app at `path` in a tab of its own, once its screen and its tabs are drawn and the page has come to rest. */
const openApp = async (path: string, width = 412): Promise<Tab> => {
  const tab = await needLab().openWhen(
    path,
    width,
    915,
    "document.querySelector('main:not([aria-busy])') !== null && document.querySelector('nav:not([inert])') !== null",
  );
  await untilTrue(tab, `!document.documentElement.matches(":active-view-transition")`);
  return tab;
};

/** The day, then the 할 일 tab pressed: a screen with one screen before it. */
const someday = async (width = 412): Promise<Tab> => {
  const tab = await openApp("/day", width);
  await press(tab, "할 일");
  await untilTrue(
    tab,
    `location.pathname === "/someday" && ${PRESSABLE("다가오는 날 모두 보기")} !== undefined`,
  );
  await pause(400);
  return tab;
};

/** 할 일's `다가오는 날 모두 보기`, up. */
const openUpcoming = async (tab: Tab): Promise<void> => {
  await press(tab, "다가오는 날 모두 보기");
  await untilTrue(tab, `${SHEET} !== null`);
  await pause(400);
};

/** 할 일 opened by its address, an event written on its line: the page that writes it, with words typed on it. */
const writing = async (width = 412): Promise<Tab> => {
  const tab = await openApp("/someday", width);
  await press(tab, "이벤트 추가");
  await tab.type("산책");
  await tab.key("Enter");
  await untilTrue(tab, `location.pathname === "/someday/write/event"`);
  await untilTrue(
    tab,
    `document.querySelector("[data-scroll-restoration-id=page] input") !== null`,
  );
  await pause(400);
  await pressAt(tab, `document.querySelector("[data-scroll-restoration-id=page] input")`);
  await tab.type("길");
  await pause(400);
  return tab;
};

describe("app.back.01: 뒤로가기는 열린 시트 하나만 닫는다", () => {
  test("app.back.01: 할 일 탭의 다가오는 날 모두 보기 시트에서 뒤로가기를 누르면 시트만 닫히고 할 일 탭과 기록 위치가 그대로이며 포커스는 연 줄로 돌아온다", async () => {
    const tab = await someday();
    const before = await tab.entries();
    await openUpcoming(tab);
    await tab.back();
    await untilTrue(tab, `${LAYERS} === 0`);
    await pause(600);
    expect(await placeOf(tab)).toEqual({ path: "/someday", layers: 0 });
    expect((await tab.entries()).index).toBe(before.index);
    expect(await tab.evaluate<string>(`document.activeElement?.textContent?.trim() ?? ""`)).toBe(
      "다가오는 날 모두 보기",
    );
  }, 90_000);
});

describe("app.back.02: 미루기 시트의 뒤로가기는 앱을 닫지 않는다", () => {
  test("app.back.02: 하루 줄을 밀어 연 미루기 시트에서 뒤로가기를 누르면 시트만 닫히고 앱이 닫히지 않는다", async () => {
    // the day is the first screen the tab opened: before it is only the tab's empty page, where a back that leaves goes
    const tab = await openApp("/day");
    const before = await tab.entries();
    const row = `document.querySelector('[data-slot=list-rows] > [data-name="방 정리"]')`;
    await untilTrue(tab, `${row} !== null`);
    await tab.evaluate(`${row}.scrollIntoView({ block: "center", behavior: "instant" })`);
    const point = `(() => { const r = ${row}.getBoundingClientRect(); return { x: r.x + r.width * 0.7, y: r.y + r.height / 2 }; })()`;
    await untilTrue(
      tab,
      `(() => { const { x, y } = ${point}; return ${row}.contains(document.elementFromPoint(x, y)); })()`,
    );
    const { x, y } = await tab.evaluate<{ x: number; y: number }>(point);
    await tab.touch("touchStart", x, y);
    for (let step = 1; step <= 8; step += 1) await tab.touch("touchMove", x - step * 25, y);
    await tab.touch("touchEnd", x - 200, y);
    await untilTrue(tab, `${SHEET} !== null`);
    expect(await tab.evaluate<string>(`${SHEET}?.textContent ?? ""`)).toContain("미루");
    await tab.back();
    await untilTrue(tab, `${LAYERS} === 0`);
    await pause(600);
    expect(await tab.evaluate<string>(`location.href`)).toContain("/day");
    expect((await tab.entries()).index).toBe(before.index);
  }, 90_000);
});

describe("app.back.03: 확인 창의 뒤로가기는 취소다", () => {
  test("app.back.03: 할 일의 버리기 확인 창에서 뒤로가기는 취소와 같아서 일이 버려지지 않고 그 일의 화면이 남는다", async () => {
    const tab = await openApp("/someday");
    await pressAt(
      tab,
      `[...document.querySelectorAll("a, button, [role=button]")].find((each) => each.getClientRects().length > 0 && (each.textContent ?? "").includes("옷장 정리"))`,
    );
    await untilTrue(
      tab,
      `location.pathname !== "/someday" && ${PRESSABLE("버리기")} !== undefined`,
    );
    await pause(600);
    const page = await tab.evaluate<string>(`location.pathname`);
    const before = await tab.entries();
    await press(tab, "버리기");
    await untilTrue(tab, `${QUESTION} !== null`);
    await pause(300);
    await tab.back();
    await untilTrue(tab, `${LAYERS} === 0`);
    await pause(600);
    expect(await placeOf(tab)).toEqual({ path: page, layers: 0 });
    expect((await tab.entries()).index).toBe(before.index);
    expect(await tab.evaluate<boolean>(`${PRESSABLE("버리기")} !== undefined`)).toBe(true);
  }, 90_000);
});

describe("app.back.04: 층이 없을 때의 뒤로가기는 화면을 떠난다", () => {
  test("app.back.04: 층이 없는 화면의 뒤로가기는 지금처럼 앞 화면으로 간다", async () => {
    const tab = await someday();
    await tab.back();
    await untilTrue(tab, `location.pathname === "/day"`);
    expect(await placeOf(tab)).toEqual({ path: "/day", layers: 0 });
  }, 90_000);
});

describe("app.back.06: 다른 길로 닫은 시트는 기록을 남기지 않는다", () => {
  test("app.back.06: Esc나 바깥 누르기로 시트를 닫은 뒤 뒤로가기 한 번이 앞 화면으로 가고 앞으로가기는 시트를 열지 않는다", async () => {
    const tab = await someday();
    const before = await tab.entries();
    await openUpcoming(tab);
    await tab.key("Escape");
    await untilTrue(tab, `${LAYERS} === 0`);
    await pause(400);
    expect((await tab.entries()).index).toBe(before.index);
    await openUpcoming(tab);
    // the scrim, above the sheet
    await tab.click(200, 40);
    await untilTrue(tab, `${LAYERS} === 0`);
    await pause(400);
    expect((await tab.entries()).index).toBe(before.index);
    await tab.back();
    await untilTrue(tab, `location.pathname === "/day"`);
    await pause(400);
    await tab.forward();
    await untilTrue(tab, `location.pathname === "/someday"`);
    await pause(800);
    expect(await placeOf(tab)).toEqual({ path: "/someday", layers: 0 });
  }, 90_000);
});

describe("app.back.07: 층의 기록은 화면을 바꾸지 않는다", () => {
  test("app.back.07: 시트를 여닫아도 주소와 스크롤이 그대로이고 서버 읽기가 늘지 않으며 닫힌 층의 항목에 앞으로가기로 닿으면 아무것도 열리지 않는다", async () => {
    const tab = await someday();
    const SCROLLS = `[...document.querySelectorAll("*")].filter((each) => each.scrollTop > 0).map((each) => each.tagName + ":" + each.scrollTop).concat([String(document.scrollingElement.scrollTop)]).join(",")`;
    const READS = `performance.getEntriesByType("resource").filter((entry) => entry.name.includes("/v1/")).length`;
    const before = await tab.evaluate<string>(SCROLLS);
    const reads = await tab.evaluate<number>(READS);
    const entries = await tab.entries();
    await openUpcoming(tab);
    await tab.back();
    await untilTrue(tab, `${LAYERS} === 0`);
    await pause(800);
    expect(await tab.evaluate<string>(SCROLLS)).toBe(before);
    expect(await tab.evaluate<number>(READS)).toBe(reads);
    expect(await placeOf(tab)).toEqual({ path: "/someday", layers: 0 });
    // the entry the sheet had is ahead now: forward reaches it, and nothing opens
    const after = await tab.entries();
    if (after.urls.length > after.index + 1) {
      await tab.forward();
      await pause(800);
      expect(await placeOf(tab)).toEqual({ path: "/someday", layers: 0 });
      expect((await tab.entries()).index).toBe(entries.index);
    }
  }, 90_000);
});

describe("app.back.10: 시트에서 간 화면의 뒤로가기는 시트 없는 앞 화면이다", () => {
  test("app.back.10: 다가오는 날 시트에서 날을 누르면 그 날의 하루가 열리고 뒤로가기 한 번이 시트 없는 캘린더로 간다", async () => {
    const tab = await openApp("/day");
    await press(tab, "캘린더");
    await untilTrue(tab, `location.pathname === "/calendar"`);
    const upcoming = `[...document.querySelectorAll("button")].find((each) => !each.closest("[inert]") && (each.getAttribute("aria-label") ?? "").startsWith("다가오는 날"))`;
    const transition = `document.getAnimations().filter((each) => each.effect?.pseudoElement?.startsWith("::view-transition"))`;
    // Hold the fade near its end, so a real pointer press goes to the arriving page while it is visible but still transitioning.
    await untilTrue(
      tab,
      `(() => {
        if (${upcoming} === undefined) return false;
        const animations = ${transition};
        if (animations.length === 0) return false;
        for (const animation of animations) {
          animation.pause();
          animation.currentTime = animation.effect.getComputedTiming().endTime * 0.85;
        }
        return true;
      })()`,
    );
    const calendar = await tab.entries();
    try {
      await pressAt(tab, upcoming);
      await untilTrue(tab, `${SHEET} !== null`);
    } finally {
      await tab.evaluate(`(${transition}).forEach((animation) => animation.finish())`);
    }
    await pause(400);
    await pressAt(tab, `${SHEET}.querySelector("button[aria-haspopup], li button, [role=button]")`);
    await untilTrue(tab, `location.pathname.startsWith("/day/")`);
    await pause(800);
    expect((await tab.entries()).index).toBe(calendar.index + 1);
    await tab.back();
    await untilTrue(tab, `location.pathname === "/calendar"`);
    await pause(800);
    expect(await tab.evaluate<number>(LAYERS)).toBe(0);
    expect((await tab.entries()).index).toBe(calendar.index);
  }, 90_000);
});

describe("app.back.12: 새로 고치면 층은 닫혀 있다", () => {
  test("app.back.12: 시트를 연 채 새로 고치면 시트가 없고 뒤로가기 한 번이 앞 화면으로 간다", async () => {
    const tab = await someday();
    await openUpcoming(tab);
    // a slow phone (and CI's runner): the screen that is still there until the reload is committed is not the new one
    await tab.throttleCpu(4);
    try {
      await tab.reload();
      await untilTrue(
        tab,
        `location.pathname === "/someday" && ${PRESSABLE("다가오는 날 모두 보기")} !== undefined`,
      );
      await pause(1000);
      expect(await tab.evaluate<number>(LAYERS)).toBe(0);
      await tab.back();
      await untilTrue(
        tab,
        `location.pathname === "/day" && document.querySelector('main') !== null`,
      );
      await pause(600);
      expect(await placeOf(tab)).toEqual({ path: "/day", layers: 0 });
    } finally {
      await tab.throttleCpu(1);
    }
  }, 90_000);
});

describe("app.back.14: 쓰던 화면의 뒤로가기는 묻고 기록은 그 화면에 남는다", () => {
  test("app.back.14: 적던 일정 쓰기 화면의 뒤로가기는 나가기 확인 창을 열고 기록 위치와 주소가 그대로이며 한 번 더 누르면 창만 닫히고 글이 남는다", async () => {
    const tab = await writing();
    const before = await tab.entries();
    const index = await tab.evaluate<number>(`history.state.__TSR_index`);
    await tab.back();
    await untilTrue(tab, `${QUESTION} !== null`);
    await pause(600);
    expect(await tab.evaluate<string>(`${QUESTION}.textContent`)).toContain(
      "저장하지 않고 나갈까요?",
    );
    expect(await tab.evaluate<string>(`location.pathname`)).toBe("/someday/write/event");
    expect((await tab.entries()).index).toBe(before.index);
    expect(await tab.evaluate<number>(`history.state.__TSR_index`)).toBe(index);
    await tab.back();
    await untilTrue(tab, `${LAYERS} === 0`);
    await pause(600);
    expect(await tab.evaluate<string>(`location.pathname`)).toBe("/someday/write/event");
    expect(
      await tab.evaluate<string>(
        `document.querySelector("[data-scroll-restoration-id=page] input").value`,
      ),
    ).toBe("산책길");
  }, 90_000);
});

describe("app.back.15: 첫 화면 다음의 쓰던 화면에서도 앱은 닫히지 않는다", () => {
  test("app.back.15: 앱 첫 화면 바로 다음의 쓰던 화면에서 뒤로가기를 두 번 눌러도 앱이 닫히지 않는다", async () => {
    const tab = await writing();
    const before = await tab.entries();
    await tab.back();
    await untilTrue(tab, `${QUESTION} !== null`);
    await pause(600);
    await tab.back();
    await pause(1200);
    expect(await tab.evaluate<string>(`location.href`)).toContain("/someday/write/event");
    expect((await tab.entries()).index).toBe(before.index);
  }, 90_000);
});

describe("app.back.31: 두 번이 한꺼번에 닿아도 적던 글은 남는다", () => {
  test("app.back.31: 앱 첫 화면 바로 다음의 쓰던 화면에 뒤로가 거의 한꺼번에 두 번 닿아도 적던 글은 기기에 남아 그 화면을 다시 열면 그대로다", async () => {
    // QA 2026.12.02-2 P1-1: the second back comes before the page has put the history back after the first (the
    // router's block answers a back by stepping forward again, a step the browser drops for the second back). On the
    // phone, before the app's first entry there is nothing and the app closes; the words are the page's draft
    const tab = await writing();
    await tab.backTwice();
    await pause(1500);
    // the app closes, as it does on the phone
    await tab.close();
    const again = await needLab().openWhen(
      "/someday/write/event",
      412,
      915,
      `document.querySelector("[data-scroll-restoration-id=page] input") !== null`,
    );
    await pause(600);
    expect(
      await again.evaluate<string>(
        `document.querySelector("[data-scroll-restoration-id=page] input").value`,
      ),
    ).toBe("산책길");
    expect(await again.evaluate<string>(`document.body.textContent ?? ""`)).toContain(
      "이전에 쓰던 내용이에요",
    );
  }, 90_000);
});

describe("app.back.16: 나가기는 앞 화면에 한 번에 간다", () => {
  test("app.back.16: 뒤로가기 다음 나가기와 머리의 뒤로 다음 나가기는 앞 화면에 한 번에 간다", async () => {
    const tab = await writing();
    const first = (await tab.entries()).index - 1;
    await tab.back();
    await untilTrue(tab, `${QUESTION} !== null`);
    await pause(400);
    await press(tab, "나가기");
    await untilTrue(tab, `location.pathname === "/someday"`);
    await pause(800);
    expect(await placeOf(tab)).toEqual({ path: "/someday", layers: 0 });
    expect((await tab.entries()).index).toBe(first);

    // again, by the head's way back: the draft opens the page on what was typed
    await press(tab, "이벤트 추가");
    await tab.type("산책");
    await tab.key("Enter");
    await untilTrue(tab, `location.pathname === "/someday/write/event"`);
    await pause(600);
    await pressAt(tab, `document.querySelector("[data-scroll-restoration-id=page] input")`);
    await tab.type("길");
    await pause(400);
    await press(tab, "뒤로");
    await untilTrue(tab, `${QUESTION} !== null`);
    await pause(400);
    await press(tab, "나가기");
    await untilTrue(tab, `location.pathname === "/someday"`);
    await pause(800);
    expect(await placeOf(tab)).toEqual({ path: "/someday", layers: 0 });
    expect((await tab.entries()).index).toBe(first);
  }, 90_000);
});

describe("app.back.17: 나가기는 사람이 가던 곳으로 간다", () => {
  test("app.back.17: 쓰던 화면에서 다른 탭이나 다른 줄을 눌러 확인 창이 열린 뒤 나가기를 누르면 그 탭이나 줄의 화면에 도착한다", async () => {
    // from 600px the side navigation stands beside the page and is pressed while it is there
    const tab = await writing(1024);
    const page = await tab.entries();
    await press(tab, "캘린더");
    await untilTrue(tab, `${QUESTION} !== null`);
    await pause(400);
    expect(await tab.evaluate<string>(`location.pathname`)).toBe("/someday/write/event");
    await press(tab, "나가기");
    await untilTrue(tab, `location.pathname === "/calendar"`);
    await pause(600);
    expect(await tab.evaluate<number>(LAYERS)).toBe(0);
    // the tab is the one entry after the page, with none left after it
    const after = await tab.entries();
    expect(after.index).toBe(page.index + 1);
    expect(after.urls.length).toBe(after.index + 1);
  }, 90_000);
});

describe("app.back.19: 탭을 눌러 연 확인 창은 누른 층이라 항목이 있다", () => {
  test("app.back.19: 쓰기 주소로 바로 연 넓은 화면에서 탭을 눌러 연 나가기 확인 창은 뒤로가기에 창만 닫히고 앱이 닫히지 않으며 다시 탭과 나가기는 그 탭에 한 항목으로 도착한다", async () => {
    // the page is the first screen of the tab: before it is only the tab's empty page, where a back that leaves goes
    const tab = await openApp("/someday/write/event?title=%EC%82%B0%EC%B1%85", 1024);
    await untilTrue(
      tab,
      `document.querySelector("[data-scroll-restoration-id=page] input") !== null`,
    );
    await pause(400);
    await pressAt(tab, `document.querySelector("[data-scroll-restoration-id=page] input")`);
    await tab.type("길");
    await pause(400);
    const page = await tab.entries();
    await press(tab, "캘린더");
    await untilTrue(tab, `${QUESTION} !== null`);
    await pause(400);
    expect((await tab.entries()).index).toBe(page.index + 1);
    await tab.back();
    await untilTrue(tab, `${LAYERS} === 0`);
    await pause(600);
    expect(await tab.evaluate<string>(`location.href`)).toContain("/someday/write/event");
    expect((await tab.entries()).index).toBe(page.index);
    expect(
      await tab.evaluate<string>(
        `document.querySelector("[data-scroll-restoration-id=page] input").value`,
      ),
    ).toBe("산책길");
    await press(tab, "캘린더");
    await untilTrue(tab, `${QUESTION} !== null`);
    await pause(400);
    await press(tab, "나가기");
    await untilTrue(tab, `location.pathname === "/calendar"`);
    await pause(600);
    expect(await tab.evaluate<number>(LAYERS)).toBe(0);
    const after = await tab.entries();
    expect(after.index).toBe(page.index + 1);
    expect(after.urls.length).toBe(after.index + 1);
  }, 90_000);
});

describe("app.back.18: 작은 창의 시트도 뒤로가기에 닫힌다", () => {
  test("app.back.18: 600px 이상에서 작은 창으로 선 시트도 브라우저의 뒤로가 시트만 닫는다", async () => {
    const tab = await someday(1024);
    const before = await tab.entries();
    await openUpcoming(tab);
    await tab.back();
    await untilTrue(tab, `${LAYERS} === 0`);
    await pause(600);
    expect(await placeOf(tab)).toEqual({ path: "/someday", layers: 0 });
    expect((await tab.entries()).index).toBe(before.index);
  }, 90_000);
});
