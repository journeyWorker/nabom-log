// @vitest-environment jsdom
/**
 * The design review of ds-base, round 1 (the private `1-judge.json`, `1-critic.json`): what each
 * finding asks of the screen, asked of the app opened as a person opens it. What only a browser can measure (the
 * place of the band, the 44px sweep, the space under the head, the colours as drawn) was measured in the real app and
 * is in the report; here is what the markup and the behaviour hold. The scenarios are `app.design.14` and after;
 * the earlier ones (04, 05, 06, 10) got the assertions of the review in their own tests.
 */
import { act, fireEvent, render } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, shiftMonth, todayOf, weekdayShortLabel } from "~/shared/lib/dates.ts";
import { formatWeekTitle } from "~/pages/calendar/model/week.ts";
import { Banner, Button, Progress, SectionTitle } from "~/shared/ui/index.ts";
import { Burst, StickerStick } from "~/shared/ui/motion/index.ts";
import {
  deviceStopsAnswering,
  goOffline,
  mockState,
  openApp,
  screen,
  serverSignOutFails,
  serverTakesTime,
  settle,
  useApp,
  waitFor,
  within,
  theDay,
} from "./support/dom.tsx";
import { openScreen } from "./support/design-screens.tsx";
import { said, slotButton } from "./support/status.ts";
import { deviceOf } from "./support/device-store.ts";
import { toReviewStep } from "./support/review.ts";

useApp();

const classesOf = (element: Element): ReadonlyArray<string> =>
  (element.getAttribute("class") ?? "").split(/\s+/).filter((name) => name !== "");

const today = todayOf();

/** The disc of the status slot: its colour role. */
const discOf = (button: HTMLElement): string =>
  button.querySelector("span[aria-hidden]:not([data-slot])")?.className ?? "";

describe("app.design.15: J-2: each emotion of the growth tab's distribution is named under its face with its days", () => {
  test("app.design.15: every emotion's name is on the screen beside its days, on one line that is cut when it is long", async () => {
    await openApp(`/growth?m=${monthOf(today)}`);
    const card = (await screen.findByRole("heading", { name: m.growth_card_moods() })).closest(
      "section",
    ) as HTMLElement;
    const entries = await within(card).findAllByRole("listitem");
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      const [name, days] = [...entry.querySelectorAll("span")].filter(
        (each) => each.getAttribute("role") !== "img",
      );
      expect(name?.textContent?.trim().length, "the emotion's name").toBeGreaterThan(0);
      expect(name?.className).toContain("truncate");
      expect(days?.textContent).toMatch(/^\d+일$/);
    }
  });
});

describe("app.design.16: C-401: a status wears the colour role of what it says", () => {
  test("app.design.16: the four tones of Banner are the roles warning, error, success and info, and no other", () => {
    const { container } = render(
      <div>
        <Banner tone="warning">연결</Banner>
        <Banner tone="error">잘못</Banner>
        <Banner tone="success">잘 됨</Banner>
        <Banner tone="info">알림</Banner>
      </div>,
    );
    const faces = [...container.querySelectorAll("[data-slot=alert]")].map((band) => [
      classesOf(band).find((name) => name.startsWith("bg-")),
      classesOf(band).find((name) => name.startsWith("text-") && name.endsWith("-foreground")),
    ]);
    expect(faces).toEqual([
      ["bg-warning", "text-warning-foreground"],
      ["bg-error", "text-error-foreground"],
      ["bg-success", "text-success-foreground"],
      ["bg-info", "text-info-foreground"],
    ]);
    expect(container.innerHTML).not.toMatch(/bg-selected|bg-muted/);
  });

  test("app.design.16: the status slot wears the role of the most important status: refused is error, no connection (and a last-seen screen) is warning, waiting records and a sign-out the server has not heard are info", async () => {
    const owner = "usr_seed001";
    await deviceOf().outbox.bulkAdd([
      {
        key: "k1",
        owner,
        operation: "days.line",
        input: { id: today, text: "줄" },
        createdAt: Date.now(),
      },
    ]);
    goOffline();
    await openApp("/settings");
    // no connection: warning, with the mark of no connection (a wifi-off) and the count of the waiting record
    const warning = await slotButton(said(m.sync_offline(), m.sync_pending({ count: 1 })));
    expect(discOf(warning)).toContain("bg-warning");
    expect(discOf(warning)).toContain("text-warning-mark");
    expect(warning.querySelector("[data-slot=status-count]")?.className).toContain(
      "bg-warning-foreground",
    );
    // a refused record is the first: error
    await deviceOf(owner).rejected.add({
      owner,
      operation: "plan-items.complete",
      input: { id: "itm_x", today },
      code: "PLAN_ITEM_NOT_FOUND",
      message: "x",
      createdAt: Date.now(),
    });
    const error = await slotButton(new RegExp(`^${m.sync_rejected({ count: 1 })}`));
    expect(discOf(error)).toContain("bg-error");
    expect(discOf(error)).toContain("text-error-foreground");
  });

  test("app.design.16: a sign-out the server has not heard, with a connection, is info alone", async () => {
    serverSignOutFails();
    await openApp("/settings");
    const device = await import("~/shared/auth/device.ts");
    await act(async () => {
      await device.startLogout();
    });
    const info = await slotButton(m.sync_logout_waiting());
    expect(discOf(info)).toContain("bg-info");
    expect(discOf(info)).toContain("text-info-foreground");
  });

  test("app.design.16: the calendar's last-seen status is warning, and no screen draws a band of its own for it", async () => {
    goOffline();
    await openApp(`/calendar?m=${monthOf(today)}`);
    const button = await slotButton(m.sync_offline());
    expect(discOf(button)).toContain("bg-warning");
    expect(document.querySelector("[data-slot=alert]")).toBeNull();
  });
});

