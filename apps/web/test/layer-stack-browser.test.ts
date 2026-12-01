/**
 * The layers of the app over the router's browser history, in a real Chrome (`layers-lab.ts`): a layer over a layer,
 * a choice that opens a question as its sheet closes, a screen-wide layer, the scene of a done day, a time sheet, a
 * toast over a sheet, a page left from its sheet, and a reload over two layers. The back is the browser's own.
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
