/**
 * The evening question and the soft keyboard, in a real Chrome over the mock server (QA5 P1-2): the person who writes a
 * line of the day in the evening presses its writing line, the keyboard comes up and takes most of the window; the
 * question (`오늘 하루 어땠어요?`) neither covers the line nor leaves the list no room. What a desktop Chrome cannot say is
 * the keyboard itself: it is a window made lower at the same width with the focus in the field (`support/evening.ts`).
 * And the question's words do not move when its picture comes (J-5 of the motion review).
 */
import { readFileSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { openEvening, raiseKeyboard } from "./support/evening.ts";
import { boxOf, centre, keep, rest, wait } from "./support/list-order.ts";
import type { Tab } from "./support/browser.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const WRITE = `document.querySelector("[data-slot=day-list] input")`;
/** What the soft keyboard of the QA phones leaves of the window: 805 → 462, 866 → 523. */
const KEYBOARD = 343;

/** The writing line at the end of the day, pressed as a finger presses it. */
const pressWrite = async (tab: Tab): Promise<void> => {
  await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 100000`);
  await rest(tab);
  const at = await centre(tab, WRITE, false);
  await tab.click(at.x, at.y);
  await untilTrue(tab, `document.activeElement === ${WRITE}`);
};

/** What a person sees of the writing line: what is at its middle, the room the list has, and whether the line is all in it. */
const seen = (tab: Tab) =>
  tab.evaluate<{ onTop: boolean; room: number; inside: boolean }>(
    `(() => { const field = ${WRITE}; const at = field.getBoundingClientRect(); const room = document.querySelector("[data-slot=day-scroll]").getBoundingClientRect(); const top = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2); return { onTop: top === field, room: room.height, inside: at.top >= room.top && at.bottom <= room.bottom }; })()`,
  );

/** The question is there to be read: it has a box, it is all in the window, and nothing of it is faded. */
const asking = (tab: Tab) =>
  tab.evaluate<boolean>(
    `(() => { const card = document.querySelector("[data-slot=evening-ask]"); if (card === null) return false; const box = card.getBoundingClientRect(); let opacity = 1; for (let each = card; each !== null; each = each.parentElement) opacity *= Number.parseFloat(getComputedStyle(each).opacity); return box.height > 0 && box.bottom <= window.innerHeight && opacity === 1; })()`,
  );

const KINDS = [
  ["float", 384, 805],
  ["float", 411, 866],
  ["inline", 384, 805],
] as const;

describe("the evening question and the keyboard", () => {
  for (const [way, width, height] of KINDS) {
    test(`schedule.evening-ask.keyboard.${way}.${width}: (QA5 P1-2) with the question ${way === "float" ? "floating" : "above the list"} at ${width}x${height}, the writing line pressed and the keyboard up is not under the question and the list has room, and the question is back when the keyboard goes`, async () => {
      const tab = await openEvening(lab!, width, height, way);
      await pressWrite(tab);
      await raiseKeyboard(tab, width, height, KEYBOARD);
      await wait(600);
      await rest(tab);
      await keep(tab, `day-evening-${way}-${width}-keyboard`);
      const up = await seen(tab);
      expect(up.onTop).toBe(true);
      expect(up.room).toBeGreaterThan(0);
      expect(up.inside).toBe(true);
      /* the tabs are down while the keyboard is up, so the list has what they would take */
      expect(
        await tab.evaluate<boolean>(`document.querySelector("nav[data-hidden]") !== null`),
      ).toBe(true);
      /* the keyboard goes: the window is its height again */
      await tab.viewport(width, height);
      await wait(600);
      await keep(tab, `day-evening-${way}-${width}-keyboard-gone`);
      expect(await asking(tab)).toBe(true);
      expect(
        await tab.evaluate<boolean>(`document.querySelector("nav[data-hidden]") === null`),
      ).toBe(true);
      /* the question is one row (C-10): the picture, the sentence, 돌아보기 and × side by side */
      const card = await boxOf(
        tab,
        `document.querySelector("[data-slot=evening-ask] [data-slot=alert]")`,
      );
      expect(card!.bottom - card!.top).toBeLessThanOrEqual(72);
      await tab.close();
    }, 120_000);
  }
});

const PICTURE = `document.querySelector("[data-slot=evening-ask] img")`;
/** Where the question's words start, from the window's left edge. */
const WORDS_LEFT = `[...document.querySelector("[data-slot=evening-ask]").querySelectorAll("*")].find((each) => each.childElementCount === 0 && each.textContent === ${JSON.stringify(m.day_evening_ask())}).getBoundingClientRect().left`;

describe("the evening question's picture", () => {
  test("J-5: the words of the question stand, while its picture is waited for, where they stand once it has come", async () => {
    /* a server of the test's own, which gives the picture when the test says so */
    const held: Array<ServerResponse> = [];
    const server = createServer((_, response) => void held.push(response));
    const listening = Promise.withResolvers<void>();
    server.listen(0, "127.0.0.1", listening.resolve);
    await listening.promise;
    const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/wave.webp`;
    try {
      const tab = await openEvening(lab!, 390, 844, "float");
      // from the next opening the picture of the question is asked of that server, both ways React names it: the attribute,
      // and the property it sets again once the picture is in the page
      await tab.beforeLoad(
        `{
          const asked = (value) => String(value).includes("ttottungi-wave") ? ${JSON.stringify(address)} : value;
          const set = Element.prototype.setAttribute;
          Element.prototype.setAttribute = function (name, value) { set.call(this, name, name === "src" && this instanceof HTMLImageElement ? asked(value) : value); };
          const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
          Object.defineProperty(HTMLImageElement.prototype, "src", { ...src, set(value) { src.set.call(this, asked(value)); } });
        }`,
      );
      await tab.goto(await tab.evaluate<string>("location.href"));
      await untilTrue(tab, `${PICTURE}.src === ${JSON.stringify(address)}`);
      await vi.waitFor(() => expect(held.length).toBeGreaterThan(0), 10_000);
      expect(await tab.evaluate(`${PICTURE}.complete`)).toBe(false);
      const waiting = await tab.evaluate<number>(WORDS_LEFT);

      const picture = readFileSync(
        new URL("../src/shared/brand/characters/ttottungi-wave.webp", import.meta.url),
      );
      for (const response of held) {
        response.writeHead(200, { "content-type": "image/webp", "cache-control": "no-store" });
        response.end(picture);
      }
      await untilTrue(tab, `${PICTURE}.complete && ${PICTURE}.naturalWidth > 0`);
      expect(await tab.evaluate(WORDS_LEFT)).toBe(waiting);
      await tab.close();
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }, 180_000);
});