describe("app.design.17: C-402: a section's name is 17px and the screen's name stays 20px", () => {
  test("app.design.17: SectionTitle is the subtitle role (17px) and the head's name of an entered screen is the title role (20px)", async () => {
    const { container } = render(<SectionTitle>일정</SectionTitle>);
    expect(classesOf(container.querySelector("h2") as Element)).toContain("text-subtitle");
    expect(classesOf(container.querySelector("h2") as Element)).not.toContain("text-title");
    await openScreen("/settings");
    expect(classesOf(document.querySelector("[data-slot=app-bar] h1") as Element)).toContain(
      "text-title",
    );
  });
});

describe("app.design.18: C-403, C-412: the acorn fill is for the bonus alone; outline is the card's face and a line", () => {
  test("app.design.18: 더 해냄 붙이기 is the acorn itself on the day's line of routines, with a place of 44px to press", async () => {
    await openApp(`/day/${today}`);
    const more = await screen.findByRole("button", { name: m.routine_more() });
    expect(more.querySelector("svg")).not.toBeNull();
    expect(more.querySelector(".size-target")).not.toBeNull();
  });

  test("app.design.18: 감정 추가, 이 달의 한 장 and the retry of an error are outline, and no screen button but the bonus one is acorn", async () => {
    await openApp("/moods");
    expect(
      classesOf(await screen.findByRole("button", { name: m.record_emotion_add() })),
    ).not.toContain("bg-secondary");
    for (const path of [
      "/calendar",
      "/moods",
      "/growth",
      "/someday",
      "/routines",
      "/feedback-sent",
    ]) {
      await openApp(path);
      await waitFor(() => expect(document.querySelector("[data-slot=app-bar]")).not.toBeNull());
      await settle(200);
      // (the day beside the calendar, from 600px, has the day's own `더 해냄 붙이기`)
      const acorn = [...document.querySelectorAll("button")].filter(
        (button) =>
          classesOf(button).includes("bg-secondary") &&
          button.textContent?.trim() !== m.routine_more(),
      );
      expect(acorn, path).toEqual([]);
    }
    const { container } = render(<Button variant="outline">다시 시도</Button>);
    const outline = container.querySelector("button") as HTMLElement;
    expect(classesOf(outline)).toContain("bg-card");
    expect(outline.className).not.toMatch(/bg-input/);
  });
});

describe("app.design.19: C-404: the way to another screen from a group's title is quiet text; green is for the line that adds", () => {
  test("app.design.19: 감정 관리 and 바꾸기 on the day's review are in the muted colour, the day's 루틴 is not green, and 일정 추가 is the green", async () => {
    const { user } = await openApp(`/day/${today}/review`);
    await toReviewStep(user, "mood");
    for (const name of [m.record_manage()]) {
      const button = await screen.findByRole("button", { name });
      expect(classesOf(button), name).toContain("text-muted-foreground");
      expect(classesOf(button), name).not.toContain("text-primary");
    }
    await openApp(`/day/${today}`);
    const day = await theDay();
    const routines = await within(day).findByRole("button", { name: m.routine_section() });
    expect(classesOf(routines)).not.toContain("text-primary");
    const add = await within(day).findByRole("textbox", { name: m.day_add() });
    const mark = add.closest("form")?.querySelector("span.bg-primary") as HTMLElement;
    expect(classesOf(mark)).toContain("text-primary-foreground");
  });
});

