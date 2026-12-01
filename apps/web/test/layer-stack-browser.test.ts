/**
 * The layers of the app over the router's browser history, in a real Chrome (`layers-lab.ts`): a layer over a layer,
 * a choice that opens a question as its sheet closes, a screen-wide layer, the scene of a done day, a time sheet, a
 * toast over a sheet, a page left from its sheet, a reload over two layers, the app drawn again with a layer open, a
 * question whose act opens another screen, a sheet closed under its question, and a question that keeps itself open.
 * The back is the browser's own: it skips what Chrome's back button skips (`app.back.28`).
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { untilTrue } from "./support/day-lab.ts";
import { openLayersLab, type LayersLab } from "./support/layers-lab.ts";
import { LAYERS, pause, placeOf, press, QUESTION, SHEET } from "./support/back-steps.ts";
import type { Tab } from "./support/browser.ts";

let lab: LayersLab | undefined;
beforeAll(async () => {
  lab = await openLayersLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

/** The probe's `/layers`, pressed from its first screen: the entry before it is the first screen. */
const layers = async (): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.open();
  await untilTrue(tab, `document.querySelector("[data-screen=home]") !== null`);
  await press(tab, "층들");
  await untilTrue(tab, `document.querySelector("[data-screen=layers]") !== null`);
  await pause(300);
  return tab;
};

const openOne = async (tab: Tab, name: string, standing: string): Promise<void> => {
  await press(tab, name);
  await untilTrue(tab, standing);
  await pause(400);
};

/** The browser's back, and the layers have settled: `until` holds and nothing moves for a while after it. */
const back = async (tab: Tab, until: string): Promise<void> => {
  await tab.back();
  await untilTrue(tab, until);
  await pause(600);
};

describe("app.back.05: 모든 층이 뒤로가기에 Esc처럼 닫힌다", () => {
  test("app.back.05: 화면을 덮는 층, 해냄 장면, 고르는 시트는 뒤로가기에 Esc처럼 닫히고 고르던 값은 버려지며 토스트의 되돌리기는 시트를 닫지 않는다", async () => {
    const tab = await layers();
    const start = await tab.entries();

    await openOne(tab, "사진", `${LAYERS} === 1`);
    expect((await tab.entries()).index).toBe(start.index + 1);
    await back(tab, `${LAYERS} === 0`);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });

    await openOne(tab, "해냄", `document.querySelector("[data-slot=done-scene]") !== null`);
    await back(tab, `document.querySelector("[data-slot=done-scene]") === null`);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });

    await openOne(tab, "시각", `${SHEET} !== null`);
    await back(tab, `${LAYERS} === 0`);
    expect(await tab.evaluate<string>(`document.querySelector("[data-time]").textContent`)).toBe(
      "09:00",
    );

    await openOne(tab, "시트", `${SHEET} !== null`);
    await press(tab, "내일");
    await press(tab, "되돌리기");
    await pause(400);
    expect(await tab.evaluate<string>(`document.querySelector("[data-undone]").textContent`)).toBe(
      "1",
    );
    expect(await tab.evaluate<number>(LAYERS)).toBe(1);
    await back(tab, `${LAYERS} === 0`);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    expect((await tab.entries()).index).toBe(start.index);
  }, 90_000);
});

describe("app.back.08: 층 위의 층은 위에서부터 하나씩 닫힌다", () => {
  test("app.back.08: 시트 위의 확인 창은 뒤로가기마다 맨 위 층부터 하나씩 닫히고 세 번째 뒤로가기가 앞 화면이다", async () => {
    const tab = await layers();
    const start = await tab.entries();
    await openOne(tab, "시트", `${SHEET} !== null`);
    await openOne(tab, "확인 창", `${QUESTION} !== null`);
    expect((await tab.entries()).index).toBe(start.index + 2);
    await back(tab, `${QUESTION} === null`);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 1 });
    await back(tab, `${LAYERS} === 0`);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    await back(tab, `location.pathname === "/"`);
    expect(await placeOf(tab)).toEqual({ path: "/", layers: 0 });
  }, 90_000);
});

