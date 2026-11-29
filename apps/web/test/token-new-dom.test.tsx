// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  device,
  mockState,
  openApp,
  screen,
  serverIs,
  settle,
  useApp,
  waitFor,
} from "./support/dom.tsx";

useApp();

const DAY = 24 * 60 * 60 * 1000;

const nameField = (): Promise<HTMLElement> =>
  screen.findByRole("textbox", { name: m.tokens_form_name() });

const leaveQuestion = () => screen.queryByRole("alertdialog", { name: m.tokens_leave_title() });

describe("접근 키 만들기 is a page, /settings/tokens/new", () => {
  test("the list's 만들기 opens it with the cursor in the name, and Enter in the name makes the key", async () => {
    device.reduceMotion(true);
    const { user } = await openApp("/settings/tokens");
    await user.type(
      await screen.findByRole("textbox", { name: m.tokens_create() }),
      "노트북 둘{Enter}",
    );
    const name = await nameField();
    expect(window.location.pathname).toBe("/settings/tokens/new");
    await waitFor(() => expect(document.activeElement).toBe(name));
    expect((name as HTMLInputElement).value).toBe("노트북 둘");
    await user.type(name, "{Enter}");
    expect(await screen.findByText(m.tokens_issued_title())).toBeTruthy();
    expect(mockState().account.tokens.some((token) => token.name === "노트북 둘")).toBe(true);
  });

  test("leaving the value uncopied asks once (닫기 / 돌아가기); copying first asks nothing", async () => {
    device.reduceMotion(true);
    const { user } = await openApp("/settings/tokens");
    await user.type(await screen.findByRole("textbox", { name: m.tokens_create() }), "하나{Enter}");
    await user.type(await nameField(), "{Enter}");
    await screen.findByText(m.tokens_issued_title());

    await user.click(screen.getByRole("button", { name: m.tokens_issued_close() }));
    const asked = await screen.findByRole("alertdialog", { name: m.tokens_leave_title() });
    expect(asked.textContent).toContain(m.tokens_leave_detail());
    await user.click(screen.getByRole("button", { name: m.tokens_leave_stay() }));
    await waitFor(() => expect(leaveQuestion()).toBeNull());
    expect(window.location.pathname).toBe("/settings/tokens/new");

    // the browser's back asks too, and answering 돌아가기 keeps the value on the page
    window.history.back();
    await screen.findByRole("alertdialog", { name: m.tokens_leave_title() });
    await user.click(screen.getByRole("button", { name: m.tokens_leave_stay() }));
    await waitFor(() => expect(leaveQuestion()).toBeNull());
    expect(window.location.pathname).toBe("/settings/tokens/new");

    await user.click(screen.getByRole("button", { name: m.tokens_issued_copy() }));
    await screen.findByText(m.tokens_issued_copied());
    await user.click(screen.getByRole("button", { name: m.tokens_issued_close() }));
    await waitFor(() => expect(window.location.pathname).toBe("/settings/tokens"));
    expect(leaveQuestion()).toBeNull();
  });

  test("the name is a draft until the key is made; the value of the key is not kept anywhere", async () => {
    device.reduceMotion(true);
    const { user } = await openApp("/settings/tokens/new");
    await user.type(await nameField(), "초안 이름");
    await settle(700);
    await openApp("/settings/tokens/new");
    expect(((await nameField()) as HTMLInputElement).value).toBe("초안 이름");
    await user.type(await nameField(), "{Enter}");
    const value = (await screen.findByText(/^nbm_/)).textContent ?? "";
    await settle(700);
    expect(JSON.stringify(Object.entries(localStorage))).not.toContain(value);
    await openApp("/settings/tokens/new");
    expect(((await nameField()) as HTMLInputElement).value).toBe("");
  });
});

describe("the list of 접근 키", () => {
  const key = (index: number, name: string, daysLeft: number) => ({
    id: newId("tok"),
    name,
    mode: "read" as const,
    prefix: `nbm_test000${index}`,
    createdAt: Date.now() - (10 - index) * DAY,
    expiresAt: Date.now() + daysLeft * DAY,
  });

  test("five keys in their days turn 만들기 off with the limit said under it; the key past its day sits under 만료된 키, and the newest is on top", async () => {
    serverIs({
      seed: (state) => {
        state.account.tokens = [
          key(1, "가", 80),
          key(2, "나", 80),
          key(3, "다", 80),
          key(4, "라", 80),
          key(5, "마", 80),
          key(6, "바 지난 키", -2),
        ];
      },
    });
    await openApp("/settings/tokens");
    await screen.findByRole("button", { name: m.tokens_revoke_named({ name: "마" }) });
    // a full list has no line to write a key on
    expect(screen.queryByRole("textbox", { name: m.tokens_create() })).toBeNull();
    expect(screen.getByText(m.tokens_limit())).toBeTruthy();
    const words = document.body.textContent ?? "";
    expect(words.indexOf("마")).toBeLessThan(words.indexOf("가"));
    expect(words.indexOf(m.tokens_expired_title())).toBeLessThan(words.indexOf("바 지난 키"));
    expect(words.indexOf("가")).toBeLessThan(words.indexOf(m.tokens_expired_title()));
    // each 폐기 is named for its key
    expect(
      screen.getByRole("button", { name: m.tokens_revoke_named({ name: "마" }) }),
    ).toBeTruthy();
  });

  test("a made key shows its days as the product writes them (11/26), not as 2026.11.26", async () => {
    serverIs({
      seed: (state) => {
        state.account.tokens = [key(1, "오늘 만든 키", 80)];
      },
    });
    await openApp("/settings/tokens");
    await screen.findByRole("button", { name: m.tokens_revoke_named({ name: "오늘 만든 키" }) });
    const row = screen.getByText(/만든 날/);
    expect(row.textContent).not.toMatch(/\d{4}\.\d/);
    expect(row.textContent).toMatch(/\d+\/\d+/);
  });
});
