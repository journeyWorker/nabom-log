/** What the date line says today is at (`지금`, `다음`): picked from the day's blocks, in minutes of the person's day. */
import { expect, test } from "vite-plus/test";
import { planNow } from "~/pages/calendar/model/plan-now.ts";
import { blockOf } from "~/entities/plan-item/model/day-axis.ts";
import type { Entry } from "~/entities/plan-item/model/entry.ts";
import { minutesNow } from "~/shared/lib/day/index.ts";

const at = (clock: string): number => minutesNow(new Date(`2026-12-22T${clock}:00+09:00`));

const plan = (title: string, start: string, end: string, state: Entry["state"] = "open"): Entry =>
  ({ title, state, when: { kind: "timed", start, end } }) as Entry;

/** The blocks of a day as the day's lines make them: what has no block (several days, no time) is not one. */
const blocksOf = (entries: ReadonlyArray<Entry>) =>
  entries.flatMap((entry) => blockOf(entry) ?? []);

test("schedule.day-scroll.11: the plan going on is 지금, else the first to begin is 다음; what is done, postponed or over several days is not said", () => {
  const day = (reading: Entry["state"]) =>
    blocksOf([
      plan("아침 산책", "08:00", "08:40", "done"),
      plan("미룬 상담", "14:00", "15:00", "postponed"),
      { title: "제주 여행", state: "open", when: { kind: "span", to: "2026-12-24" } } as Entry,
      plan("저녁", "19:00", "21:00"),
      plan("은행 상담", "15:30", "16:30"),
      plan("독서 모임", "13:30", "15:00", reading),
    ]);
  expect(planNow(day("open"), at("14:20"))).toEqual({ kind: "now", title: "독서 모임" });
  expect(planNow(day("done"), at("14:20"))).toEqual({ kind: "next", title: "은행 상담" });
  /* a plan whose time is over and is still open is neither */
  expect(planNow(day("open"), at("17:00"))).toEqual({ kind: "next", title: "저녁" });
  expect(planNow(day("open"), at("21:00"))).toBeUndefined();
});

test("schedule.day-scroll.26: a plan before dawn is the end of the person's day, and of two going on the one that began later is 지금", () => {
  const night = blocksOf([plan("새벽 택시", "01:30", "02:00"), plan("저녁", "19:00", "20:00")]);
  expect(planNow(night, at("18:00"))).toEqual({ kind: "next", title: "저녁" });
  expect(planNow(night, at("22:00"))).toEqual({ kind: "next", title: "새벽 택시" });
  expect(planNow(night, at("01:45"))).toEqual({ kind: "now", title: "새벽 택시" });

  const overlap = blocksOf([plan("짧은 통화", "14:00", "14:30"), plan("작업", "13:00", "16:00")]);
  expect(planNow(overlap, at("14:20"))).toEqual({ kind: "now", title: "짧은 통화" });
  expect(planNow(overlap, at("14:40"))).toEqual({ kind: "now", title: "작업" });
});