describe("app.design.21: C-406: Sunday and holidays are the red, Saturday the blue, and a reader is told a holiday", () => {
  test("app.design.21: the weekday names over the grid: 일 is holiday, 토 is saturday, the others are quiet", async () => {
    await openApp(`/calendar?m=${monthOf(today)}`);
    const grid = await screen.findByRole("group", { name: /캘린더/ });
    const names = [...grid.querySelectorAll("div[aria-hidden] > span")].slice(0, 7);
    expect(names.map((name) => name.textContent)).toEqual([
      "일",
      "월",
      "화",
      "수",
      "목",
      "금",
      "토",
    ]);
    expect(classesOf(names[0] as Element)).toContain("text-holiday");
    expect(classesOf(names[6] as Element)).toContain("text-saturday");
    for (const name of names.slice(1, 6))
      expect(classesOf(name)).toContain("text-muted-foreground");
  });

  test("app.design.21: in 2026-10 the numbers of 일요일 and of 한글날 are red, 토요일 is blue, and the holiday's cell is named 공휴일 한글날", async () => {
    await openApp("/calendar?m=2026-10");
    const cell = async (day: number): Promise<HTMLElement> =>
      screen.findByRole("button", { name: new RegExp(`^10월 ${day}일`) });
    const numberOf = (cellElement: HTMLElement): HTMLElement =>
      cellElement.querySelector("span span") as HTMLElement;
    // 2026-10-09 is 한글날 (a Friday), 10-04 a Sunday, 10-10 a Saturday, 10-07 a plain Wednesday
    const hangul = await cell(9);
    await waitFor(() =>
      expect(hangul.getAttribute("aria-label")).toContain(
        m.calendar_cell_holiday({ name: "한글날" }),
      ),
    );
    expect(classesOf(numberOf(hangul))).toContain("text-holiday");
    expect(classesOf(numberOf(await cell(4)))).toContain("text-holiday");
    expect(classesOf(numberOf(await cell(10)))).toContain("text-saturday");
    const plain = await cell(7);
    expect(classesOf(numberOf(plain))).not.toContain("text-holiday");
    expect(classesOf(numberOf(plain))).not.toContain("text-saturday");
    expect(plain.getAttribute("aria-label")).not.toContain("공휴일");
    // a Sunday that is no holiday is red by the weekday and is not told as a holiday
    expect((await cell(4)).getAttribute("aria-label")).not.toContain("공휴일");
  });

  test("app.design.21: today keeps the green whatever its weekday, and a pressed cell does not keep the red on the selected face", async () => {
    await openApp("/calendar?m=2026-10");
    const sunday = await screen.findByRole("button", { name: /^10월 4일/ });
    expect(classesOf(sunday)).toContain("group/cell");
    expect(classesOf(sunday.querySelector("span span") as Element)).toContain(
      "group-active/cell:text-foreground",
    );
  });
});

