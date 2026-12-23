/**
 * Round 3 of the design review of 2026.12.02-7, in a real Chrome over the mock server (`support/day-lab.ts`):
 *
 * - the form of one emotion closed by Esc, by its head's way back or by 나가기 gives the focus back to the row that
 *   opened it (J-10); jsdom does not drop the focus of what is taken out, so this is asked here;
 * - the look back opened by its address and closed gives the focus to the day's 돌아보기 (C-24), once only: the day come
 *   back to or reloaded keeps the focus where it is (review arch-7r3-01);
 * - with reduced motion the big face of the emotion step is the new one at the first frame, with no frame of an empty
 *   tile (C-23), also when the setting is turned on while the step is open (C-28);
 * - from 600px the form of one emotion over 감정 관리 darkens the window once: one scrim, over the dialog under it (C-25),
 *   and in the dark both frames have an edge (C-27).
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const theLab = (): DayLab => {
  if (lab === undefined) throw new Error("the lab did not start");
  return lab;
};

const PAGE = "[data-scroll-restoration-id=page]";
const ROW = "[data-slot=reorder-row] button:not([data-move])";
const FORM_OPEN = `document.querySelector("${PAGE} h1")?.textContent === ${JSON.stringify(m.record_emotion_form_edit())}`;
const FORM_GONE = `document.querySelector("${PAGE}") === null`;
const ASKING = `document.querySelector("[role=alertdialog]") !== null`;
/** The focus is on the first row of 감정 관리, the one that opened the form. */
const FOCUS_ON_ROW = `document.activeElement === document.querySelector("${ROW}")`;

const pressButton = (tab: Tab, name: string): Promise<unknown> =>
  tab.evaluate(
    `[...document.querySelectorAll("button")].find((button) => button.textContent.trim() === ${JSON.stringify(name)}).click()`,
  );

/** 감정 관리, its first row focused and opened with Enter. */
const openFormByKeyboard = async (width: number, height: number): Promise<Tab> => {
  await theLab().fresh();
  const tab = await theLab().openWhen(
    "/moods",
    width,
    height,
    "document.querySelectorAll('[data-slot=reorder-row]').length >= 8",
  );
  await tab.evaluate(`document.querySelector("${ROW}").focus()`);
  await tab.key("Enter");
  await untilTrue(tab, FORM_OPEN);
  // the form is drawn once its draft is read from the device
  await untilTrue(tab, `document.querySelector("${PAGE} input") !== null`);
  return tab;
};

describe("record.emotions.20: the form of one emotion gives the focus back to its row", () => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    test(`record.emotions.20: at ${width}×${height} Esc closes the form and the row that opened it has the focus`, async () => {
      const tab = await openFormByKeyboard(width, height);
      await tab.key("Escape");
      await untilTrue(tab, FORM_GONE);
      await untilTrue(tab, FOCUS_ON_ROW, 3_000);
    }, 120_000);

    test(`record.emotions.20: at ${width}×${height} the head's way back, asked and left with 나가기, gives the focus to the row`, async () => {
      const tab = await openFormByKeyboard(width, height);
      await tab.evaluate(
        `(() => { const field = document.querySelector("${PAGE} input"); field.focus(); field.setSelectionRange(field.value.length, field.value.length); })()`,
      );
      await tab.type("들");
      await tab.evaluate(
        `document.querySelector(${JSON.stringify(`${PAGE} button[aria-label="${m.common_back()}"]`)}).click()`,
      );
      await untilTrue(tab, ASKING);
      await pressButton(tab, m.common_leave_go());
      await untilTrue(tab, FORM_GONE);
      await untilTrue(tab, FOCUS_ON_ROW, 3_000);
    }, 120_000);
  }
});

