// @vitest-environment jsdom
/**
 * A page that changes what is there (a plan, a to-do with no day, a rest) does not leave silently with a change that was
 * not saved (critic C-4): the way back asks `저장하지 않고 나갈까요?`, `돌아가기` keeps the page with the change as it was,
 * and `나가기` leaves without saving and loses nothing typed (the page opens again on its draft). Before this the plan's
 * page left at once.
 */
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  device,
  goTo,
  mockState,
  openApp,
  screen,
  settle,
  theDay,
  useApp,
  waitFor,
} from "./support/dom.tsx";

useApp();

const TITLE = "방 정리";

const detailAddress = (): string => {
  const item = mockState().items.find((each) => each.title === TITLE);
  if (item === undefined) throw new Error("the plan the test edits is not in the seed");
  return `/day/${todayOf()}/items/${item.id}`;
};

const titleField = async (name = m.day_title_label()): Promise<HTMLInputElement> =>
  (await screen.findByRole("textbox", { name })) as HTMLInputElement;

const asked = (): Promise<HTMLElement> =>
  screen.findByRole("alertdialog", { name: m.common_leave_title() });

describe("a plan's page left with a change that was not saved", () => {
  test("the head's back asks, and 돌아가기 keeps the page with the changed title and 저장 on", async () => {
    device.viewport(390, 844);
    const { user } = await openApp(detailAddress());
    const field = await titleField();
    await user.clear(field);
    await user.type(field, "바꾼 제목");
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await asked();
    await user.click(screen.getByRole("button", { name: m.common_leave_stay() }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    // still the plan's page, with what was typed, and 저장 can be pressed
    expect((await titleField()).value).toBe("바꾼 제목");
    const save = screen.getByRole("button", { name: m.common_save() }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    expect(mockState().items.some((each) => each.title === TITLE)).toBe(true);
  });

  test("the browser's back asks too, and 돌아가기 keeps the page", async () => {
    device.viewport(390, 844);
    const { user } = await openApp(`/day/${todayOf()}`);
    await theDay();
    await goTo(detailAddress());
    const field = await titleField();
    await user.type(field, "!");
    window.history.back();
    await asked();
    await user.click(screen.getByRole("button", { name: m.common_leave_stay() }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await settle(300);
    expect((await titleField()).value).toBe(`${TITLE}!`);
  });

  test("나가기 leaves without saving, and what was typed is the page's draft when it is opened again", async () => {
    device.viewport(390, 844);
    const { user } = await openApp(detailAddress());
    const field = await titleField();
    await user.type(field, "!");
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await asked();
    await user.click(screen.getByRole("button", { name: m.common_leave_go() }));
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: m.day_title_label() })).toBeNull(),
    );
    expect(mockState().items.some((each) => each.title === TITLE)).toBe(true);
    await settle(700);
    await openApp(detailAddress());
    expect((await titleField()).value).toBe(`${TITLE}!`);
    expect(await screen.findByText(m.common_draft_restored())).toBeTruthy();
  });

  test("with nothing changed the way back asks nothing", async () => {
    device.viewport(390, 844);
    const { user } = await openApp(detailAddress());
    await titleField();
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: m.day_title_label() })).toBeNull(),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

describe("a to-do with no day is the same form, under the same rule", () => {
  test("저장 is in the bar and off until something is changed; the way back with a change asks, and 돌아가기 keeps it", async () => {
    device.viewport(390, 844);
    const waiting = mockState().items.find((each) => each.title === "새 운동화 알아보기");
    if (waiting === undefined) throw new Error("the to-do the test changes is not in the seed");
    const { user } = await openApp(`/someday/${waiting.id}`);
    const field = await titleField(m.someday_title_label());
    const save = screen.getByRole("button", { name: m.common_save() }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await user.type(field, "!");
    expect(save.disabled).toBe(false);
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await asked();
    await user.click(screen.getByRole("button", { name: m.common_leave_stay() }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect((await titleField(m.someday_title_label())).value).toBe("새 운동화 알아보기!");
  });
});

describe("the other forms that keep a draft ask the same", () => {
  test("a routine's page: the way back with a changed name asks, and 돌아가기 keeps the name", async () => {
    device.viewport(390, 844);
    const { user } = await openApp(`/routines/${mockState().routine.routines[0]?.id}`);
    const field = await titleField(m.routine_name_label());
    const typed = `${field.value}x`;
    await user.type(field, "x");
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await asked();
    await user.click(screen.getByRole("button", { name: m.common_leave_stay() }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect((await titleField(m.routine_name_label())).value).toBe(typed);
  });

  test("an emotion's form: the way back with a changed name asks, and 나가기 goes back to the list", async () => {
    device.viewport(390, 844);
    const { user } = await openApp("/moods");
    await user.click(
      await screen.findByRole("button", { name: m.record_emotion_edit({ name: "여유로움" }) }),
    );
    const field = await titleField(m.record_name_label());
    await user.type(field, "x");
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await asked();
    await user.click(screen.getByRole("button", { name: m.common_leave_go() }));
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: m.record_name_label() })).toBeNull(),
    );
    expect(
      await screen.findByRole("button", { name: m.record_emotion_edit({ name: "여유로움" }) }),
    ).toBeTruthy();
  });
});
