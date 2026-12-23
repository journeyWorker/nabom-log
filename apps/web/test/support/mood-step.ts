/**
 * The emotion step of today's look back in a real Chrome, and what a test holds in its page: for the tests of the big
 * face and of the name under it.
 */
import { m } from "~/shared/i18n/index.ts";
import type { Tab } from "./browser.ts";
import { todayIn, untilTrue, type DayLab } from "./day-lab.ts";

const PAGE = "[data-scroll-restoration-id=page]";

/** A face in the tile: its picture's address or its emoji, how strongly it is drawn, and its `img`'s own opacity. */
export type TileFace = readonly [string, number, number];
export type TileFrame = ReadonlyArray<TileFace>;
/** One press of another emotion: the face that stood before it, and the tile at each frame after it. */
export interface Press {
  readonly before: string;
  readonly frames: ReadonlyArray<TileFrame>;
}

/**
 * What a test holds in the page of the emotion step, as `window.tile`: when a picture's `decode` answers (`hold`,
 * `answer`) and the clock of the big face's deadline (`pass`), so that neither is raced against how fast the runner is.
 * `read` is the tile at this frame; `press` chooses the emotion at a place of the choice; `until` waits frame by frame
 * and gives up after 8s, leaving what is there to be asked about.
 */
const TILE_CONTROLS = `window.tile = (() => {
  const tile = () => document.querySelector("[data-slot=mood-tile]");
  /* each face in the tile, with how strongly it is drawn: the product of the opacities from it up to the tile */
  const read = () => [...tile().querySelector(".grid").children].map((face) => {
    const img = face.querySelector("img");
    let strength = 1;
    for (let node = img ?? face; node !== tile(); node = node.parentElement) strength *= Number(getComputedStyle(node).opacity);
    return [img?.getAttribute("src") ?? face.textContent, strength, img === null ? 1 : Number(getComputedStyle(img).opacity)];
  });
  /* the big face's deadline (500ms) runs on the test's clock */
  const due = new Map();
  let now = 0;
  let ids = 0;
  const { setTimeout: later, clearTimeout: drop } = window;
  window.setTimeout = (run, ms, ...rest) => {
    if (ms !== 500) return later(run, ms, ...rest);
    ids -= 1;
    due.set(ids, [now + ms, run]);
    return ids;
  };
  window.clearTimeout = (id) => { if (!due.delete(id)) drop(id); };
  const decode = HTMLImageElement.prototype.decode;
  const held = [];
  let holding = false;
  HTMLImageElement.prototype.decode = function () {
    if (!holding) return decode.call(this);
    const { promise, resolve } = Promise.withResolvers();
    held.push(() => resolve(decode.call(this)));
    return promise;
  };
  const radios = () => [...document.querySelectorAll(${JSON.stringify(`[aria-label="${m.record_mood_group()}"] [role=radio]`)})];
  const until = (condition) => {
    const { promise, resolve } = Promise.withResolvers();
    const started = performance.now();
    const ask = () => condition() || performance.now() - started > 8000 ? resolve() : requestAnimationFrame(ask);
    requestAnimationFrame(ask);
    return promise;
  };
  return {
    read,
    radios,
    until,
    frames: (count) => { let left = count; return until(() => (left -= 1) < 0); },
    press: (place) => radios()[place].click(),
    /* the places of the choice that are not the chosen one */
    others: () => radios().flatMap((radio, place) => radio.dataset.state === "checked" ? [] : [place]),
    checked: () => radios().findIndex((radio) => radio.dataset.state === "checked"),
    hold: (on) => { holding = on; },
    asked: () => held.length,
    answer: () => { for (const release of held.splice(0)) release(); },
    waits: () => due.size,
    pass: (ms) => {
      now += ms;
      for (const [id, [at, run]] of due) if (at <= now) { due.delete(id); run(); }
    },
  };
})()`;

/**
 * A write to the mock server's emotions as the app sends one, as an expression of the page: `path` (after
 * `/v1/emotions`) and `data` are expressions of the page too.
 */
export const writing = (today: string, path: string, data: string): string =>
  `fetch("/v1/emotions" + ${path}, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "01936af8-a123-7abc-8def-000000000001" }, body: JSON.stringify({ ...${data}, today: "${today}" }) }).then(async (response) => { if (!response.ok) throw new Error(await response.text()); })`;

/**
 * The emotion step of today's look back at 390×844, its big face drawn, with `TILE_CONTROLS` in the page: with motion as
 * usual (`never`), or with reduced motion asked for `before` the look back is opened or `while` the step is open.
 * `write` is run in the page of the day before the look back is opened.
 */
export const openMoodStep = async (
  lab: DayLab,
  asked: "never" | "before" | "while",
  write?: (today: string) => string,
): Promise<Tab> => {
  await lab.fresh();
  const tab = await lab.openWhen(
    "/day",
    390,
    844,
    "document.querySelector('[data-slot=face-slot]') !== null",
  );
  if (asked === "before") await tab.media({ reduceMotion: true });
  const today = await todayIn(tab);
  if (write !== undefined) await tab.evaluate(write(today));
  await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${today}/review`);
  const head = `document.querySelector("${PAGE} h1")?.textContent ?? ""`;
  await untilTrue(tab, `(${head}).includes(" · ")`, 90_000);
  const mood = ` · ${m.record_step_name_mood()} · `;
  // a day already written opens at its card: its face goes to the emotion step; a day with stickers begins before it
  if ((await tab.evaluate<string>(head)).includes(` · ${m.record_step_name_card()} · `))
    await tab.evaluate(
      `document.querySelector(${JSON.stringify(`${PAGE} [aria-label="${m.record_step_card()}"] button`)}).click()`,
    );
  else if (!(await tab.evaluate<string>(head)).includes(mood))
    await tab.evaluate(
      `[...document.querySelectorAll("button")].find((button) => button.textContent.trim() === ${JSON.stringify(m.record_next())}).click()`,
    );
  await untilTrue(tab, `(${head}).includes(${JSON.stringify(mood)})`);
  await untilTrue(
    tab,
    `(() => {
    const faces = document.querySelectorAll("[data-slot=mood-tile] img");
    const face = faces[0];
    return faces.length === 1 && face.naturalWidth > 0 && Number(getComputedStyle(face).opacity) > 0.99;
  })()`,
  );
  // the setting turned on while the step is open (C-28 of the design review of 2026.12.02-7, round 3)
  if (asked === "while") await tab.media({ reduceMotion: true });
  await tab.evaluate(TILE_CONTROLS);
  return tab;
};
