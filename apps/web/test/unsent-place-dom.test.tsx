// @vitest-environment jsdom
/**
 * What the day's sections say while their writes cannot go (`아직 올리지 못했어요`) is said in a place the page already
 * has (`shared/outbox/unsent.tsx`, `UnsentMark`): an empty status in the head of the section, or in the row of its add
 * button, that takes no height of its own. A line that came and went under the content would move it; the height itself
 * is measured in a browser (the same page offline with a write waiting and online after it went: the sections start at
 * the same places), which a test without layout cannot do. Here: the element that says it is still in the page, empty,
 * when the words go.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import {
  cutConnection,
  goOffline,
  openApp,
  restoreConnection,
  screen,
  useApp,
  waitFor,
  waitUntilSaved,
  within,
  theDay,
  goTo,
} from "./support/dom.tsx";
import { addPlan, seenThenCutOff } from "./support/flows.tsx";
import { toReviewStep } from "./support/review.ts";
import { daysOpenAsTimetable } from "./support/day-world.ts";

useApp();
daysOpenAsTimetable();

const today = todayOf();

describe("app.offline.25: where the sections say their writes have not gone", () => {
  test("app.offline.25: the schedule and the emotion say it in places the page had, which are still there, empty, when the writes have gone", async () => {
    await seenThenCutOff("방 정리");
    const { user } = await openApp(`/day/${today}`);
    const day = await theDay();
    await within(day).findByText("방 정리");

    await addPlan(user, "오프라인으로 적은 일정");
    const page = await theDay();
    // the schedule says it in the place the day has for it
    const scheduleSaid = await within(page).findAllByText(m.record_unsent());
    expect(scheduleSaid).toHaveLength(1);
    // the line is written in the look back, and says it there, in one place
    await goTo(`/day/${today}/review`);
    await toReviewStep(user, "line");
    await user.type(await screen.findByRole("textbox", { name: m.record_line_label() }), "오늘");
    const said = [...scheduleSaid, ...(await screen.findAllByText(m.record_unsent()))];
    expect(said.length).toBeGreaterThanOrEqual(2);
    expect(said.every((mark) => mark.closest("[role=status]") !== null)).toBe(true);

    // the writes go: the words go, the places stay
    restoreConnection();
    await waitFor(() => expect(screen.queryAllByText(m.record_unsent())).toHaveLength(0), {
      timeout: 8000,
    });
    for (const mark of said) {
      expect(mark.isConnected).toBe(true);
      expect(mark.textContent).toBe("");
    }
  }, 25_000);

  test("app.offline.25: the head of 사진 & 일기 says it in the place it has, which is still there, empty, when the photo that was taken off has gone", async () => {
    // a day with photos, read with a connection and kept by the device
    const photoDay = addDays(today, -4);
    // the photos are in the day's look back
    const path = `/day/${photoDay}/review`;
    const first = await openApp(path);
    await toReviewStep(first.user, "diary");
    await screen.findByRole("button", { name: m.record_photo_open({ n: 1 }) });
    await waitUntilSaved("pho_");
    cutConnection();

    const { user } = await openApp(path);
    await toReviewStep(user, "diary");
    await user.click(await screen.findByRole("button", { name: m.record_photo_open({ n: 1 }) }));
    await user.click(await screen.findByRole("button", { name: m.record_photo_detach() }));
    const [said] = await screen.findAllByText(m.record_unsent());
    expect(said?.getAttribute("role")).toBe("status");

    restoreConnection();
    await waitFor(() => expect(screen.queryAllByText(m.record_unsent())).toHaveLength(0), {
      timeout: 8000,
    });
    expect(said?.isConnected).toBe(true);
    expect(said?.textContent).toBe("");
  }, 25_000);

  test("app.offline.25: a routine stuck with no connection is said in the place the band holds under its line to write one, and the band is the same when the words go (QA P1-1 of 2026.12.01-1)", async () => {
    goOffline();
    const { user } = await openApp(`/day/${today}`);
    const day = await theDay();
    const band = day.querySelector<HTMLElement>("[data-slot=untimed-band]");
    if (band === null) throw new Error("no band");
    // the places the band has for it before anything is pressed: one, in a box of its own height
    // (the memo of the day, the last of the band, says what is true of its own text in its own place)
    const places = within(band)
      .getAllByRole("status")
      .filter((place) => place.closest("[data-slot=day-memo]") === null);
    expect(places).toHaveLength(1);
    expect(places[0]?.parentElement?.className).toMatch(/\bh-5\b/);
    await user.click(
      await within(band).findByRole("button", { name: m.routine_row_open({ name: "책 읽기" }) }),
    );
    const [said, ...more] = await within(band).findAllByText(m.record_unsent());
    expect(more).toHaveLength(0);
    expect(said).toBe(places[0]);
    // every box of the band, but for the circles (a sticker's own play is theirs), with its classes
    const boxes = (): ReadonlyArray<string> =>
      [...band.querySelectorAll("*")]
        .filter((element) => element.closest("li") === null)
        .map((element) => `${element.tagName}.${element.getAttribute("class") ?? ""}`);
    const offline = boxes();

    restoreConnection();
    await waitFor(() => expect(within(band).queryAllByText(m.record_unsent())).toHaveLength(0), {
      timeout: 8000,
    });
    expect(said?.isConnected).toBe(true);
    expect(said?.textContent).toBe("");
    expect(boxes()).toEqual(offline);
  }, 25_000);
});
