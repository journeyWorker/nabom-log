// @vitest-environment jsdom
/**
 * The two emotions of 또뚱이 #81 and the deleting of an emotion the person added (D129, D130): the two are Ttottungi's
 * faces like the fourteen; a deleted one leaves 감정 관리 and the choice, after a question, and the days given it keep it.
 */
import { expect } from "vite-plus/test";
import { http } from "msw";
import type { EmotionState } from "@nabom/domain";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { failure } from "../mocks/envelope.ts";
import type { MockState } from "../mocks/store.ts";
import { rowsIn, SEED_OWNER, storeNameOf } from "./support/device-store.ts";
import {
  deviceStopsAnswering,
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
const GOOD = builtin(15);
const SOSO = builtin(16);
const SOFT = "emo_0193a000-0000-7000-8000-0000000000a1";
const CAFE = "emo_0193a000-0000-7000-8000-0000000000a2";
const own = (id: string, name: string, emoji: string, order: number): EmotionState => ({
  id,
  name,
  emoji,
  order,
  hidden: false,
  face: "emoji",
});
/** An account with its own 몽글몽글 🫧 and 카페 ☕. */
const withOwn = (extra: (state: MockState) => void = () => undefined) =>
  serverIs({
    empty: true,
    seed: (state) => {
      state.record.emotions = [
        ...state.record.emotions,
        own(SOFT, "몽글몽글", "🫧", 19),
        own(CAFE, "카페", "☕", 20),
      ];
      extra(state);
    },
  });

const moodOf = () => mockState().record.days.find((each) => each.day === today)?.mood;
const stored = (id: string) => mockState().record.emotions.find((each) => each.id === id);
const faces = () => screen.findByRole("radiogroup", { name: m.record_mood_group() });
const rowOf = (name: string) =>
  screen.findByRole("button", { name: m.record_emotion_edit({ name }) });
const deleteButton = () => screen.findByRole("button", { name: m.common_delete() });
const question = (name: string) =>
  screen.findByRole("alertdialog", { name: m.record_delete_title({ name }) });

scenario(
  "record.emotions.23",
  "the choice shows 기분좋음 fifteenth and choosing it gives today's calendar cell its face",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp(`/day/${today}/review`);
    const radios = within(await faces()).getAllByRole("radio");
    expect(radios).toHaveLength(18);
    for (const radio of radios) expect(radio.querySelector("img")).not.toBeNull();
    const good = within(await faces()).getByRole("radio", {
      name: m.record_face_option({ name: "기분좋음", total: 18, n: 15 }),
    });
    expect(good.querySelector("img")?.getAttribute("src")).toContain("emotion-15.");
    expect(radios[15]?.querySelector("img")?.getAttribute("src")).toContain("emotion-16.");
    await user.click(good);
    await user.click(screen.getByRole("button", { name: m.record_choose() }));
    await waitFor(() => expect(moodOf()).toBe(GOOD));
    await openApp("/calendar");
    const cell = await todayCell();
    await waitFor(() =>
      expect(cell.querySelector("img")?.getAttribute("src")).toContain("emotion-cell-15."),
    );
  },
);

for (const [name, n] of [
  ["무기력", 17],
  ["답답함", 18],
] as const)
  scenario(
    "record.emotions.44",
    `${name} follows the existing faces, can be chosen, and uses the same art in the calendar and management`,
    async () => {
      serverIs({ empty: true });
      const { user } = await openApp(`/day/${today}/review`);
      const group = within(await faces());
      expect(group.queryByRole("radio", { name: /스트레스/ })).toBeNull();
      const choice = group.getByRole("radio", {
        name: m.record_face_option({ name, total: 18, n }),
      });
      expect(choice.querySelector("img")?.getAttribute("src")).toContain(`emotion-${n}.`);
      await user.click(choice);
      await user.click(screen.getByRole("button", { name: m.record_choose() }));
      await waitFor(() => expect(moodOf()).toBe(builtin(n)));
      await openApp("/calendar");
      const cell = await todayCell();
      await waitFor(() =>
        expect(cell.querySelector("img")?.getAttribute("src")).toContain(`emotion-cell-${n}.`),
      );
      await openApp("/moods");
      expect((await rowOf(name)).querySelector("img")?.getAttribute("src")).toContain(
        `emotion-cell-${n}.`,
      );
    },
  );