/** The day of today at 1440, its look back opened by its address and closed with Esc. */
const closeLookBackOpenedByAddress = async (): Promise<Tab> => {
  await theLab().fresh();
  const tab = await theLab().openWhen(
    "/day",
    1440,
    900,
    "document.querySelector('[data-slot=face-slot]') !== null",
  );
  const today = await todayIn(tab);
  await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${today}/review`);
  await untilTrue(
    tab,
    `document.querySelector("${PAGE} h1")?.textContent.includes(" · ") === true`,
    90_000,
  );
  await tab.key("Escape");
  await untilTrue(tab, "!location.pathname.endsWith('/review')");
  return tab;
};

const FOCUS_ON_DOOR = "document.activeElement?.getAttribute('data-slot') === 'face-slot'";
/** Resolves after more frames than an opener is looked for (`opener-focus`, 60). */
const PAST_THE_LOOK =
  "new Promise((done) => { let left = 90; const next = () => (left -= 1) > 0 ? requestAnimationFrame(next) : done(true); requestAnimationFrame(next); })";

describe("app.review.15: the look back opened by its address gives the focus to the day's 돌아보기", () => {
  test("app.review.15: at 1440×900 the look back opened by /day/{today}/review and closed with Esc leaves the focus on 돌아보기", async () => {
    const tab = await closeLookBackOpenedByAddress();
    await untilTrue(tab, FOCUS_ON_DOOR, 3_000);
  }, 120_000);
});

describe("app.review.17: the focus is handed to 돌아보기 once", () => {
  test("app.review.17: at 1440×900 the day come back to from another tab, and the day reloaded, leave the focus where it is", async () => {
    const tab = await closeLookBackOpenedByAddress();
    await untilTrue(tab, FOCUS_ON_DOOR, 3_000);
    const day = await tab.evaluate<string>("location.pathname");
    // the focus is let go (nothing remembers 돌아보기 as the opener of the tab pressed), then the growth tab and back
    await tab.evaluate("document.activeElement.blur()");
    await tab.evaluate(`document.querySelector('nav a[href="/growth"]').click()`);
    await untilTrue(tab, "location.pathname === '/growth'");
    await tab.evaluate("history.back()");
    await untilTrue(
      tab,
      `location.pathname === ${JSON.stringify(day)} && document.querySelector('[data-slot=face-slot]') !== null`,
    );
    // an opener is looked for for 60 frames (`opener-focus`): past them, nothing gives 돌아보기 the focus
    await tab.evaluate(PAST_THE_LOOK);
    expect(await tab.evaluate<boolean>(FOCUS_ON_DOOR)).toBe(false);
    await tab.evaluate("location.reload()");
    await untilTrue(tab, "document.querySelector('[data-slot=face-slot]') !== null", 90_000);
    await tab.evaluate(PAST_THE_LOOK);
    expect(await tab.evaluate<boolean>(FOCUS_ON_DOOR)).toBe(false);
  }, 120_000);
});

/** A face in the tile: its picture's address or its emoji, how strongly it is drawn, and its `img`'s own opacity. */
type TileFace = readonly [string, number, number];
type TileFrame = ReadonlyArray<TileFace>;
/** One press of another emotion: the face that stood before it, and the tile at each frame after it. */
interface Press {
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
const writing = (today: string, path: string, data: string): string =>
  `fetch("/v1/emotions" + ${path}, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "01936af8-a123-7abc-8def-000000000001" }, body: JSON.stringify({ ...${data}, today: "${today}" }) }).then(async (response) => { if (!response.ok) throw new Error(await response.text()); })`;

/**
 * The emotion step of today's look back at 390×844, its big face drawn, with `TILE_CONTROLS` in the page: with motion as
 * usual (`never`), or with reduced motion asked for `before` the look back is opened or `while` the step is open.
 * `write` is run in the page of the day before the look back is opened.
 */
const openMoodStep = async (
  asked: "never" | "before" | "while",
  write?: (today: string) => string,
): Promise<Tab> => {
  await theLab().fresh();
  const tab = await theLab().openWhen(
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
    await pressButton(tab, m.record_next());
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

/**
 * Other emotions pressed on the emotion step. The first press has the new picture's `decode` answer only after a face
 * would long have left (a busy phone): the face before stays whole until the new picture is drawn, so the tile is not
 * left empty. The second runs the tile's fades at a tenth of their speed, so that a long frame still lands inside them:
 * the two faces cross. The third is a picture whose `decode` never answers: the face before stands until its time is up
 * and does not stay beside another emotion's name.
 */
const pressedFaceCrossfades = async (asked: "never" | "before" | "while"): Promise<void> => {
  const tab = await openMoodStep(asked);
  const [late, slowed, standing, unanswered] = await tab.evaluate<
    readonly [Press, Press, TileFrame, Press]
  >(`(async () => {
      const { read, until, press, others, hold, asked, answer, pass } = window.tile;
      /* another emotion pressed, \`meanwhile\`, and the tile at each frame until another face stands alone */
      const pressed = async (drawn, meanwhile) => {
        const before = read()[0][0];
        const frames = [];
        let done = false;
        press(others()[0]);
        const seen = until(() => {
          const faces = read();
          frames.push(faces);
          return done && faces.length === 1 && faces[0][0] !== before && (!drawn || faces[0][1] > 0.99);
        });
        await meanwhile();
        done = true;
        await seen;
        return { before, frames };
      };
      hold(true);
      const late = await pressed(true, async () => {
        await until(() => asked() > 0);
        // longer than any face takes to leave; a slower runner only waits longer
        const from = performance.now();
        await until(() => performance.now() - from > 400);
        answer();
      });
      hold(false);
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const animation = animate.apply(this, args);
        if (document.querySelector("[data-slot=mood-tile]").contains(this)) animation.playbackRate = 0.1;
        return animation;
      };
      const slowed = await pressed(true, async () => {});
      Element.prototype.animate = animate;
      hold(true);
      let standing = [];
      const unanswered = await pressed(false, async () => {
        await until(() => asked() > 0 && window.tile.waits() > 0);
        standing = read();
        pass(500);
      });
      return [late, slowed, standing, unanswered];
    })()`);
  const leftEarly = late.frames.filter(
    (frame) =>
      !frame.some(([src, strength, own]) => (src === late.before ? strength > 0.99 : own > 0.99)),
  );
  expect(leftEarly.slice(0, 6), "the face before left while the new picture was not drawn").toEqual(
    [],
  );
  expect(
    slowed.frames.some(
      (frame) =>
        frame.length === 2 && frame.every(([, strength]) => strength > 0 && strength < 0.99),
    ),
    JSON.stringify({ before: slowed.before, first: slowed.frames.slice(0, 12) }),
  ).toBe(true);
  for (const { before, frames } of [late, slowed]) {
    expect(frames.at(-1)).toHaveLength(1);
    const [src, strength] = frames.at(-1)?.[0] ?? ["", 0];
    expect(src).not.toBe(before);
    expect(strength).toBeGreaterThan(0.99);
  }
  expect(standing.map(([src]) => src)).toContain(unanswered.before);
  expect(unanswered.frames.at(-1)).toHaveLength(1);
  expect(unanswered.frames.at(-1)?.[0]?.[0]).not.toBe(unanswered.before);
};

describe("app.review.24: with motion as usual the face before stays until the new one is drawn", () => {
  test(
    "app.review.24: at 390×844 another emotion fades in as the previous face fades out, the tile never empty",
    () => pressedFaceCrossfades("never"),
    120_000,
  );
});

describe("app.review.16: with reduced motion the big face crossfades in place", () => {
  test(
    "app.review.16: at 390×844 another emotion fades in as the previous face fades out",
    () => pressedFaceCrossfades("before"),
    120_000,
  );
});

describe("app.review.18: reduced motion turned on while the emotion step is open is followed at once", () => {
  test(
    "app.review.18: at 390×844 a preference change applies the reduced fade to the next emotion",
    () => pressedFaceCrossfades("while"),
    120_000,
  );
});

describe("the big face of the emotion step: what the face before waits for", () => {
  test("its time runs from when the wait began, however fast the slow ones are pressed past", async () => {
    const tab = await openMoodStep("never");
    const seen = await tab.evaluate<{
      before: string;
      next: string;
      faces: TileFrame;
    }>(`(async () => {
      const { read, until, frames, press, others, hold, pass, waits } = window.tile;
      const before = read()[0][0];
      const [b, c] = others();
      hold(true);
      press(b);
      await until(() => waits() > 0);
      pass(300);
      const known = read().map(([src]) => src);
      press(c);
      const added = () => read().find(([src]) => !known.includes(src));
      await until(() => added() !== undefined);
      const next = added()[0];
      await frames(3);
      pass(300);
      await until(() => read().length === 1);
      return { before, next, faces: read() };
    })()`);
    expect(seen.faces.map(([src]) => src)).toEqual([seen.next]);
    expect(seen.next).not.toBe(seen.before);
  }, 120_000);

  test("pressed back to the face that stands, the ones waited for do not take its place", async () => {
    const tab = await openMoodStep("never");
    const seen = await tab.evaluate<{
      before: string;
      faces: TileFrame;
      waits: number;
    }>(`(async () => {
      const { read, until, frames, press, others, checked, hold, asked, answer, waits } = window.tile;
      const before = read()[0][0];
      const a = checked();
      const [b, c] = others();
      hold(true);
      press(b);
      await until(() => asked() > 0);
      press(c);
      await frames(3);
      press(a);
      await frames(3);
      answer();
      await until(() => read().length === 1 && read()[0][1] > 0.99);
      await frames(20);
      return { before, faces: read(), waits: waits() };
    })()`);
    expect(seen.faces).toEqual([[seen.before, 1, 1]]);
    expect(seen.waits).toBe(0);
  }, 120_000);

  test("an emoji has no picture to wait for and takes the place at once", async () => {
    const tab = await openMoodStep("never", (today) =>
      writing(
        today,
        '""',
        "{ id: 'emo_01936af8-a123-7abc-8def-000000000002', name: '새싹', emoji: '🌿' }",
      ),
    );
    const faces = await tab.evaluate<TileFrame>(`(async () => {
      const { read, until, press, radios, hold } = window.tile;
      hold(true);
      press(radios().length - 1);
      await until(() => read().length === 1 && read()[0][0] === "🌿" && read()[0][1] > 0.99);
      return read();
    })()`);
    expect(faces.map(([name]) => name)).toEqual(["🌿"]);
    expect(faces[0]?.[1]).toBeGreaterThan(0.99);
  }, 120_000);

  test("with the emotion that stood gone from the list, the next is not held back and is waited behind in turn", async () => {
    const tab = await openMoodStep("never");
    const today = await todayIn(tab);
    const seen = await tab.evaluate<{
      gone: string;
      faces: ReadonlyArray<readonly [string, number]>;
      waited: TileFrame;
      after: TileFrame;
    }>(
      `(async () => {
      const { read, until, press, others, radios, hold, asked, answer } = window.tile;
      const place = others()[0];
      press(place);
      await until(() => read().length === 1 && read()[0][1] > 0.99 && radios()[place].dataset.state === "checked");
      const gone = read()[0][0];
      const count = radios().length;
      hold(true);
      /* another device puts that emotion away, and the app reads the list again as it is looked at once more */
      const listed = await (await fetch("/v1/emotions?sort=order")).json();
      const shown = listed.data.items.filter((emotion) => !emotion.hidden && !emotion.deleted);
      await ${writing(today, '"/" + shown[place].id + "/hide"', "{}")};
      const now = Date.now;
      Date.now = () => now() + 60_000;
      window.dispatchEvent(new Event("visibilitychange"));
      await until(() => radios().length === count - 1);
      /* the face's own box: its picture is not answered for, so what is asked is that nothing holds it unseen */
      const boxes = () => [...document.querySelector("[data-slot=mood-tile] .grid").children];
      await until(() => boxes().length === 1 && Number(getComputedStyle(boxes()[0]).opacity) > 0.99);
      const faces = boxes().map((face) => [face.querySelector("img").getAttribute("src"), Number(getComputedStyle(face).opacity)]);
      /* the face that took its place stands for the next one as any other does */
      answer();
      await until(() => read()[0][1] > 0.99);
      press(others()[0]);
      await until(() => asked() > 0);
      const from = performance.now();
      await until(() => performance.now() - from > 400);
      const waited = read();
      answer();
      await until(() => read().length === 1 && read()[0][1] > 0.99);
      return { gone, faces, waited, after: read() };
    })()`,
    );
    expect(seen.faces).toHaveLength(1);
    expect(seen.faces[0]?.[0]).not.toBe(seen.gone);
    expect(seen.faces[0]?.[1]).toBeGreaterThan(0.99);
    const stood = seen.faces[0]?.[0];
    expect(seen.waited.map(([src]) => src)).toContain(stood);
    expect(seen.waited.find(([src]) => src === stood)?.[1]).toBeGreaterThan(0.99);
    expect(seen.after.map(([src]) => src)).not.toContain(stood);
  }, 120_000);

  test("a picture that cannot be opened takes the place at once", async () => {
    const tab = await openMoodStep("never");
    const seen = await tab.evaluate<{ faces: TileFrame; waits: number }>(`(async () => {
      const { read, until, press, others, hold, waits } = window.tile;
      /* no \`decode\` answers and the deadline is not passed: only the failure can move the face before */
      hold(true);
      /* the next face's picture is sent to an address that has none, as its element is added */
      new MutationObserver((records) => {
        for (const { addedNodes } of records)
          for (const node of addedNodes) node.querySelector?.("img")?.setAttribute("src", "/no-such-picture.webp");
      }).observe(document.querySelector("[data-slot=mood-tile] .grid"), { childList: true });
      press(others()[0]);
      await until(() => read().length === 1 && read()[0][0] === "/no-such-picture.webp");
      return { faces: read(), waits: waits() };
    })()`);
    expect(seen.faces.map(([src]) => src)).toEqual(["/no-such-picture.webp"]);
    expect(seen.waits).toBe(0);
  }, 120_000);
});

describe("app.layout.21: in the dark the frames of the dialogs have an edge", () => {
  test("app.layout.21: at 1440×900 dark the dialog of 감정 관리 under the scrim and the form over it are each edged with the border role", async () => {
    const tab = await openFormByKeyboard(1440, 900);
    await tab.media({ dark: true });
    await untilTrue(tab, `document.documentElement.classList.contains("dark")`);
    const seen = await tab.evaluate<{ border: string; under: string; over: string }>(`(() => {
      const probe = document.createElement("div");
      probe.style.color = "var(--border)";
      document.body.append(probe);
      const border = getComputedStyle(probe).color;
      probe.remove();
      /* the frame of a dialog: the nearest box from its main up that is drawn with a shadow */
      const frame = (main) => {
        for (let node = main; node !== null; node = node.parentElement)
          if (getComputedStyle(node).boxShadow !== "none") return getComputedStyle(node).boxShadow;
        return "none";
      };
      return { border, under: frame(document.querySelector("main:not(${PAGE} main)")), over: frame(document.querySelector("${PAGE} main")) };
    })()`);
    // a ring of 1px in the border role, around each frame
    for (const shadow of [seen.under, seen.over])
      expect(shadow).toContain(`${seen.border} 0px 0px 0px 1px`);
  }, 120_000);
});

describe("app.layout.20: one scrim under the form over 감정 관리", () => {
  test("app.layout.20: at 1440×900 the form of one emotion over the dialog of 감정 관리 has one scrim, over the dialog under it", async () => {
    const tab = await openFormByKeyboard(1440, 900);
    await untilTrue(tab, `!document.documentElement.matches(":active-view-transition")`);
    const seen = await tab.evaluate<{ scrims: number; underCovered: boolean }>(`(() => {
      const probe = document.createElement("div");
      probe.style.background = "var(--stage-overlay)";
      document.body.append(probe);
      const scrim = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const scrims = [...document.querySelectorAll("body *")].filter((each) => getComputedStyle(each).backgroundColor === scrim);
      /* a point of 감정 관리's dialog that the form's dialog does not cover: what is drawn there is the scrim, over the dialog */
      const form = document.querySelector("${PAGE} main, ${PAGE} > *").getBoundingClientRect();
      const under = document.querySelector("main:not(${PAGE} main)").getBoundingClientRect();
      const y = Math.max(under.top + 4, form.bottom + 4) < under.bottom ? Math.max(under.top + 4, form.bottom + 4) : under.top + 4;
      const top = document.elementFromPoint(under.left + 4, y);
      return { scrims: scrims.length, underCovered: scrims.includes(top) };
    })()`);
    expect(seen.scrims).toBe(1);
    expect(seen.underCovered).toBe(true);
  }, 120_000);
});
