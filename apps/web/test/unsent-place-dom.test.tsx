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
  openApp,
  restoreConnection,
  screen,
  useApp,
  waitFor,
  waitUntilSaved,
  within,
  theDay,
} from "./support/dom.tsx";
import { addPlan, seenThenCutOff } from "./support/flows.tsx";

useApp();

const today = todayOf();

describe("app.offline.25: where the sections say their writes have not gone", () => {
  test("app.offline.25: the schedule and the emotion say it in places the page had, which are still there, empty, when the writes have gone", async () => {
    await seenThenCutOff("방 정리");
    const { user } = await openApp(`/day/${today}`);
    const day = await theDay();
    await within(day).findByText("방 정리");

    await addPlan(user, "오프라인으로 적은 일정");
    const page = await theDay();
    await user.click(await within(page).findByRole("button", { name: m.record_change() }));
    const faces = await within(page).findByRole("radiogroup", { name: m.record_mood_group() });
    await user.click(within(faces).getAllByRole("radio")[0] as HTMLElement);

    // the schedule and the emotion each say it, in one place each
    const said = await within(page).findAllByText(m.record_unsent());
    expect(said).toHaveLength(2);
    expect(said.every((mark) => mark.getAttribute("role") === "status")).toBe(true);

    // the writes go: the words go, the places stay
    restoreConnection();
    await waitFor(() => expect(within(page).queryAllByText(m.record_unsent())).toHaveLength(0), {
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
    const path = `/day/${photoDay}`;
    await openApp(path);
    await within(await theDay()).findByRole("button", {
      name: m.record_photo_open({ n: 1 }),
    });
    await waitUntilSaved("pho_");
    cutConnection();

    const { user } = await openApp(path);
    const page = await theDay();
    await user.click(
      await within(page).findByRole("button", { name: m.record_photo_open({ n: 1 }) }),
    );
    await user.click(await screen.findByRole("button", { name: m.record_photo_detach() }));
    const [said] = await within(page).findAllByText(m.record_unsent());
    expect(said?.getAttribute("role")).toBe("status");

    restoreConnection();
    await waitFor(() => expect(within(page).queryAllByText(m.record_unsent())).toHaveLength(0), {
      timeout: 8000,
    });
    expect(said?.isConnected).toBe(true);
    expect(said?.textContent).toBe("");
  }, 25_000);
});
