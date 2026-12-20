// @vitest-environment jsdom
/**
 * The look back of a day (`/day/$date/review`): what was done, the emotion, the line, the photos and the diary, and the
 * day's one card; the head's `←` is the step before and `×` closes it.
 */
import { DEFAULT_EMOTIONS, LINE_MAX } from "@nabom/domain";
import { http, HttpResponse } from "msw";
import { expect, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  keptReadsAreOld,
  mockState,
  openApp,
  screen,
  serverIs,
  serverUses,
  serverTakesTime,
  settle,
  untilReadsHaveLanded,
  useApp,
  waitFor,
  waitUntilSaved,
  within,
} from "./support/dom.tsx";
import { plan, scenario } from "./support/day-world.ts";
import { toReviewStep } from "./support/review.ts";

useApp();

const today = todayOf();
const review = `/day/${today}/review`;
const first = DEFAULT_EMOTIONS[0];
const second = DEFAULT_EMOTIONS[1];
if (first === undefined || second === undefined)
  throw new Error("the first emotions are not there");

/** The events the app tells while the test runs; the app's modules are read anew at each launch, so the telemetry is caught as it is read. */
const listenToEvents = (): { readonly told: Array<string>; readonly stop: () => void } => {
  const told: Array<string> = [];
  vi.doMock("~/shared/telemetry/telemetry.ts", async (original) => {
    const loaded = await original<typeof import("~/shared/telemetry/telemetry.ts")>();
    vi.spyOn(loaded.telemetry, "track").mockImplementation((name) => void told.push(name));
    return loaded;
  });
  return { told, stop: () => vi.doUnmock("~/shared/telemetry/telemetry.ts") };
};
const completions = (told: ReadonlyArray<string>) =>
  told.filter((name) => name === "Day Review Completed");

const region = (name: string) => screen.findByRole("region", { name });
const back = () => screen.getByRole("button", { name: m.common_back() });
const moodOf = () => mockState().record.days.find((each) => each.day === today)?.mood;
const lineField = () => screen.findByRole("textbox", { name: m.record_line_label() });

scenario(
  "app.review.19",
  "retrying the initial read opens the completed day's card at 5/5",
  async () => {
    let failDay = true;
    serverUses(http.get(`*/v1/days/${today}`, () => (failDay ? HttpResponse.error() : undefined)));
    const { user } = await openApp(review);
    await screen.findByText(m.record_day_unread());
    failDay = false;
    await user.click(screen.getByRole("button", { name: m.common_retry() }));
    await region(m.record_step_card());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("5/5");
  },
);

scenario(
  "app.review.01",
  "a day with nothing stuck begins at the emotion, a day with stickers begins at what was done",
  async () => {
    serverIs({ empty: true });
    await openApp(review);
    await region(m.record_step_mood());
    expect(screen.queryByRole("region", { name: m.record_step_today() })).toBeNull();
  },
);

scenario(
  "app.review.02",
  "a day with a plan that was done begins at what was done, and the next step is the emotion",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          plan(today, "방 정리", { category: "todo", outcome: "done", doneOn: today }),
        ] as never;
      },
    });
    const { user } = await openApp(review);
    const stickers = await region(m.record_step_today());
    expect(within(stickers).getAllByRole("listitem")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: m.record_next() }));
    await region(m.record_step_mood());
  },
);

scenario(
  "app.review.03",
  "the face in the middle is chosen with the row's radios, `이 감정으로` saves it and the line's step comes with its face",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp(review);
    const faces = await screen.findByRole("radiogroup", { name: m.record_mood_group() });
    const radios = within(faces).getAllByRole("radio");
    // the row reads the name and the place: `뿌듯함, 8개 중 1번째`
    expect(radios[1]?.getAttribute("aria-label")).toBe(
      m.record_face_option({ name: second.name, total: DEFAULT_EMOTIONS.length, n: 2 }),
    );
    await user.click(radios[1] as HTMLElement);
    await user.click(screen.getByRole("button", { name: m.record_choose() }));
    await lineField();
    await waitFor(() => expect(moodOf()).toBe(second.id));
  },
);