scenario(
  "record.emotions.45",
  "a visible same-named custom emotion wins and deleting it keeps the day's saved face",
  async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.record.emotions.push(own(SOFT, "무기력", "🫧", 19));
        state.record.days = [{ day: today, mood: SOFT }];
      },
    });
    const review = await openApp(`/day/${today}/review`);
    await review.user.click(
      await screen.findByRole("button", { name: m.record_card_edit_mood({ name: "무기력" }) }),
    );
    const group = within(await faces());
    expect(group.getByRole("radio", { name: /무기력/ }).textContent).toContain("🫧");

    const { user } = await openApp("/moods");
    await user.click(await rowOf("무기력"));
    await user.click(await deleteButton());
    await user.click(
      within(await question("무기력")).getByRole("button", { name: m.common_delete() }),
    );
    await waitFor(() => expect(stored(SOFT)?.deleted).toBe(true));
    await waitFor(async () =>
      expect((await rowOf("무기력")).querySelector("img")?.getAttribute("src")).toContain(
        "emotion-cell-17.",
      ),
    );
    expect(moodOf()).toBe(SOFT);
    await openApp("/calendar");
    await waitFor(async () => expect((await todayCell()).textContent).toContain("🫧"));
  },
);

scenario(
  "record.emotions.45",
  "the seeded hidden 답답함 keeps its history and the built-in 답답함 is offered in review",
  async () => {
    serverIs();
    const past = addDays(today, -6);
    const saved = mockState().record.days.find((entry) => entry.day === past)?.mood;
    const { user } = await openApp(`/day/${past}/review`);
    const edit = await screen.findByRole("button", {
      name: m.record_card_edit_mood({ name: "답답함" }),
    });
    expect(edit.textContent).toContain("😤");
    await user.click(edit);
    const group = within(await faces());
    const builtinChoice = group.getByRole("radio", { name: /답답함/ });
    expect(builtinChoice.querySelector("img")?.getAttribute("src")).toContain("emotion-18.");
    expect(screen.getByRole("button", { name: m.record_unchoose() })).toBeTruthy();

    await openApp("/moods");
    const rows = await screen.findAllByRole("button", {
      name: m.record_emotion_edit({ name: "답답함" }),
    });
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.textContent?.includes("😤"))?.textContent).toContain(
      m.record_hidden(),
    );
    expect(
      rows
        .find((row) => row.querySelector("img"))
        ?.querySelector("img")
        ?.getAttribute("src"),
    ).toContain("emotion-cell-18.");
    expect(mockState().record.days.find((entry) => entry.day === past)?.mood).toBe(saved);
  },
);

scenario(
  "record.emotions.27",
  "그럭저럭괜찮음 in 감정 관리 has its name and neither an emoji to type nor 삭제, and a name of nine is not saved",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp("/moods");
    await user.click(await rowOf("그럭저럭괜찮음"));
    const name = await screen.findByRole("textbox", { name: m.record_name_label() });
    expect(screen.queryByRole("textbox", { name: m.record_emoji_label() })).toBeNull();
    expect(screen.queryByRole("button", { name: m.common_delete() })).toBeNull();
    expect(screen.getByRole("button", { name: m.record_hide() })).toBeTruthy();
    await user.clear(name);
    await user.type(name, "아홉글자이름입니다만{Enter}");
    await waitFor(() => expect(name.getAttribute("aria-invalid")).toBe("true"));
    expect(stored(SOSO)?.name).toBe("그럭저럭괜찮음");
  },
);

