// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import { characters } from "~/shared/brand/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import {
  device,
  openApp,
  screen,
  settle,
  theDay,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";

useApp();

const today = todayOf();
const dayPage = (date = today) => `/day/${date}`;
/** 똥구리 beside an acorn: the picture of it waving, which nothing else in the app shows. */
const visit = () =>
  document.querySelector<HTMLImageElement>(`img[src="${characters.ttongguri.wave}"]`);
const MOMENT = 1600;

/** The routine rows have their answer and the plans of the day are there. */
const ready = async () => {
  await theDay();
  await screen.findByRole("button", { name: m.routine_row_open({ name: "책 읽기" }) });
  await screen.findByRole("button", { name: m.day_row_open({ title: "방 정리" }) });
};

/** A routine that has no occurrence on `today`: a routine of the seed on a day that is not one of its days. */
const stickMore = async (user: Awaited<ReturnType<typeof openApp>>["user"]) => {
  await user.click(await screen.findByRole("button", { name: m.routine_more() }));
  const sheet = await screen.findByRole("dialog", { name: m.routine_more_title() });
  const [first] = within(sheet).getAllByRole("button");
  await user.click(first as HTMLElement);
};

describe("routine.more.10: ttongguri beside a bonus sticker", () => {
  test("routine.more.10: the moment an acorn is stuck from 더 해냄 붙이기 ttongguri comes beside it and leaves, and the acorns that were there when the page opened bring none", async () => {
    const { user } = await openApp(dayPage());
    await ready();
    expect(visit()).toBeNull();
    await stickMore(user);
    await waitFor(() => expect(visit()).not.toBeNull());
    expect(document.querySelectorAll(`img[src="${characters.ttongguri.wave}"]`).length).toBe(1);
    // it leaves after a moment
    await waitFor(() => expect(visit()).toBeNull(), { timeout: MOMENT + 2000 });
  });

  test("routine.more.10: the moment a plan of a day to come is done early ttongguri comes beside its acorn", async () => {
    const tomorrow = addDays(today, 1);
    const { user } = await openApp(dayPage(tomorrow));
    const row = await screen.findByRole("button", {
      name: m.day_row_open({ title: "세탁소 맡긴 옷 찾기" }),
    });
    expect(visit()).toBeNull();
    await user.click(row);
    await screen.findByRole("button", { name: m.day_row_done({ title: "세탁소 맡긴 옷 찾기" }) });
    await waitFor(() => expect(visit()).not.toBeNull());
  });
});

describe("routine.more.11: what brings no ttongguri", () => {
  test("routine.more.11: sticking a routine sticker, doing a plan on its day and postponing one show none, and the acorn the day already had on opening neither", async () => {
    const { user } = await openApp(dayPage());
    await ready();
    // the day was opened with an early plan done (책 30쪽 읽기): it is not new
    await settle(600);
    expect(visit()).toBeNull();
    await user.click(screen.getByRole("button", { name: m.routine_row_open({ name: "책 읽기" }) }));
    await screen.findByRole("button", { name: m.routine_row_done({ name: "책 읽기" }) });
    await settle(500);
    expect(visit()).toBeNull();
    await user.click(screen.getByRole("button", { name: m.day_row_open({ title: "방 정리" }) }));
    await screen.findByRole("button", { name: m.day_row_done({ title: "방 정리" }) });
    await settle(500);
    expect(visit()).toBeNull();
    await user.click(screen.getByRole("button", { name: m.day_detail({ title: "엄마랑 통화" }) }));
    await user.click(await screen.findByRole("button", { name: m.day_postpone() }));
    await user.click(
      await screen.findByRole("button", { name: new RegExp(`^${m.deferral_tomorrow()}`) }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: m.day_row_open({ title: "엄마랑 통화" }) }),
      ).toBeNull(),
    );
    await settle(500);
    expect(visit()).toBeNull();
  });
});

describe("routine.more.12: ttongguri with motion reduced", () => {
  test("routine.more.12: with the device set to reduce motion the picture comes and goes without the wave", async () => {
    device.reduceMotion(true);
    const { user } = await openApp(dayPage());
    await ready();
    await stickMore(user);
    await waitFor(() => expect(visit()).not.toBeNull());
    const frame = visit()?.parentElement as HTMLElement;
    // nothing starts it at nothing and nothing turns it
    expect(frame.style.opacity).not.toBe("0");
    expect(frame.style.transform).toBe("");
    await waitFor(() => expect(visit()).toBeNull(), { timeout: MOMENT + 2000 });
  });
});