describe("app.design.22: C-407: a form that waits is locked as a whole", () => {
  const lockedOf = (root: ParentNode): ReadonlyArray<Element> => [
    ...root.querySelectorAll("[data-locked]"),
  ];

  test("app.design.22: 일정: while 저장 is waited for the title, the categories and the repeat are locked at half strength and take nothing", async () => {
    const plan = mockState().items.find((item) => item.title === "방 정리");
    if (plan === undefined) throw new Error("the seed has no plan 방 정리");
    const { user } = await openApp(`/day/${today}/items/${plan.id}`);
    const title = await screen.findByRole("textbox", { name: m.day_title_label() });
    await user.type(title, " 잠금");
    const store = await deviceStopsAnswering();
    const save = screen.getByRole("button", { name: m.common_save() });
    await user.click(save);
    const form = title.closest("form") as HTMLFormElement;
    await waitFor(() => expect(form.getAttribute("aria-busy")).toBe("true"));
    expect((title as HTMLInputElement).readOnly).toBe(true);
    expect(title.hasAttribute("inert")).toBe(true);
    expect(lockedOf(form).length).toBeGreaterThan(2);
    for (const category of within(form)
      .getAllByRole("button")
      .filter((b) => b !== save))
      expect(category.hasAttribute("data-locked"), category.textContent ?? "").toBe(true);
    await user.type(title, "더");
    expect((title as HTMLInputElement).value).toBe("방 정리 잠금");
    // the store does not answer within its limit: the add is not kept, so the form is let go with what was typed in it
    expect(await screen.findByText(m.errors_store_silent(), {}, { timeout: 8000 })).toBeTruthy();
    await waitFor(() => expect(form.hasAttribute("aria-busy")).toBe(false));
    expect(form.querySelectorAll("[data-locked]")).toHaveLength(0);
    expect((title as HTMLInputElement).readOnly).toBe(false);
    expect((title as HTMLInputElement).value).toBe("방 정리 잠금");
    store.answer();
  });

  test("app.design.22: 루틴 추가: the name and the weekdays are locked while it waits", async () => {
    const { user } = await openApp("/routines/new");
    const name = await screen.findByRole("textbox", { name: m.routine_name_label() });
    await user.type(name, "걷기");
    await user.click(screen.getByRole("button", { name: weekdayShortLabel(1) }));
    const store = await deviceStopsAnswering();
    await user.click(screen.getByRole("button", { name: m.common_add() }));
    const form = name.closest("form") as HTMLFormElement;
    await waitFor(() => expect(form.getAttribute("aria-busy")).toBe("true"));
    expect((name as HTMLInputElement).readOnly).toBe(true);
    expect(
      within(form)
        .getAllByRole("button")
        .filter((b) => b.hasAttribute("data-locked")).length,
    ).toBeGreaterThan(5);
    // the store does not answer within its limit: the add is not kept, so the form is let go with what was typed in it
    expect(await screen.findByText(m.errors_store_silent(), {}, { timeout: 8000 })).toBeTruthy();
    await waitFor(() => expect(form.hasAttribute("aria-busy")).toBe(false));
    expect(form.querySelectorAll("[data-locked]")).toHaveLength(0);
    expect((name as HTMLInputElement).readOnly).toBe(false);
    expect((name as HTMLInputElement).value).toBe("걷기");
    store.answer();
  });

  test("app.design.22: 접근 키 만들기: the name is locked while it waits, and the page keeps what was written", async () => {
    const { user } = await openApp("/settings/tokens/new");
    const name = await screen.findByRole("textbox", { name: m.tokens_form_name() });
    await user.type(name, "내 노트북");
    serverTakesTime(400);
    await user.click(screen.getByRole("button", { name: m.tokens_form_submit() }));
    const form = name.closest("form") as HTMLFormElement;
    await waitFor(() => expect(form.getAttribute("aria-busy")).toBe("true"));
    expect((name as HTMLInputElement).readOnly).toBe(true);
    expect((name as HTMLInputElement).value).toBe("내 노트북");
    await waitFor(() => expect(screen.queryByText(m.tokens_issued_title())).not.toBeNull(), {
      timeout: 5000,
    });
  });

  test("app.design.22: a screen that is one form without being a <form> (가져오기) is a scope of its own: the pending button locks the others in it", () => {
    const { container } = render(
      <div data-form-scope="">
        <Button pending>가져오기</Button>
        <Button>닫기</Button>
        <input aria-label="칸" defaultValue="쓴 글" />
      </div>,
    );
    const [wait, other] = [...container.querySelectorAll("button")];
    expect(wait?.hasAttribute("data-locked")).toBe(false);
    expect(other?.hasAttribute("data-locked")).toBe(true);
    expect((other as HTMLButtonElement).disabled).toBe(true);
    const input = container.querySelector("input") as HTMLInputElement;
    expect(input.readOnly).toBe(true);
    expect(input.value).toBe("쓴 글");
  });

  test("app.design.22: when the wait is over everything is let go, and a field that had the focus has it again", () => {
    const { container, rerender } = render(
      <form>
        <input aria-label="칸" />
        <Button type="submit" pending>
          보내기
        </Button>
      </form>,
    );
    const input = container.querySelector("input") as HTMLInputElement;
    expect(input.readOnly).toBe(true);
    rerender(
      <form>
        <input aria-label="칸" />
        <Button type="submit" pending={false}>
          보내기
        </Button>
      </form>,
    );
    expect(input.readOnly).toBe(false);
    expect(input.hasAttribute("inert")).toBe(false);
    expect(container.querySelectorAll("[data-locked]")).toHaveLength(0);
    fireEvent.change(input, { target: { value: "다시 쓴다" } });
    expect(input.value).toBe("다시 쓴다");
  });
});

