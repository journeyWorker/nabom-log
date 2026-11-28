// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { mockState, openApp, screen, settle, useApp, waitFor } from "./support/dom.tsx";

useApp();

const TITLE = "방 정리";

const detailAddress = (): string => {
  const item = mockState().items.find((each) => each.title === TITLE);
  if (item === undefined) throw new Error("the plan the test edits is not in the seed");
  return `/day/${todayOf()}/items/${item.id}`;
};

const note = (): HTMLElement | null => screen.queryByText(m.common_draft_restored());
/** The line is held in its place while it has nothing to say: it is there for the layout, and for nobody else. */
const said = (): boolean => screen.queryByRole("button", { name: m.common_undo() }) !== null;

describe("a page that opens on what was typed before says so", () => {
  test("the line is said only for a restored draft, goes when the person types, and 되돌리기 puts the old words back", async () => {
    const first = await openApp(detailAddress());
    const field = await screen.findByRole("textbox", { name: m.day_title_label() });
    expect(said()).toBe(false);
    await first.user.clear(field);
    await first.user.type(field, "쓰다 만 제목");
    // the typing rests, the draft is written; the page is closed and opened again
    await settle(700);

    const { user } = await openApp(detailAddress());
    const again = (await screen.findByRole("textbox", {
      name: m.day_title_label(),
    })) as HTMLInputElement;
    expect(again.value).toBe("쓰다 만 제목");
    expect(said()).toBe(true);
    expect(note()).not.toBeNull();

    // what the person types is theirs: the line goes, and the field keeps what they typed
    await user.type(again, "!");
    await waitFor(() => expect(said()).toBe(false));
    expect(again.value).toBe("쓰다 만 제목!");

    // a third opening has the typed words as a draft again; 되돌리기 gives the row's own title back
    await settle(700);
    const third = await openApp(detailAddress());
    const last = (await screen.findByRole("textbox", {
      name: m.day_title_label(),
    })) as HTMLInputElement;
    expect(last.value).toBe("쓰다 만 제목!");
    await third.user.click(await screen.findByRole("button", { name: m.common_undo() }));
    await waitFor(() => expect(last.value).toBe(TITLE));
    expect(said()).toBe(false);
    // and the draft is gone: a fourth opening is the row's own title with no line
    await settle(700);
    await openApp(detailAddress());
    const fourth = (await screen.findByRole("textbox", {
      name: m.day_title_label(),
    })) as HTMLInputElement;
    expect(fourth.value).toBe(TITLE);
    expect(said()).toBe(false);
  });

  test("a page opened on nothing typed has no line", async () => {
    await openApp("/moods");
    await screen.findByRole("heading");
    expect(said()).toBe(false);
  });
});