scenario(
  "app.review.04",
  "the head's back goes to the step before and from the first step leaves the look back",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp(review);
    await toReviewStep(user, "line");
    await user.click(back());
    await region(m.record_step_mood());
    await user.click(back());
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: m.record_step_mood() })).toBeNull(),
    );
  },
);

scenario(
  "app.review.05",
  "the line can be left empty: next goes to the photos and the diary, and from there to a card that says it was made",
  async () => {
    serverIs({ empty: true });
    const events = listenToEvents();
    const { user } = await openApp(review);
    await toReviewStep(user, "diary");
    expect(completions(events.told)).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: m.record_next() }));
    await region(m.record_step_card());
    expect(screen.getByText(m.record_card_done())).toBeTruthy();
    await waitFor(() => expect(completions(events.told)).toHaveLength(1));
    events.stop();
    // closing it leaves the look back
    await user.click(
      screen.getAllByRole("button", { name: m.common_close() }).at(-1) as HTMLElement,
    );
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: m.record_step_card() })).toBeNull(),
    );
  },
);

scenario(
  "app.review.06",
  "a day whose emotion is left opens at its card, the face goes to the emotion and `감정 빼기` takes it off",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.record.days.push({ day: today, mood: first.id, line: "산책을 했다." });
      },
    });
    const events = listenToEvents();
    const { user } = await openApp(review);
    const card = await region(m.record_step_card());
    expect(within(card).getByText("산책을 했다.")).toBeTruthy();
    expect(screen.queryByText(m.record_card_done())).toBeNull();
    // only looking at a card that was already made is no look back that was finished
    await settle();
    expect(completions(events.told)).toHaveLength(0);
    events.stop();
    await user.click(
      within(card).getByRole("button", { name: m.record_card_edit_mood({ name: first.name }) }),
    );
    await region(m.record_step_mood());
    await user.click(screen.getByRole("button", { name: m.record_unchoose() }));
    await waitFor(() => expect(moodOf()).toBeUndefined());
  },
);

scenario(
  "app.review.07",
  "the line takes 100 characters and no more, and its count is said only past nine tenths of that",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp(review);
    await toReviewStep(user, "line");
    const field = (await lineField()) as HTMLInputElement;
    await user.type(field, "가".repeat(LINE_MAX * 0.9));
    expect(screen.queryByText(m.record_count({ count: LINE_MAX * 0.9, max: LINE_MAX }))).toBeNull();
    await user.type(field, "가".repeat(LINE_MAX));
    expect(field.value).toHaveLength(LINE_MAX);
    expect(screen.getByText(m.record_count({ count: LINE_MAX, max: LINE_MAX }))).toBeTruthy();
  },
);

scenario(
  "app.review.08",
  "the look back opened by its address with nothing kept draws a placeholder at once, and the step comes when the reads answer",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [
          plan(today, "방 정리", { category: "todo", outcome: "done", doneOn: today }),
        ] as never;
      },
    });
    serverTakesTime(400);
    await openApp(review);
    // before any read has answered the body is not empty: the placeholder stands in it and says it is loading
    expect(await screen.findByRole("status", { name: m.common_loading() })).toBeTruthy();
    expect(screen.queryByRole("region", { name: m.record_step_today() })).toBeNull();
    // then the day's first step: what was done
    await region(m.record_step_today());
    expect(screen.queryByRole("status", { name: m.common_loading() })).toBeNull();
    expect(screen.getByRole("button", { name: m.record_next() })).toBeTruthy();
  },
);

scenario(
  "app.review.09",
  "a day whose emotion is left, opened by its address with nothing kept, ends at its card after the placeholder",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.record.days.push({ day: today, mood: first.id, line: "산책을 했다." });
      },
    });
    serverTakesTime(400);
    await openApp(review);
    expect(await screen.findByRole("status", { name: m.common_loading() })).toBeTruthy();
    const card = await region(m.record_step_card());
    expect(within(card).getByText("산책을 했다.")).toBeTruthy();
  },
);