describe("app.back.09: 닫히며 열린 층은 닫힌 층의 자리를 잇는다", () => {
  test("app.back.09: 시트에서 고른 직후 다른 층이 열리면 뒤로가기 한 번이 그 층만 닫고 한 번 더가 앞 화면이며 헛도는 뒤로가기가 없다", async () => {
    const tab = await layers();
    const start = await tab.entries();
    await openOne(tab, "시트", `${SHEET} !== null`);
    await press(tab, "고르기");
    await untilTrue(tab, `${QUESTION} !== null && ${SHEET} === null`);
    await pause(600);
    expect((await tab.entries()).index).toBe(start.index + 1);
    await back(tab, `${LAYERS} === 0`);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    await back(tab, `location.pathname === "/"`);
    expect(await placeOf(tab)).toEqual({ path: "/", layers: 0 });
  }, 90_000);
});

describe("app.back.11: 시트에서 페이지를 떠나면 시트의 항목이 남지 않는다", () => {
  test("app.back.11: 시트 안의 단추가 시트를 닫으며 페이지를 떠나면 한 번의 이동으로 앞 화면에 가고 시트의 항목이 남지 않는다", async () => {
    const tab = await layers();
    const start = await tab.entries();
    await press(tab, "페이지");
    await untilTrue(tab, `location.pathname === "/page"`);
    await pause(400);
    await openOne(tab, "매월 반복", `${SHEET} !== null`);
    await press(tab, "만들기");
    await untilTrue(tab, `location.pathname === "/layers"`);
    await pause(800);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    expect((await tab.entries()).index).toBe(start.index);
    await back(tab, `location.pathname === "/"`);
    expect(await placeOf(tab)).toEqual({ path: "/", layers: 0 });
  }, 90_000);
});

describe("app.back.13: 겹친 층에서 새로 고쳐도 한 번에 원래 화면이다", () => {
  test("app.back.13: 시트 위 확인 창이 열린 채 새로 고쳐도 두 항목을 한 번에 지나 뒤로가기 한 번이 앞 화면으로 간다", async () => {
    const tab = await layers();
    const start = await tab.entries();
    await openOne(tab, "시트", `${SHEET} !== null`);
    await openOne(tab, "확인 창", `${QUESTION} !== null`);
    await tab.reload();
    await untilTrue(tab, `document.querySelector("[data-screen=layers]") !== null`);
    await pause(800);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    expect((await tab.entries()).index).toBe(start.index);
    await back(tab, `location.pathname === "/"`);
    expect(await placeOf(tab)).toEqual({ path: "/", layers: 0 });
  }, 90_000);
});

describe("app.back.17: 다른 줄로 가는 나가기는 그 줄에 도착한다", () => {
  test("app.back.17: 쓰던 화면에서 다른 탭이나 다른 줄을 눌러 확인 창이 열린 뒤 나가기를 누르면 그 탭이나 줄의 화면에 도착한다 (다른 줄)", async () => {
    const tab = await layers();
    await press(tab, "쓰기");
    await untilTrue(
      tab,
      `location.pathname === "/write" && document.querySelector("input") !== null`,
    );
    await pause(400);
    const page = await tab.entries();
    await press(tab, "제목");
    await tab.type("산책");
    await pause(300);
    await press(tab, "다른 줄");
    await untilTrue(tab, `${QUESTION} !== null`);
    await pause(400);
    expect(await placeOf(tab)).toEqual({ path: "/write", layers: 1 });
    // the row was pressed: the question has its entry, as a layer has
    expect((await tab.entries()).index).toBe(page.index + 1);
    await tab.back();
    await untilTrue(tab, `${QUESTION} === null`);
    await pause(600);
    expect(await placeOf(tab)).toEqual({ path: "/write", layers: 0 });
    expect((await tab.entries()).index).toBe(page.index);
    await press(tab, "다른 줄");
    await untilTrue(tab, `${QUESTION} !== null`);
    await pause(400);
    await press(tab, "나가기");
    await untilTrue(tab, `location.pathname === "/page"`);
    await pause(600);
    expect(await placeOf(tab)).toEqual({ path: "/page", layers: 0 });
    // the row's page took the question's entry: it is the one entry after the page, with none after it
    const after = await tab.entries();
    expect(after.index).toBe(page.index + 1);
    expect(after.urls.length).toBe(after.index + 1);
  }, 90_000);
});

