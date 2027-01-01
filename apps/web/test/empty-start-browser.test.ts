/**
 * What needs a layout of the card of a screen with nothing yet (`EmptyStart`), in a real Chrome over the mock server of an
 * account that has begun nothing (`?mock=empty`). It stands in a `Fade fit`, whose slot takes the height it measures and
 * cuts what is outside: the card is whole in it, with its room over and under it. jsdom has no layout:
 * `empty-start-dom.test.tsx` asks what the card says and does.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { openDayLab, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const CARD = (line: string): string =>
  `[...document.querySelectorAll("[data-slot=item]")].find((each) => each.textContent.includes(${JSON.stringify(line)}))`;

/** The room of the card's slot over and under the card, once the slot has been one height for 20 frames. */
const ROOM = (line: string): string => `(() => {
  const { promise, resolve } = Promise.withResolvers();
  let last = -1;
  let still = 0;
  const look = () => {
    const card = ${CARD(line)};
    const slot = card.closest("[data-fade-active]").parentElement.getBoundingClientRect();
    still = slot.height === last ? still + 1 : 0;
    last = slot.height;
    if (still < 20) return requestAnimationFrame(look);
    const box = card.getBoundingClientRect();
    resolve([Math.round(box.top - slot.top), Math.round(slot.bottom - box.bottom)]);
  };
  look();
  return promise;
})()`;

const roomOf = async (path: string, line: string): Promise<ReadonlyArray<number>> => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.openWhen(`${path}?mock=empty`, 390, 844, `${CARD(line)} !== undefined`);
  return tab.evaluate<ReadonlyArray<number>>(ROOM(line));
};

describe("app.empty.01: the card of the album of an account that has begun nothing", () => {
  test("app.empty.01: the card is whole in its place, 24px under the top of it and 24px over its foot", async () => {
    expect(await roomOf("/album", m.growth_album_empty())).toEqual([24, 24]);
  }, 120_000);
});

describe("app.empty.02: the card of the growth tab of an account that has begun nothing", () => {
  test("app.empty.02: the card stands at the top of its place, where a month's first card does, with 24px under it", async () => {
    expect(await roomOf("/growth", m.growth_empty())).toEqual([0, 24]);
  }, 120_000);
});
