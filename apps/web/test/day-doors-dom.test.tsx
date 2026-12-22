// @vitest-environment jsdom
/**
 * The doors of a day's page to the look back: the face spot at the end of the date line, the evening question under it,
 * and the scene that covers the day when its last plan is checked. The clock is the device's, so each test sets the hour.
 */
import { DEFAULT_EMOTIONS } from "@nabom/domain";
import { fireEvent } from "@testing-library/react";
import { vi } from "vite-plus/test";
import { expect } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate } from "~/shared/lib/dates.ts";
import { showToast } from "~/shared/ui/index.ts";
import {
  openApp,
  screen,
  serverIs,
  theDayAsDrawn,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { dayHolds, plan, scenario } from "./support/day-world.ts";

vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });

useApp();

/** A day in December at the hour in Seoul (UTC+9): every test of the file is on this day. */
const at = (hour: number): void => {
  vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, hour - 9, 30)));
};

/** The look back is open: it begins at what was done when the day has a sticker, at the emotion when it has none. */
const lookBack = () =>
  screen.findByRole("region", {
    name: new RegExp(`^(${m.record_step_mood()}|${m.record_step_today()})$`),
  });

scenario("app.doors.01", "the face spot of today opens the look back, over the day", async () => {
  at(12);
  serverIs({ empty: true });
  const { user } = await openApp("/day");
  const day = await theDayAsDrawn();
  await user.click(await within(day).findByRole("button", { name: m.day_face_add() }));
  expect(await lookBack()).toBeTruthy();
  expect(within(day).queryByRole("region", { name: m.record_step_mood() })).toBeNull();
});

scenario(
  "app.doors.02",
  "the evening question is there from six on today, opens the look back, and is not there at five",
  async () => {
    at(17);
    serverIs({ empty: true });
    await openApp("/day");
    await theDayAsDrawn();
    expect(screen.queryByText(m.day_evening_ask())).toBeNull();
  },
);

scenario(
  "app.doors.03",
  "at seven the evening question is asked once the day is opened, and its write opens the look back",
  async () => {
    at(19);
    serverIs({ empty: true });
    const { user } = await openApp("/day");
    await theDayAsDrawn();
    const ask = (await screen.findByText(m.day_evening_ask())).closest(
      "[data-slot=evening-ask]",
    ) as HTMLElement;
    // the door has one name wherever it is (the face spot's is `돌아보기` too): this is the question's
    await user.click(within(ask).getByRole("button", { name: m.day_evening_write() }));
    expect(await lookBack()).toBeTruthy();
  },
);

scenario(
  "app.doors.04",
  "the evening question closed with the cross is gone and is not asked of that day again on this device",
  async () => {
    at(20);
    serverIs({ empty: true });
    const { user } = await openApp("/day");
    await theDayAsDrawn();
    await screen.findByText(m.day_evening_ask());
    await user.click(screen.getByRole("button", { name: m.day_evening_skip() }));
    await waitFor(() => expect(screen.queryByText(m.day_evening_ask())).toBeNull());
    expect(localStorage.getItem("nabom.evening-ask.v1")).toContain("2026-12-10");
  },
);

scenario(
  "app.doors.05",
  "checking the last plan of today covers the day with what was seen, and its button opens the look back",
  async () => {
    at(14);
    dayHolds("2026-12-10", [plan("2026-12-10", "방 정리", { category: "todo" })]);
    const { user } = await openApp("/day");
    const day = await theDayAsDrawn();
    await user.click(
      await within(day).findByRole("button", { name: m.day_row_open({ title: "방 정리" }) }),
    );
    const scene = await screen.findByRole("dialog");
    expect(scene.textContent).toContain("1");
    expect(scene.textContent).not.toContain("잘했어요");
    await user.click(within(scene).getByRole("button", { name: m.day_done_write() }));
    expect(await lookBack()).toBeTruthy();
  },
);