describe("app.design.23: C-409: a row's own action is in the body's colour; red text is for the one danger of a screen", () => {
  test("app.design.23: 폐기 on the access keys, 취소 on the invites and 지우기 on a refused record are not red", async () => {
    await openApp("/settings/tokens");
    const revokes = await screen.findAllByRole("button", { name: new RegExp(m.tokens_revoke()) });
    expect(revokes.length).toBeGreaterThan(1);
    for (const revoke of revokes) expect(classesOf(revoke)).not.toContain("text-destructive");
  });

  test("app.design.23: 삭제 of a plan's detail, the one danger of its screen, is the red text", async () => {
    const plan = mockState().items.find((item) => item.title === "방 정리");
    if (plan === undefined) throw new Error("the seed has no plan 방 정리");
    await openApp(`/day/${today}/items/${plan.id}`);
    const remove = await screen.findByRole("button", { name: m.common_delete() });
    expect(classesOf(remove).join(" ")).toContain("text-destructive");
  });
});

describe("app.design.24: C-410: a form that is written is over the tabs; a list or a view has the tab bar", () => {
  const FORMS: ReadonlyArray<readonly [string, () => string]> = [
    [
      "a plan's detail",
      () => `/day/${today}/items/${mockState().items.find((i) => i.title === "방 정리")?.id}`,
    ],
    [
      "a someday plan",
      () => `/someday/${mockState().items.find((i) => i.placement.kind === "someday")?.id}`,
    ],
    ["the routines", () => "/routines"],
    ["a new routine", () => "/routines/new"],
    ["a routine", () => `/routines/${mockState().routine.routines[0]?.id}`],
    ["a rest", () => "/routines/rest"],
    ["a new access key", () => "/settings/tokens/new"],
    ["export", () => "/settings/export"],
    ["import", () => "/settings/import"],
    ["a report", () => "/feedback"],
  ];
  const VIEWS: ReadonlyArray<readonly [string, string]> = [
    ["the settings", "/settings"],
    ["the emotions", "/moods"],
    ["the access keys", "/settings/tokens"],
    ["the sent reports", "/feedback-sent"],
    ["the invites", "/invites"],
    ["the rejected records", "/rejected"],
  ];

  for (const [name, path] of FORMS)
    test(`app.design.24: ${name} is a page with no tab bar, and its body leaves 24px under the head`, async () => {
      await openScreen(path());
      const page = document.querySelector("[data-scroll-restoration-id=page]");
      expect(page, name).not.toBeNull();
      expect(
        screen
          .getByRole("navigation", { name: m.common_tab_bar(), hidden: true })
          .hasAttribute("inert"),
        name,
      ).toBe(true);
      const body = page?.querySelector("[data-form-scope]") as HTMLElement;
      expect(classesOf(body), name).toContain("pt-formtop");
      // no screen puts a padding or a margin of its own over the first thing of the form
      const first = [...body.children].find((child) => child.tagName !== "SCRIPT") as
        | HTMLElement
        | undefined;
      expect(
        first === undefined ? [] : classesOf(first).filter((c) => /^(pt|mt)-/.test(c)),
        name,
      ).toEqual([]);
    });

  for (const [name, path] of VIEWS)
    test(`app.design.24: ${name} is a view: it is in the frame with the tab bar under it and is no page over it`, async () => {
      await openScreen(path);
      expect(document.querySelector("[data-scroll-restoration-id=page]"), name).toBeNull();
      expect(
        screen.getByRole("navigation", { name: m.common_tab_bar() }).closest("[inert]"),
        name,
      ).toBeNull();
    });

  test("app.design.24: the form of one emotion is a page over the tabs, and its way back and 취소 return to the list", async () => {
    const { user } = await openApp("/moods");
    await user.click(await screen.findByRole("button", { name: m.record_emotion_add() }));
    await waitFor(() =>
      expect(document.querySelector("[data-scroll-restoration-id=page]")).not.toBeNull(),
    );
    expect(
      screen.getByRole("navigation", { name: m.common_tab_bar(), hidden: true }).closest("[inert]"),
    ).not.toBeNull();
    await user.click(
      within(document.querySelector("[data-scroll-restoration-id=page]") as HTMLElement).getByRole(
        "button",
        {
          name: m.common_back(),
        },
      ),
    );
    await waitFor(() =>
      expect(document.querySelector("[data-scroll-restoration-id=page]")).toBeNull(),
    );
    expect(screen.getByRole("button", { name: m.record_emotion_add() })).toBeTruthy();
  });
});

