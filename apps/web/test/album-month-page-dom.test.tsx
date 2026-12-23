// @vitest-environment jsdom
import { beforeEach, expect, test } from "vite-plus/test";
import { characters } from "~/shared/brand/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, partsOf, shiftMonth, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import { plan } from "./support/day-world.ts";
import {
  device,
  openApp,
  screen,
  serverIs,
  settle,
  useApp,
  waitFor,
  within,
  type Opened,
} from "./support/dom.tsx";

useApp();

const thisMonth = monthOf(todayOf());
const lastMonth = shiftMonth(thisMonth, -1);
const olderMonth = shiftMonth(thisMonth, -2);
const pair = { name: m.growth_month_page_pair() };
const folder = { name: m.growth_month_page_open() };
const { sit, jump } = characters.redPanda;
type User = Opened["user"];

beforeEach(() => {
  serverIs({
    empty: true,
    seed: (state) => {
      state.items.push(
        plan(todayOf(), "오늘 일정"),
        plan(`${lastMonth}-05`, "지난달 산책"),
        plan(`${lastMonth}-10`, "지난달 장보기"),
        plan(`${lastMonth}-15`, "지난달 운동"),
        plan(`${olderMonth}-15`, "지지난달 산책"),
      );
    },
  });
});

const openPage = async (user: User, month: YearMonth): Promise<HTMLElement> => {
  await user.click(await screen.findByRole("button", folder));
  const page = screen.getByRole("dialog", {
    name: m.growth_month_page_title({ month: partsOf(`${month}-01`).month }),
  });
  expect(within(page).getByText(m.growth_month_page_green())).toBeTruthy();
  return within(page).getByRole("img", pair);
};

const shows = (pictures: HTMLElement, source: string): boolean =>
  [...pictures.querySelectorAll("img")].some((image) => image.getAttribute("src") === source);

// Watch the drawing throughout a full jump window, not just after it would have landed.
const staysSeated = async (pictures: HTMLElement): Promise<void> => {
  const frames: Array<string | null> = [];
  const observer = new MutationObserver((records) => {
    for (const { oldValue, target } of records)
      if (target instanceof HTMLImageElement) frames.push(oldValue, target.getAttribute("src"));
  });
  observer.observe(pictures, { subtree: true, attributeFilter: ["src"], attributeOldValue: true });
  try {
    expect(shows(pictures, sit)).toBe(true);
    await settle(250);
    await settle(550);
    expect(frames).not.toContain(jump);
    expect(shows(pictures, sit)).toBe(true);
  } finally {
    observer.disconnect();
  }
};

test("insight.banner.12: the album offers a page for last month but not this month", async () => {
  const { user } = await openApp("/album");
  expect(screen.queryByRole("button", folder)).toBeNull();
  await user.click(screen.getByRole("button", { name: m.common_prev_month() }));
  expect(await screen.findByRole("button", folder)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: m.common_next_month() }));
  await waitFor(() => expect(screen.queryByRole("button", folder)).toBeNull());
});

test("insight.banner.13: on first opening the red panda sits, jumps once, and sits again", async () => {
  const { user } = await openApp(`/album?m=${lastMonth}`);
  const pictures = await openPage(user, lastMonth);
  expect(shows(pictures, sit)).toBe(true);
  await waitFor(() => expect(shows(pictures, jump)).toBe(true));
  await waitFor(() => expect(shows(pictures, sit)).toBe(true));
  await staysSeated(pictures);
});

test("insight.banner.14: with reduced motion the page opens and the red panda stays seated", async () => {
  device.reduceMotion(true);
  const { user } = await openApp(`/album?m=${lastMonth}`);
  await staysSeated(await openPage(user, lastMonth));
});

test("insight.banner.15: a viewed month stays seated across openings and restarts; a new month jumps", async () => {
  const { user } = await openApp(`/album?m=${lastMonth}`);
  await openPage(user, lastMonth);
  await user.click(screen.getByRole("button", { name: m.common_close() }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await staysSeated(await openPage(user, lastMonth));

  const reopened = await openApp(`/album?m=${lastMonth}`);
  await staysSeated(await openPage(reopened.user, lastMonth));
  await reopened.user.click(screen.getByRole("button", { name: m.common_close() }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await reopened.user.click(screen.getByRole("button", { name: m.common_prev_month() }));
  const pictures = await openPage(reopened.user, olderMonth);
  await waitFor(() => expect(shows(pictures, jump)).toBe(true));
}, 30_000);