describe("app.back.20: 다시 그린 앱은 남은 층의 항목을 지나고 층을 막지 않는다", () => {
  test("app.back.20: 층이 열린 채 앱이 같은 기록 위에 다시 그려지면 남은 층의 항목을 지나 원래 화면에 서고 그 뒤에 연 층도 항목이 있으며 뒤로가기에 닫힌다", async () => {
    const tab = await layers();
    const start = await tab.entries();
    await openOne(tab, "시트", `${SHEET} !== null`);
    expect((await tab.entries()).index).toBe(start.index + 1);
    await press(tab, "다시 그리기");
    await untilTrue(
      tab,
      `document.querySelector("[data-screen=layers]") !== null && ${LAYERS} === 0`,
    );
    await pause(800);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    expect((await tab.entries()).index).toBe(start.index);
    await openOne(tab, "시트", `${SHEET} !== null`);
    expect((await tab.entries()).index).toBe(start.index + 1);
    await back(tab, `${LAYERS} === 0`);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    expect((await tab.entries()).index).toBe(start.index);
  }, 90_000);
});

describe("app.back.21: 층에서 바로 간 화면 뒤에 층의 항목이 남지 않는다", () => {
  test("app.back.21: 확인 창을 닫지 않고 그 단추로 다른 화면을 열면 그 화면이 확인 창의 항목을 이어받고 뒤로가기 한 번이 확인 창 없는 앞 화면이다", async () => {
    const tab = await layers();
    const start = await tab.entries();
    await openOne(tab, "떠나는 확인 창", `${QUESTION} !== null`);
    expect((await tab.entries()).index).toBe(start.index + 1);
    await press(tab, "보내기");
    await untilTrue(tab, `location.pathname === "/page" && ${QUESTION} === null`);
    await pause(800);
    const after = await tab.entries();
    expect(after.index).toBe(start.index + 1);
    expect(after.urls.length).toBe(after.index + 1);
    await back(tab, `location.pathname === "/layers"`);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    expect((await tab.entries()).index).toBe(start.index);
  }, 90_000);
});

describe("app.back.22: 해냄 장면은 한 번만 떠난다", () => {
  test("app.back.22: 해냄 장면이 사라지는 동안의 두 번째 누름, Esc 뒤의 누름, 단추 뒤의 뒤로가기는 장면을 한 번만 닫고 고른 길 하나만 간다", async () => {
    const tab = await layers();
    const start = await tab.entries();
    const SCENE = `document.querySelector("[data-slot=done-scene]")`;
    const COUNTS = `document.querySelector("[data-scene]").textContent`;

    await openOne(tab, "해냄", `${SCENE} !== null`);
    await press(tab, "돌아보기");
    await press(tab, "나중에");
    await untilTrue(tab, `${SCENE} === null`);
    await pause(600);
    expect(await tab.evaluate<string>(COUNTS)).toBe("1 0");
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    expect((await tab.entries()).index).toBe(start.index);

    await openOne(tab, "해냄", `${SCENE} !== null`);
    await tab.key("Escape");
    await press(tab, "돌아보기");
    await untilTrue(tab, `${SCENE} === null`);
    await pause(600);
    expect(await tab.evaluate<string>(COUNTS)).toBe("1 1");
    expect((await tab.entries()).index).toBe(start.index);

    await openOne(tab, "해냄", `${SCENE} !== null`);
    await press(tab, "나중에");
    await tab.back();
    await untilTrue(tab, `${SCENE} === null`);
    await pause(600);
    expect(await tab.evaluate<string>(COUNTS)).toBe("1 2");
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    expect((await tab.entries()).index).toBe(start.index);
  }, 90_000);
});