scenario(
  "record.emotions.31",
  "몽글몽글 deleted in 감정 관리 after its question leaves the list and the choice, a toast says so, and the focus is on the row under it",
  async () => {
    withOwn();
    const { user } = await openApp("/moods");
    await user.click(await rowOf("몽글몽글"));
    await user.click(await deleteButton());
    const asked = await question("몽글몽글");
    expect(within(asked).getByText(m.record_delete_detail())).toBeTruthy();
    await user.click(within(asked).getByRole("button", { name: m.common_delete() }));
    await waitFor(() => expect(stored(SOFT)?.deleted).toBe(true));
    expect(await screen.findByText(m.record_deleted_toast({ name: "몽글몽글" }))).toBeTruthy();
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: m.record_emotion_edit({ name: "몽글몽글" }) }),
      ).toBeNull(),
    );
    // the row under it, 카페, has the focus: the form's row is gone
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: m.record_emotion_edit({ name: "카페" }) }),
      ),
    );
    // the rows of the list are the defaults and 카페
    const rows = screen.getAllByRole("button", { name: /고치기$/ });
    expect(rows).toHaveLength(19);
    // and the choice of the day has no 몽글몽글
    await openApp(`/day/${today}/review`);
    expect(within(await faces()).getAllByRole("radio")).toHaveLength(19);
    expect(within(await faces()).queryByRole("radio", { name: /몽글몽글/ })).toBeNull();
  },
);

scenario(
  "record.emotions.31",
  "the last row deleted by a key gives the focus to the line to add on, and by a press to the row above it (D131)",
  async () => {
    withOwn();
    const { user } = await openApp("/moods");
    // 카페 is the last row: deleted by Enter on the question's 삭제
    await user.click(await rowOf("카페"));
    await user.click(await deleteButton());
    within(await question("카페"))
      .getByRole("button", { name: m.common_delete() })
      .focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(stored(CAFE)?.deleted).toBe(true));
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("textbox", { name: m.record_emotion_add() }),
      ),
    );
    // 몽글몽글 is the last row now: deleted by a press
    const previous = screen.getAllByRole("button", { name: /고치기$/ }).at(-2);
    expect(previous).toBeDefined();
    await user.click(await rowOf("몽글몽글"));
    await user.click(await deleteButton());
    await user.click(
      within(await question("몽글몽글")).getByRole("button", { name: m.common_delete() }),
    );
    await waitFor(() => expect(stored(SOFT)?.deleted).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(previous));
  },
);

