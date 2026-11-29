/**
 * The timing of the outbox's sync (the architecture audit's arch-28): one timer for the next try however many calls found
 * the server out of reach, a wait that doubles once for each try that failed, and a `sendAll` that stops asking when its
 * time is out. The clock is a fake one: the schedule is a function of time and of nothing else.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import type { FlushStop } from "~/shared/outbox/index.ts";
import { createRetrySchedule } from "~/shared/sync/retry-schedule.ts";
import { sendAllWithin } from "~/shared/sync/send-all.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("app.offline.46: one schedule of tries", () => {
  test("app.offline.46: five calls that found the server out of reach leave one timer, and the wait doubles once, not five times", () => {
    const tries: Array<number> = [];
    const schedule = createRetrySchedule({
      first: 1000,
      longest: 30_000,
      run: () => tries.push(Date.now()),
    });
    for (let call = 0; call < 5; call += 1) schedule.backoff();
    vi.advanceTimersByTime(999);
    expect(tries).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(tries).toHaveLength(1);
    // that try failed too: the next is after 2 seconds, then 4
    schedule.backoff();
    vi.advanceTimersByTime(1999);
    expect(tries).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(tries).toHaveLength(2);
    schedule.backoff();
    vi.advanceTimersByTime(3999);
    expect(tries).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(tries).toHaveLength(3);
    // a try that went through begins again at the first wait; the longest wait is 30 seconds
    schedule.reset();
    schedule.backoff();
    vi.advanceTimersByTime(1000);
    expect(tries).toHaveLength(4);
    for (let each = 0; each < 8; each += 1) {
      schedule.backoff();
      vi.advanceTimersByTime(30_000);
    }
    expect(tries.length).toBe(12);
  });

  test("app.offline.46: a timer for a recheck takes the place of the backoff's, and cancel leaves none", () => {
    const tries: Array<number> = [];
    const schedule = createRetrySchedule({
      first: 1000,
      longest: 30_000,
      run: () => tries.push(1),
    });
    schedule.backoff();
    schedule.at(2000);
    vi.advanceTimersByTime(1000);
    expect(tries).toHaveLength(0);
    vi.advanceTimersByTime(1000);
    expect(tries).toHaveLength(1);
    schedule.backoff();
    schedule.cancel();
    vi.advanceTimersByTime(60_000);
    expect(tries).toHaveLength(1);
  });
});

describe("app.offline.46: sendAll stops asking when its time is out", () => {
  test("app.offline.46: while another window sends it asks again every recheck, and after the limit it asks no more", async () => {
    let asked = 0;
    const run = (): Promise<FlushStop> => {
      asked += 1;
      return Promise.resolve("elsewhere");
    };
    const done = sendAllWithin(run, 5000, 2000);
    await vi.advanceTimersByTimeAsync(5000);
    await done;
    const atTheLimit = asked;
    expect(atTheLimit).toBeGreaterThan(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asked).toBe(atTheLimit);
  });

  test("app.offline.46: it ends as soon as a try is not `elsewhere`", async () => {
    const answers: Array<FlushStop> = ["elsewhere", "idle"];
    const run = (): Promise<FlushStop> => Promise.resolve(answers.shift() ?? "idle");
    const done = sendAllWithin(run, 30_000, 2000);
    await vi.advanceTimersByTimeAsync(2000);
    await done;
    expect(answers).toEqual([]);
  });
});
