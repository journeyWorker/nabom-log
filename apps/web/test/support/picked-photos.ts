/**
 * What the browser tests of picked photos do in a page and read of it: a file chooser that answers, files that are held
 * on their way, and where the boxes of the page stand.
 */
import type { Tab } from "./browser.ts";
import { untilTrue } from "./day-lab.ts";

/** What a file chooser gets when a person picks a file the browser cannot open (bytes that are no picture). */
export const pickUnreadable = (selector: string) =>
  `(() => { const input = document.querySelector(${JSON.stringify(selector)}); const picked = new DataTransfer(); picked.items.add(new File([new Uint8Array(3000).map((_, at) => at % 251)], "a.heic", { type: "image/heic" })); input.files = picked.files; input.dispatchEvent(new Event("change", { bubbles: true })); })()`;

/** A file chooser's answer with `count` good pictures. */
export const pickGood = (selector: string, count = 1) => `(async () => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#469855";
  ctx.fillRect(0, 0, 192, 192);
  const bytes = await (await fetch(canvas.toDataURL("image/jpeg"))).blob();
  const picked = new DataTransfer();
  for (let at = 0; at < ${count}; at += 1)
    picked.items.add(new File([bytes], "photo.jpg", { type: "image/jpeg" }));
  const input = document.querySelector(${JSON.stringify(selector)});
  input.files = picked.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
})()`;

/** Holds the files being sent until `nabomSend()`: a photo stays `올리는 중` meanwhile. */
export const HOLD_UPLOADS = `(() => { const send = XMLHttpRequest.prototype.send; const { promise, resolve } = Promise.withResolvers(); XMLHttpRequest.prototype.send = function (body) { promise.then(() => send.call(this, body)); }; window.nabomSend = () => { XMLHttpRequest.prototype.send = send; resolve(); }; })()`;
/** What the mock server does from here on (`mocks/scenario.ts`). */
export const serverDoes = (scenario: "default" | "offline" | "reject") =>
  `localStorage.setItem("nabom.mock.scenario", "${scenario}")`;
export const BACK_ONLINE = 'window.dispatchEvent(new Event("online"))';

/** Where each of `selector` begins on the page, and how tall it is. */
export const boxes = (tab: Tab, selector: string) =>
  tab.evaluate<ReadonlyArray<readonly [number, number]>>(
    `[...document.querySelectorAll(${JSON.stringify(selector)})].map((each) => { const box = each.getBoundingClientRect(); return [box.top + scrollY, box.height]; })`,
  );

/** Where each of `selector` stands once none of them has moved for ten frames. */
export const atRest = async (tab: Tab, selector: string) => {
  await tab.evaluate(`(async () => {
    let last;
    for (let same = 0; same < 10; ) {
      await new Promise(requestAnimationFrame);
      const now = JSON.stringify([...document.querySelectorAll(${JSON.stringify(selector)})].map((each) => each.getBoundingClientRect()));
      same = now === last ? same + 1 : 0;
      last = now;
    }
  })()`);
  return boxes(tab, selector);
};

/** Resolves once what `found` (a JavaScript expression) holds says `words` and its fades are over. */
export const untilSays = (tab: Tab, found: string, words: string) =>
  untilTrue(
    tab,
    `${found}.textContent.includes(${JSON.stringify(words)}) && ${found}.querySelectorAll('[data-fade-leaving]').length === 0`,
  );