scenario(
  "record.emotions.31",
  "삭제 that the device does not keep waits busy, then says why and leaves the form, what was typed and 몽글몽글 where they were",
  async () => {
    withOwn();
    const { user } = await openApp("/moods");
    await user.click(await rowOf("몽글몽글"));
    const name = await screen.findByRole("textbox", { name: m.record_name_label() });
    await user.clear(name);
    await user.type(name, "몽글");
    // what was typed is kept on the device as a draft before the store stops answering
    await waitFor(async () =>
      expect(await rowsIn(storeNameOf(SEED_OWNER), "drafts")).toMatchObject([
        { key: expect.stringContaining(`moods:${SOFT}`) },
      ]),
    );
    await deviceStopsAnswering();
    await user.click(await deleteButton());
    const asked = await question("몽글몽글");
    const confirm = within(asked).getByRole("button", { name: m.common_delete() });
    await user.click(confirm);
    // while the device is asked the act takes no second press and says it waits
    expect(confirm.getAttribute("aria-busy")).toBe("true");
    // the limit is the write's own (`STORE_ANSWER_MS`); the wait is for the toast
    expect(await screen.findByText(m.errors_store_silent(), {}, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByText(m.record_deleted_toast({ name: "몽글몽글" }))).toBeNull();
    // the question stays, its 삭제 ready to be pressed again; 취소 goes back to the form as it was
    await waitFor(() => expect(confirm.getAttribute("aria-busy")).toBeNull());
    await user.click(within(asked).getByRole("button", { name: m.common_cancel() }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(
      (screen.getByRole("textbox", { name: m.record_name_label() }) as HTMLInputElement).value,
    ).toBe("몽글");
    expect(await rowsIn(storeNameOf(SEED_OWNER), "drafts")).toHaveLength(1);
    expect(stored(SOFT)?.deleted).toBeUndefined();
  },
);

scenario(
  "record.emotions.32",
  "the question closed by 취소, Esc or back keeps the form and what was typed; deleting while the name is changed asks with the saved name and asks nothing about leaving",
  async () => {
    withOwn();
    const { user } = await openApp("/moods");
    await user.click(await rowOf("몽글몽글"));
    const name = await screen.findByRole("textbox", { name: m.record_name_label() });
    await user.clear(name);
    await user.type(name, "몽글");
    // 취소
    await user.click(await deleteButton());
    await user.click(
      within(await question("몽글몽글")).getByRole("button", { name: m.common_cancel() }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    // Esc
    await user.click(await deleteButton());
    await question("몽글몽글");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    // the browser's and the phone's back
    await user.click(await deleteButton());
    await question("몽글몽글");
    window.history.back();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    // the form and what was typed are where they were, and nothing was deleted
    expect(
      (screen.getByRole("textbox", { name: m.record_name_label() }) as HTMLInputElement).value,
    ).toBe("몽글");
    expect(stored(SOFT)?.deleted).toBeUndefined();
    // deleting now asks nothing about leaving
    await user.click(await deleteButton());
    await user.click(
      within(await question("몽글몽글")).getByRole("button", { name: m.common_delete() }),
    );
    await waitFor(() => expect(stored(SOFT)?.deleted).toBe(true));
    expect(stored(SOFT)?.name).toBe("몽글몽글");
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: m.record_name_label() })).toBeNull(),
    );
    expect(screen.queryByText(m.common_leave_title())).toBeNull();
  },
);

scenario(
  "record.emotions.34",
  "today given 몽글몽글, deleted since, keeps it in the look back's choice to take off, and once it is taken off it is not there",
  async () => {
    withOwn((state) => {
      state.record.days = [{ day: today, mood: SOFT }];
      state.record.emotions = state.record.emotions.map((each) =>
        each.id === SOFT ? { ...each, deleted: true } : each,
      );
    });
    const { user } = await openApp(`/day/${today}/review`);
    // a day whose emotion is left opens at its card; its face is the way to the choice
    const card = await screen.findByRole("region", { name: m.record_step_card() });
    expect(within(card).getByText("🫧")).toBeTruthy();
    await user.click(
      within(card).getByRole("button", { name: m.record_card_edit_mood({ name: "몽글몽글" }) }),
    );
    expect(within(await faces()).getAllByRole("radio")).toHaveLength(20);
    expect(within(await faces()).getByRole("radio", { name: /몽글몽글/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.record_unchoose() }));
    await waitFor(() => expect(moodOf()).toBeUndefined());
    await waitFor(async () => {
      expect(within(await faces()).getAllByRole("radio")).toHaveLength(19);
      expect(within(await faces()).queryByRole("radio", { name: /몽글몽글/ })).toBeNull();
    });
  },
);

scenario(
  "record.emotions.35",
  "a month with two days of 몽글몽글, deleted since, has 🫧 and its two days in the growth tab's moods, and the card does not stay waiting",
  async () => {
    withOwn((state) => {
      const first = `${today.slice(0, 8)}01`;
      state.record.days = [
        { day: first, mood: SOFT },
        ...(first === today ? [] : [{ day: today, mood: SOFT }]),
      ];
      state.record.emotions = state.record.emotions.map((each) =>
        each.id === SOFT ? { ...each, deleted: true } : each,
      );
    });
    await openApp("/growth");
    const card = (await screen.findByText(m.growth_card_moods())).closest("section") ?? document;
    const named = await within(card as HTMLElement).findByText("🫧");
    expect(named).toBeTruthy();
    const days = mockState().record.days.length;
    expect(within(card as HTMLElement).getByText(m.growth_mood_days({ days }))).toBeTruthy();
    expect(within(card as HTMLElement).queryByRole("status")).toBeNull();
  },
);

scenario(
  "record.emotions.36",
  "a copy that still lists 몽글몽글 chooses it, the server says it is not on the list, the day goes back and the reason is told",
  async () => {
    withOwn();
    serverUses(
      http.post(`*/v1/days/${today}/mood`, () =>
        failure({ code: "EMOTION_NOT_FOUND", message: `you have no emotion ${SOFT}` }),
      ),
    );
    const { user } = await openApp(`/day/${today}/review`);
    await user.click(within(await faces()).getByRole("radio", { name: /몽글몽글/ }));
    await user.click(screen.getByRole("button", { name: m.record_choose() }));
    // the look back goes on a moment after the press, with a history entry of its own: a list opened before that is left again
    await screen.findByRole("textbox", { name: m.record_line_label() });
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), { timeout: 4000 });
    await goToList(user, m.sync_rejected({ count: 1 }));
    expect(await screen.findByText(m.record_rejected_emotion_missing())).toBeTruthy();
    expect(moodOf()).toBeUndefined();
  },
);