describe("app.back.23: 나가기는 한 번만 막기를 지난다", () => {
  test("app.back.23: 같은 쓰기 화면이 남는 옆 줄로 나가기를 한 뒤 다시 적던 것이 있으면 다음 옆 줄도 나가기 확인 창을 연다", async () => {
    const tab = await layers();
    await press(tab, "줄");
    await untilTrue(
      tab,
      `location.pathname === "/rows/1" && document.querySelector("input") !== null`,
    );
    await pause(400);
    await press(tab, "제목");
    await tab.type("산책");
    await pause(300);
    await press(tab, "옆 줄");
    await untilTrue(tab, `${QUESTION} !== null`);
    await pause(400);
    await press(tab, "나가기");
    await untilTrue(tab, `location.pathname === "/rows/2" && ${QUESTION} === null`);
    await pause(600);
    // the page stayed drawn with what was typed: leaving it again asks again
    expect(await tab.evaluate<string>(`document.querySelector("input").value`)).toBe("산책");
    await press(tab, "옆 줄");
    await pause(800);
    expect(await placeOf(tab)).toEqual({ path: "/rows/2", layers: 1 });
    expect(await tab.evaluate<boolean>(`${QUESTION} !== null`)).toBe(true);
  }, 90_000);
});

describe("app.back.24: 아래 층만 닫히면 위 층은 열린 채 항목 하나를 지킨다", () => {
  test("app.back.24: 시트 위의 확인 창이 시트만 닫으면 확인 창은 열려 있고 항목이 하나이며 뒤로가기 한 번이 확인 창을 닫고 원래 기록 위치다", async () => {
    const tab = await layers();
    const start = await tab.entries();
    await openOne(tab, "시트", `${SHEET} !== null`);
    await openOne(tab, "확인 창", `${QUESTION} !== null`);
    expect((await tab.entries()).index).toBe(start.index + 2);
    await press(tab, "시트 닫기");
    await untilTrue(tab, `${SHEET} === null`);
    await pause(800);
    expect(await tab.evaluate<boolean>(`${QUESTION} !== null`)).toBe(true);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 1 });
    expect((await tab.entries()).index).toBe(start.index + 1);
    await back(tab, `${QUESTION} === null`);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    expect((await tab.entries()).index).toBe(start.index);
  }, 90_000);
});

describe("app.back.25: 닫히지 않는 층은 뒤로가기 뒤에도 항목이 있다", () => {
  test("app.back.25: 보내는 동안 닫히지 않는 확인 창에서 뒤로가기를 누르면 확인 창과 그 항목이 그대로이고 확인 창이 끝난 뒤 기록 위치는 처음과 같다", async () => {
    const tab = await layers();
    const start = await tab.entries();
    await openOne(tab, "기다리는 확인 창", `${QUESTION} !== null`);
    expect((await tab.entries()).index).toBe(start.index + 1);
    await press(tab, "보내기");
    await pause(300);
    await tab.back();
    await pause(1000);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 1 });
    expect((await tab.entries()).index).toBe(start.index + 1);
    await press(tab, "끝내기");
    await untilTrue(tab, `${QUESTION} === null`);
    await pause(800);
    expect(await placeOf(tab)).toEqual({ path: "/layers", layers: 0 });
    expect((await tab.entries()).index).toBe(start.index);
  }, 90_000);
});

describe("app.back.28: 시험의 뒤로가기는 Chrome의 뒤로 단추다", () => {
  test("app.back.28: 누름 없이 항목을 올린 화면에서 브라우저의 뒤로는 그 문서의 항목을 모두 건너뛰고 앞 페이지로 간다", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.open();
    await untilTrue(tab, `document.querySelector("[data-screen=home]") !== null`);
    // an entry the page adds with no press: Chrome's back skips every entry of the page (its history manipulation intervention)
    await tab.evaluate(`history.pushState(history.state, "", "/elsewhere")`);
    expect((await tab.entries()).index).toBe(2);
    await tab.back();
    await untilTrue(tab, `location.href === "about:blank"`);
    expect((await tab.entries()).index).toBe(0);
  }, 90_000);
});