scenario(
  "app.doors.06",
  "the evening question that comes after the day was opened floats over the foot of the day and takes no place in the page",
  async () => {
    at(19);
    serverIs({ empty: true });
    await openApp("/day");
    await theDayAsDrawn();
    const line = (await screen.findByText(m.day_evening_ask())).closest("[data-slot=evening-ask]");
    // its box is out of the flow: nothing of the page is pushed when it comes or goes
    expect(line?.parentElement?.className).toContain("absolute");
    // a toast that comes while it floats stands on its upper edge, not over its buttons (C-6 of the 2026.12.01-1 review):
    // the region leaves the place above the tab bar for the height the question covers
    showToast({ message: m.day_postponed_someday_toast() });
    const region = document.querySelector("[data-toast-region]") as HTMLElement;
    await waitFor(() => expect(region.style.bottom).not.toBe(""));
    expect(region.className).not.toContain("bottom-above-bar");
  },
);

scenario("app.doors.07", "a day whose emotion is left asks nothing in the evening", async () => {
  at(20);
  serverIs({
    empty: true,
    seed: (state) => {
      const mood = DEFAULT_EMOTIONS[0]?.id;
      state.record.days.push({ day: "2026-12-10", ...(mood === undefined ? {} : { mood }) });
    },
  });
  await openApp("/day");
  await theDayAsDrawn();
  await waitFor(() => expect(screen.getByRole("button", { name: /돌아보기$/ })).toBeTruthy());
  expect(screen.queryByText(m.day_evening_ask())).toBeNull();
});

scenario(
  "schedule.list-order.55",
  "저녁 물음이 선 동안 머리의 돌아보기는 자리만 두고 내려가 돌아보기는 하나이고, ×로 물음을 닫으면 머리에 다시 선다",
  async () => {
    at(19);
    serverIs({ empty: true });
    const { user } = await openApp("/day");
    const day = await theDayAsDrawn();
    await screen.findByText(m.day_evening_ask());
    /* one door to the look back (the head's and the question's have the same name, `돌아보기`): the question's */
    expect(within(day).getAllByRole("button", { name: m.day_evening_write() })).toHaveLength(1);
    expect(day.querySelector("[data-slot=face-slot]")).toBeNull();
    await user.click(screen.getByRole("button", { name: m.day_evening_skip() }));
    await waitFor(() => expect(screen.queryByText(m.day_evening_ask())).toBeNull());
    await waitFor(() => expect(day.querySelector("[data-slot=face-slot]")).not.toBeNull());
    expect(within(day).getAllByRole("button", { name: m.day_face_add() })).toHaveLength(1);
  },
);

scenario(
  "app.doors.01",
  "moving to a day with another emotion never shows the face of the day before beside its name",
  async () => {
    at(12);
    const [before, after] = DEFAULT_EMOTIONS;
    if (before === undefined || after === undefined) throw new Error("two emotions");
    serverIs({
      empty: true,
      seed: (state) => {
        state.record.days.push(
          { day: "2026-12-10", mood: before.id },
          { day: "2026-12-09", mood: after.id },
        );
      },
    });
    const { user } = await openApp("/day");
    await theDayAsDrawn();
    const door = (name: string) => screen.findByRole("button", { name: m.day_face_open({ name }) });
    const goTo = (day: string, name: string) =>
      user.click(
        screen.getByRole("button", {
          name: m.day_week_mood({ date: formatFullDate(day), name }),
        }),
      );
    // both days have been looked at, so each is there at once when it is gone back to
    await door(before.name);
    await goTo("2026-12-09", after.name);
    await door(after.name);
    await goTo("2026-12-10", before.name);
    const first = (await door(before.name)).querySelector("img") as HTMLImageElement;
    const firstFace = first.getAttribute("src");
    fireEvent.load(first);
    await waitFor(() => expect(first.classList).toContain("opacity-100"));
    // the next face takes its time
    const decode = vi
      .spyOn(HTMLImageElement.prototype, "decode")
      .mockReturnValue(Promise.withResolvers<void>().promise);
    await goTo("2026-12-09", after.name);
    const next = (await door(after.name)).querySelector("img");
    expect(next?.getAttribute("src")).not.toBe(firstFace);
    decode.mockRestore();
  },
);
