// @vitest-environment jsdom
/**
 * The six emotions that came after the first eight (또뚱이 #79): Ttottungi's faces in the choice, on the calendar, in the
 * list to change and on the growth tab, like the eight.
 */
import { expect } from "vite-plus/test";
import { http } from "msw";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { failure } from "../mocks/envelope.ts";
import {
  mockState,
  openApp,
  refusedWrites,
  screen,
  serverIs,
  serverUses,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { scenario } from "./support/day-world.ts";
import { todayCell } from "./support/flows.tsx";
import { goToList } from "./support/status.ts";

useApp();

const today = todayOf();
const builtin = (n: number): string => `emo_00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const JOY = builtin(9);
const GLOOMY = builtin(11);
const moodOf = () => mockState().record.days.find((each) => each.day === today)?.mood;
const faces = () => screen.findByRole("radiogroup", { name: m.record_mood_group() });
const joyRadio = async () =>
  within(await faces()).getByRole("radio", {
    name: m.record_face_option({ name: "즐거움", total: 18, n: 9 }),
  });

scenario(
  "record.emotions.02",
  "the choice has every drawn face (the two of #81 after the six), 즐거움 ninth as Ttottungi's face, and 즐거움 chosen is the face of today's cell",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp(`/day/${today}/review`);
    const radios = within(await faces()).getAllByRole("radio");
    expect(radios).toHaveLength(18);
    // every one of them is a drawn face, none an emoji in a circle
    for (const radio of radios) expect(radio.querySelector("img")).not.toBeNull();
    const joy = await joyRadio();
    expect(joy.querySelector("img")?.getAttribute("src")).toContain("emotion-9.");
    await user.click(joy);
    await user.click(screen.getByRole("button", { name: m.record_choose() }));
    await waitFor(() => expect(moodOf()).toBe(JOY));
    await openApp("/calendar");
    const cell = await todayCell();
    await waitFor(() =>
      expect(cell.querySelector("img")?.getAttribute("src")).toContain("emotion-cell-9."),
    );
  },
);

scenario(
  "record.emotions.03",
  "when the server answers that 즐거움 is not in the list, the choice goes back to the server's and says why",
  async () => {
    serverIs({ empty: true });
    serverUses(
      http.post(`*/v1/days/${today}/mood`, () =>
        failure({ code: "EMOTION_NOT_FOUND", message: `you have no emotion ${JOY}` }),
      ),
    );
    const { user } = await openApp(`/day/${today}/review`);
    await user.click(await joyRadio());
    await user.click(screen.getByRole("button", { name: m.record_choose() }));
    // the look back goes on a moment after the press, with a history entry of its own: a list opened before that is left again
    await screen.findByRole("textbox", { name: m.record_line_label() });
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), { timeout: 4000 });
    // the slot of the head says one did not get on, and its list says why
    await goToList(user, m.sync_rejected({ count: 1 }));
    expect(await screen.findByText(m.record_rejected_emotion_missing())).toBeTruthy();
    expect(moodOf()).toBeUndefined();
  },
);

scenario(
  "record.emotions.11",
  "생각많음 in the list to change has its name and no emoji to type, and a name of nine is not saved",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp("/moods");
    await user.click(
      await screen.findByRole("button", { name: m.record_emotion_edit({ name: "생각많음" }) }),
    );
    const name = await screen.findByRole("textbox", { name: m.record_name_label() });
    expect(screen.queryByRole("textbox", { name: m.record_emoji_label() })).toBeNull();
    await user.clear(name);
    await user.type(name, "아홉글자이름입니다만{Enter}");
    await waitFor(() => expect(name.getAttribute("aria-invalid")).toBe("true"));
    expect(mockState().record.emotions.find((each) => each.id === builtin(12))?.name).toBe(
      "생각많음",
    );
    await user.clear(name);
    await user.type(name, "생각{Enter}");
    await waitFor(() =>
      expect(mockState().record.emotions.find((each) => each.id === builtin(12))?.name).toBe(
        "생각",
      ),
    );
  },
);

scenario(
  "record.emotions.14",
  "a month with a day of 우울함, hidden since, has 우울함's face and its day in the growth tab's moods",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.record.days = [{ day: today, mood: GLOOMY }];
        state.record.emotions = state.record.emotions.map((each) =>
          each.id === GLOOMY ? { ...each, hidden: true } : each,
        );
      },
    });
    await openApp("/growth");
    const card = (await screen.findByText(m.growth_card_moods())).closest("section") ?? document;
    const face = await within(card as HTMLElement).findByRole("img", { name: "우울함" });
    expect(face.getAttribute("src")).toContain("emotion-11.");
    expect(within(card as HTMLElement).getByText(m.growth_mood_days({ days: 1 }))).toBeTruthy();
  },
);