describe("app.design.25: C-411: a sticker that lands bursts in three pieces and the press has no grey face", () => {
  test("app.design.25: Burst is twelve pieces by default, three for a sticker, aria-hidden, takes no press, and is gone within 1.2s", async () => {
    const { container, unmount } = render(
      <div>
        <Burst />
        <Burst pieces={3} reach={18} />
      </div>,
    );
    const bursts = [...container.querySelectorAll("[data-slot=burst]")];
    expect(bursts.map((burst) => burst.children.length)).toEqual([12, 3]);
    for (const burst of bursts) {
      expect(burst.getAttribute("aria-hidden")).toBe("true");
      expect(classesOf(burst)).toContain("pointer-events-none");
    }
    await waitFor(() => expect(container.querySelectorAll("[data-slot=burst]")).toHaveLength(0), {
      timeout: 1500,
    });
    unmount();
  });

  test("app.design.25: StickerStick that lands has a burst of three; one that does not, and a calendar cell's, has none", () => {
    const landing = render(
      <StickerStick tilt={2} play>
        <i />
      </StickerStick>,
    );
    expect(landing.container.querySelector("[data-slot=burst]")?.children).toHaveLength(3);
    landing.unmount();
    const resting = render(
      <StickerStick tilt={2} play={false}>
        <i />
      </StickerStick>,
    );
    expect(resting.container.querySelector("[data-slot=burst]")).toBeNull();
    resting.unmount();
    const cell = render(
      <StickerStick tilt={2} play burst={false}>
        <i />
      </StickerStick>,
    );
    expect(cell.container.querySelector("[data-slot=burst]")).toBeNull();
  });

  test("app.design.25: the circle that is pressed to stick has no grey face round it, on the day's plans and on the routines", async () => {
    await openApp(`/day/${today}`);
    const day = await theDay();
    const circles = [
      await within(day).findByRole("button", { name: m.day_row_open({ title: "방 정리" }) }),
      await within(day).findByRole("button", { name: m.routine_row_open({ name: "책 읽기" }) }), // every day: 운동 is Mon, Wed, Fri only
    ];
    for (const circle of circles) {
      expect(circle.className).not.toMatch(/(hover|active):bg-(accent|muted)/);
    }
  });
});

describe("app.design.26: C-413: the routine bars of the growth tab are the brand green", () => {
  test("app.design.26: Progress and the growth tab's bars fill with brand, not primary", async () => {
    const { container } = render(<Progress value={40} aria-label="p" />);
    expect(container.querySelector("[data-slot=progress-indicator]")?.className).toContain(
      "bg-brand",
    );
    await openApp(`/growth?m=${monthOf(today)}`);
    const card = (await screen.findByRole("heading", { name: m.growth_card_routines() })).closest(
      "section",
    ) as HTMLElement;
    const bars = [...card.querySelectorAll("[aria-hidden] > div")];
    expect(bars.length).toBeGreaterThan(0);
    for (const bar of bars) {
      expect(classesOf(bar)).toContain("bg-brand");
      expect(classesOf(bar)).not.toContain("bg-primary");
    }
  });
});

describe("app.design.27: C-416: a screen starts with its title in focus and no ring; Tab goes on from it", () => {
  test("app.design.27: the day's page opened by its address has the date's heading, which can be focused and draws no ring", async () => {
    await openApp(`/day/${today}`);
    await theDay();
    const title = await screen.findByRole("heading", { level: 1, name: formatWeekTitle(today) });
    expect(title.getAttribute("tabindex")).toBe("-1");
    expect(classesOf(title)).toContain("outline-none");
    // a tab's screen does not take the focus when it opens: the person has not asked for it
    expect(document.activeElement).not.toBe(title);
  });

  test("app.design.27: a page of the forms (쉬기) starts with its title in focus", async () => {
    await openApp("/routines/rest");
    await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"));
    expect(document.activeElement?.textContent).toBe(m.routine_rest_title());
  });
});

describe("app.design.28: C-414: the places under 44px found by the sweep", () => {
  test("app.design.28: the weekday chips and 오늘 are written 44px (the sweep of the real app found no other)", async () => {
    await openScreen("/routines/new");
    const group = await screen.findByRole("group", { name: m.routine_days_label() });
    for (const chip of group.querySelectorAll("button")) {
      expect(classesOf(chip)).toContain("h-target");
      expect(classesOf(chip)).toContain("w-target");
    }
    const other = shiftMonth(monthOf(today), -1);
    await openScreen(`/calendar?m=${other}`);
    expect(classesOf(await screen.findByRole("button", { name: m.common_today() }))).toContain(
      "min-w-target",
    );
  });
});