scenario(
  "app.review.10",
  "the look back opened again after the emotion was taken back elsewhere begins at the emotion, never at the card the device kept",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.record.days.push({ day: today, mood: first.id, line: "산책을 했다." });
      },
    });
    await openApp(review);
    await region(m.record_step_card());
    await waitUntilSaved("산책을 했다.");
    window.dispatchEvent(new Event("pagehide"));
    await keptReadsAreOld();
    // the day was emptied elsewhere, and the server is slow to say so
    serverIs({ empty: true });
    serverTakesTime(600);

    await openApp(review);
    let card = false;
    const watch = new MutationObserver(() => {
      card ||= screen.queryByRole("region", { name: m.record_step_card() }) !== null;
    });
    watch.observe(document, { childList: true, subtree: true, attributes: true });
    await region(m.record_step_mood());
    await settle(500);
    watch.disconnect();
    expect(card).toBe(false);
  },
);

scenario(
  "app.review.11",
  "Esc closes the look back as its × does, from any step, and the focus is back on the door that opened it",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp(`/day/${today}`);
    // the device's reads draw the day first; the server's answer can put the evening question up, whose 돌아보기 is then the day's door
    await untilReadsHaveLanded();
    const [door] = await screen.findAllByRole("button", { name: m.day_review_door() });
    if (door === undefined) throw new Error("the day has no 돌아보기");
    await user.click(door);
    await toReviewStep(user, "line");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(window.location.pathname).toBe(`/day/${today}`));
    expect(screen.queryByRole("textbox", { name: m.record_line_label() })).toBeNull();
    await waitFor(() => expect(document.activeElement?.textContent).toContain(m.day_review_door()));
  },
);

scenario("app.review.21", "a reopened review keeps edits made after stepping back", async () => {
  const photo = newId("pho");
  serverIs({
    empty: true,
    seed: (state) => {
      state.record.days.push({ day: today, mood: second.id, line: "첫 한 줄", diary: "첫 일기" });
      state.record.photos.push({ id: photo, day: today, order: 1 });
      state.record.uploads.push(photo);
      state.items = [
        plan(today, "방 정리", { category: "todo", outcome: "done", doneOn: today }),
      ] as never;
    },
  });
  const { user } = await openApp(review);
  const diaryField = () => screen.findByRole("textbox", { name: m.record_diary_label() });
  await region(m.record_step_card());
  await user.click(back());
  expect(await diaryField()).toHaveProperty("value", "첫 일기");
  await user.click(back());
  expect(await lineField()).toHaveProperty("value", "첫 한 줄");
  await user.click(back());
  await region(m.record_step_mood());
  await user.click(back());
  expect(within(await region(m.record_step_today())).getAllByRole("listitem")).toHaveLength(1);

  await user.click(await screen.findByRole("button", { name: m.record_next() }));
  const faces = await screen.findByRole("radiogroup", { name: m.record_mood_group() });
  expect(
    within(faces)
      .getByRole("radio", { name: new RegExp(second.name) })
      .getAttribute("aria-checked"),
  ).toBe("true");
  await user.click(within(faces).getByRole("radio", { name: new RegExp(first.name) }));
  await user.click(screen.getByRole("button", { name: m.record_choose() }));
  const line = await lineField();
  await user.clear(line);
  await user.type(line, "다시 쓴 한 줄");
  await user.click(screen.getByRole("button", { name: m.record_next() }));
  const diary = await diaryField();
  await user.clear(diary);
  await user.type(diary, "다시 쓴 일기");
  await user.click(await screen.findByRole("button", { name: m.record_photo_open({ n: 1 }) }));
  await user.click(await screen.findByRole("button", { name: m.record_photo_detach() }));
  await waitFor(() => expect(mockState().record.photos.some(({ id }) => id === photo)).toBe(false));
  await user.click(screen.getByRole("button", { name: m.record_next() }));

  const card = await region(m.record_step_card());
  expect(await within(card).findByText("다시 쓴 한 줄")).toBeTruthy();
  expect(await within(card).findByText("다시 쓴 일기")).toBeTruthy();
  await waitFor(() =>
    expect(mockState().record.days.find((each) => each.day === today)).toMatchObject({
      mood: first.id,
      line: "다시 쓴 한 줄",
      diary: "다시 쓴 일기",
    }),
  );
});
