// @vitest-environment jsdom
/**
 * The fourth stage of the Avara redesign as the person meets it (F10): the place found by typing and chosen from the
 * keyboard, the login screen with the Google button alone, the settings' cards and the start of the day chosen on the
 * time column, the copy button of a new key, the settings' frame while the app opens and the steps of 가져오기.
 */
import { fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { DEFAULT_DAY_START, setDayStart } from "~/shared/lib/day/index.ts";
import {
  lastOpenedDaysAgo,
  mockState,
  openApp,
  screen,
  serverIs,
  serverTakesTime,
  settle,
  useApp,
  waitFor,
  waitUntilSaved,
  within,
} from "./support/dom.tsx";

useApp();

afterEach(() => {
  setDayStart(DEFAULT_DAY_START);
  vi.restoreAllMocks();
});

describe("app.design.85: a place is found by typing and chosen from the keyboard", () => {
  test("app.design.85: 마포 leaves 마포구 alone, the focus stays in the field, and Enter makes it the place of the weather", async () => {
    serverIs();
    const { user } = await openApp("/settings/weather/region");
    const field = await screen.findByRole("combobox", { name: m.weather_region_search() });
    await user.click(field);
    await user.type(field, "마포");
    await waitFor(() =>
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["마포구"]),
    );
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(field);
    const mapo = screen.getByRole("option", { name: "마포구" });
    expect(field.getAttribute("aria-activedescendant")).toBe(mapo.id);
    await user.keyboard("{Enter}");
    await screen.findByText(m.weather_source());
    expect(
      screen.getByRole("link", { name: new RegExp(m.weather_region()) }).textContent,
    ).toContain("마포구");
    await openApp("/settings/weather/region");
    const chosen = await screen.findByRole("option", { name: "마포구" });
    expect(chosen.getAttribute("aria-selected")).toBe("true");
    expect(chosen.hasAttribute("data-selected")).toBe(true);
  });

  test("app.design.85: a finger put down on a place and held still has the one lit line", async () => {
    serverIs();
    await openApp("/settings/weather/region");
    const [first, second] = await screen.findAllByRole("option");
    if (first === undefined || second === undefined) throw new Error("fewer than two places");
    const lit = (): ReadonlyArray<Element> =>
      screen.getAllByRole("option").filter((option) => option.hasAttribute("data-active"));
    expect(lit()).toEqual([first]);
    fireEvent.pointerDown(second, { pointerId: 1, pointerType: "touch" });
    expect(lit()).toEqual([second]);
  });

  test("app.design.85: words that name no place say so and leave no option", async () => {
    serverIs();
    const { user } = await openApp("/settings/weather/region");
    await user.type(
      await screen.findByRole("combobox", { name: m.weather_region_search() }),
      "없는동네",
    );
    await screen.findByText(m.weather_region_none());
    expect(screen.queryAllByRole("option")).toEqual([]);
  });
});

