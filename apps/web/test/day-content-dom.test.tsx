// @vitest-environment jsdom
/** What the phone's day says in its head and its rows: what today is at, the day's pictures, and where a plan is. */
import type { PlanItemState } from "@nabom/domain";
import { afterEach, beforeEach, expect, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import {
  mockState,
  openApp,
  screen,
  serverIs,
  theDay,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { plan, scenario } from "./support/day-world.ts";

useApp();

const TODAY = "2026-12-22";

beforeEach(() => vi.setSystemTime(new Date(`${TODAY}T14:20:00+09:00`)));
afterEach(() => vi.useRealTimers());

const timed = (
  title: string,
  start: string,
  end: string,
  extra: Partial<PlanItemState> = {},
): PlanItemState => plan(TODAY, title, { when: { kind: "timed", start, end }, ...extra });

const holds = (items: ReadonlyArray<PlanItemState>, photos = 0): void => {
  serverIs({
    empty: true,
    seed: (state) => {
      state.items = [...items];
      state.record.photos = Array.from({ length: photos }, (_, order) => ({
        id: `pho_0198f000-0000-7000-8000-00000000000${order}`,
        day: TODAY,
        order: order + 1,
      }));
      state.record.uploads = state.record.photos.map((photo) => photo.id);
    },
  });
};

const summaryOf = (day: HTMLElement) => {
  const line = day.querySelector<HTMLElement>("[data-part=done]")?.closest("p");
  return {
    drawn: line?.querySelector("[aria-hidden]")?.textContent,
    said: line?.querySelector(".sr-only")?.textContent,
  };
};
const planLine = (day: HTMLElement): string | undefined =>
  day.querySelector("[data-slot=plan-now]")?.textContent ?? undefined;

scenario(
  "schedule.day-scroll.11",
  "the date line says what today is at beside what was done, and drops it once no plan at a time is left",
  async () => {
    holds([
      timed("치과 검진", "10:00", "11:00", { outcome: "done", doneOn: TODAY }),
      timed("독서 모임", "13:30", "15:00"),
      timed("미룬 상담", "14:00", "15:00", {
        movedTo: { kind: "date", on: "2026-12-23" },
      }),
      timed("은행 상담", "15:30", "16:30"),
      plan(TODAY, "우체국 들르기"),
      plan("2026-12-26", "선물 포장", { outcome: "done", doneOn: TODAY }),
    ]);
    const { user } = await openApp("/day");
    const day = await theDay(TODAY);
    await waitFor(() => expect(planLine(day)).toBe(m.day_plan_now({ title: "독서 모임" })));
    const done = m.day_summary_done({ total: 4, done: 1 });
    const rest = `${m.day_summary_postponed({ count: 1 })} · ${m.day_summary_bonus({ count: 1 })}`;
    /* beside the plan only what was done is drawn; a reader is told the rest too */
    await waitFor(() => expect(summaryOf(day).drawn).toBe(done));
    expect(summaryOf(day).said).toBe(`${done} · ${rest}`);

    await user.click(
      within(day).getByRole("button", { name: m.day_row_open({ title: "독서 모임" }) }),
    );
    await waitFor(() => expect(planLine(day)).toBe(m.day_plan_next({ title: "은행 상담" })));

    await user.click(
      within(day).getByRole("button", { name: m.day_row_open({ title: "은행 상담" }) }),
    );
    await waitFor(() => expect(planLine(day)).toBeUndefined());
    /* with nothing to say after it the line is what it was: every part is drawn */
    await waitFor(() =>
      expect(summaryOf(day).drawn).toBe(`${m.day_summary_done({ total: 4, done: 3 })} · ${rest}`),
    );
  },
);

const strip = (day: HTMLElement): Promise<HTMLElement> =>
  waitFor(() => {
    const list = day.querySelector<HTMLElement>("[data-slot=day-photos]");
    if (list === null) throw new Error("no photo strip yet");
    return list;
  });

scenario(
  "schedule.day-scroll.13",
  "a picture of the row opens that picture large, with 떼기 and 사진 추가, and 떼기 takes it off the day",
  async () => {
    holds([], 2);
    const { user } = await openApp("/day");
    const day = await theDay(TODAY);
    const pictures = await strip(day);
    await user.click(
      await within(pictures).findByRole("button", { name: m.record_photo_open({ n: 2 }) }),
    );
    const viewer = await screen.findByRole("dialog", { name: m.record_photo_viewer() });
    expect(within(viewer).getByText(m.record_photo_position({ n: 2, total: 2 }))).toBeTruthy();
    expect(within(viewer).getByRole("button", { name: m.record_photo_add() })).toBeTruthy();
    const second = mockState().record.photos[1]?.id;
    await user.click(within(viewer).getByRole("button", { name: m.record_photo_detach() }));
    await waitFor(() => expect(pictures.querySelectorAll("li")).toHaveLength(1));
    await waitFor(() =>
      expect(mockState().record.photos.map((photo) => photo.id)).not.toContain(second),
    );
    expect(await screen.findByText(m.record_photo_detached())).toBeTruthy();
  },
);

scenario(
  "schedule.day-scroll.13",
  "a picture taken off the row and put back with 되돌리기 is where it was",
  async () => {
    holds([], 2);
    const { user } = await openApp("/day");
    const pictures = await strip(await theDay(TODAY));
    const first = mockState().record.photos.toSorted((a, b) => a.order - b.order)[0];
    if (first === undefined) throw new Error("the first picture");
    const { id, order } = first;
    await user.click(
      await within(pictures).findByRole("button", { name: m.record_photo_open({ n: 1 }) }),
    );
    const viewer = await screen.findByRole("dialog", { name: m.record_photo_viewer() });
    await user.click(within(viewer).getByRole("button", { name: m.record_photo_detach() }));
    await waitFor(() => expect(pictures.querySelectorAll("li")).toHaveLength(1));
    await user.click(await screen.findByRole("button", { name: m.common_undo() }));
    await waitFor(() => expect(pictures.querySelectorAll("li")).toHaveLength(2));
    await waitFor(() =>
      expect(mockState().record.photos.find((photo) => photo.id === id)?.order).toBe(order),
    );
  },
);

scenario(
  "schedule.day-scroll.15",
  "a row of a plan at a time says where it is after its time, and a reader is told both",
  async () => {
    holds([
      timed("치과 검진", "10:00", "11:00", { place: { text: "합정역 치과" } }),
      timed("은행 상담", "15:30", "16:30"),
      plan(TODAY, "우체국 들르기", { place: { text: "연남 우체국" } }),
    ]);
    await openApp("/day");
    const day = await theDay(TODAY);
    const told = (title: string): string | undefined => {
      const row = within(day).getByRole("button", { name: m.day_detail({ title }) });
      const id = row.getAttribute("aria-describedby");
      return id === null ? undefined : (document.getElementById(id)?.textContent ?? "");
    };
    await waitFor(() => expect(told("치과 검진")).toBe("오전 10:00 – 11:00 · 합정역 치과"));
    expect(told("은행 상담")).toBe("오후 3:30 – 4:30");
    /* a plan with no time has no line of its time, so none says its place */
    expect(told("우체국 들르기")).toBeUndefined();
  },
);