describe("app.design.86: the login screen is the Google button alone", () => {
  test("app.design.86: a signed-out person sees the name and the Google button on one card, and no field for an address or a password", async () => {
    serverIs({ scenario: "signed-out" });
    await openApp("/login");
    const google = await screen.findByRole("button", { name: m.auth_google() });
    const card = google.closest("[data-slot=card]");
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).getByRole("heading", { level: 1 }).textContent).toBe(
      m.common_app_name(),
    );
    expect(screen.queryAllByRole("textbox")).toEqual([]);
    expect(document.querySelector("input[type=email], input[type=password]")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("app.design.86: an account that was not invited is told why on an alert card, with another account as the way on", async () => {
    serverIs({ scenario: "signed-out" });
    await openApp("/login/denied");
    const alert = await screen.findByRole("alert");
    expect(alert.getAttribute("data-tone")).toBe("error");
    expect(alert.textContent).toContain(m.auth_denied_title());
    expect(screen.getByRole("button", { name: m.auth_denied_action() })).toBeTruthy();
    expect(screen.queryAllByRole("textbox")).toEqual([]);
  });
});

describe("app.design.87: the settings are cards, and the day's start is chosen on the time column", () => {
  test("app.design.87: the person's card is on top, the rows stand in cards, and ArrowUp then 저장 makes the day begin at 오전 5시", async () => {
    serverIs({ empty: true });
    const { user } = await openApp("/settings");
    await screen.findByRole("heading", { name: m.settings_title() });
    const cards = [...document.querySelectorAll("main [data-slot=card]")];
    expect(cards.length).toBeGreaterThanOrEqual(4);
    expect(cards[0]?.querySelector("[data-slot=avatar]")).not.toBeNull();
    expect(cards[1]?.querySelector("li [data-slot=item]")).not.toBeNull();

    await user.click(screen.getByRole("link", { name: new RegExp(m.settings_day_start()) }));
    const column = await screen.findByRole("listbox", { name: m.settings_day_start() });
    const active = (): string =>
      document.getElementById(column.getAttribute("aria-activedescendant") ?? "")?.textContent ??
      "";
    expect(active()).toBe("오전 6시");
    column.focus();
    await user.keyboard("{ArrowUp}");
    await waitFor(() => expect(active()).toBe("오전 5시"));
    await user.click(screen.getByRole("button", { name: m.common_save() }));
    await waitFor(() => expect(mockState().weather.dayStart).toBe(5));
    await screen.findByRole("heading", { name: m.settings_title() });
    expect(await screen.findByText("오전 5시")).toBeTruthy();
  });
});

describe("app.design.88: the copy button of a new key", () => {
  const makeKey = async () => {
    serverIs();
    const opened = await openApp("/settings/tokens");
    await opened.user.type(
      await screen.findByRole("textbox", { name: m.tokens_create() }),
      "하나{Enter}",
    );
    await opened.user.type(
      await screen.findByRole("textbox", { name: m.tokens_form_name() }),
      "{Enter}",
    );
    await screen.findByText(m.tokens_issued_title());
    return opened;
  };

  test("app.design.88: a copy the device refused says how to copy by hand, and leaving then asks", async () => {
    const { user } = await makeKey();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("refused"));
    await user.click(screen.getByRole("button", { name: m.tokens_issued_copy() }));
    await screen.findByText(m.tokens_issued_copy_failed());
    expect(screen.getByRole("button", { name: m.tokens_issued_copy() })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.tokens_issued_close() }));
    await screen.findByRole("alertdialog", { name: m.tokens_leave_title() });
  });

  test("app.design.88: a copy says 복사했어요 on the button and is 복사 again two seconds later", async () => {
    const { user } = await makeKey();
    await user.click(screen.getByRole("button", { name: m.tokens_issued_copy() }));
    await screen.findByRole("button", { name: m.tokens_issued_copied() });
    await waitFor(
      () => expect(screen.getByRole("button", { name: m.tokens_issued_copy() })).toBeTruthy(),
      { timeout: 3_000 },
    );
  });
});

describe("app.design.89: the settings' frame while the app opens, and the steps of 가져오기", () => {
  test("app.design.89: a slow answer opens the settings on its head, with no shape of a card under it", async () => {
    serverIs();
    await openApp("/settings");
    await screen.findByRole("heading", { name: m.settings_title() });
    // the reads are let go after 31 days and the mark of who was signed in is kept: the app opens on the server's answer, in that person's frame
    await waitUntilSaved("whoami");
    await lastOpenedDaysAgo(31);
    serverTakesTime(1_500);
    await openApp("/settings", { frame: true });
    await waitFor(() => expect(document.querySelector("main[aria-busy]")).not.toBeNull());
    const frame = document.querySelector("main[aria-busy]") as HTMLElement;
    expect(within(frame).getByRole("heading", { name: m.settings_title() })).toBeTruthy();
    expect(frame.querySelector("[data-slot=skeleton]")).toBeNull();
    await settle(1_600);
  });

  test("app.design.89: 가져오기 opens on its first step of four, said by the dots over it", async () => {
    serverIs();
    await openApp("/settings/import");
    expect(
      await screen.findByRole("img", { name: m.backup_import_step({ at: 1, total: 4 }) }),
    ).toBeTruthy();
  });
});
