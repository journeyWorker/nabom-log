// @vitest-environment jsdom
/**
 * A day's page asks for the to-dos that hang on its plans once, not once for each plan (arch-10): the number of reads
 * for them does not grow with the number of plans.
 */
import { expect } from "vite-plus/test";
import {
  cutConnection,
  forgetSentRequests,
  openApp,
  requestsAsked,
  settle,
  theDay,
  theDayAsDrawn,
  waitUntilSaved,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { todayCell } from "./support/flows.tsx";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  blocks,
  dayAt,
  dayHolds,
  past,
  plan,
  scenario,
  daysOpenAsTimetable,
} from "./support/day-world.ts";

useApp();
daysOpenAsTimetable();

const PLANS = [
  "하나",
  "둘",
  "셋",
  "넷",
  "다섯",
  "여섯",
  "일곱",
  "여덟",
  "아홉",
  "열",
  "열하나",
  "열둘",
];

/** The reads of the to-dos that hang on a plan, as the device sent them. */
const childReads = (): ReadonlyArray<string> =>
  requestsAsked().filter(
    (line) => line.startsWith("QUERY /v1/plan-items") && /"parent":("|\{"\$in")/.test(line),
  );

scenario(
  "app.day.41",
  "열두 일정이 있는 하루를 열어도 딸린 할 일을 읽는 요청은 일정마다가 아니라 한 번이다",
  async () => {
    dayHolds(
      past,
      PLANS.map((title, index) =>
        plan(past, title, {
          when: {
            kind: "timed",
            start: `${String(8 + index).padStart(2, "0")}:00`,
            end: `${String(8 + index).padStart(2, "0")}:30`,
          },
        }),
      ),
    );
    forgetSentRequests();
    await openApp(dayAt(past));
    const day = await theDayAsDrawn(past);
    await waitFor(() => expect(blocks(day)).toHaveLength(PLANS.length));
    await settle(600);
    // twelve plans, and one read for their to-dos
    expect(childReads().length, childReads().join("\n")).toBeLessThanOrEqual(1);
    expect(childReads().length, childReads().join("\n")).toBeGreaterThan(0);
  },
);

/** The reads of the plans on days (a stretch: `on`/`endOn`), as the device sent them. */
const stretchReads = (): ReadonlyArray<string> =>
  requestsAsked().filter(
    (line) => line.startsWith("QUERY /v1/plan-items") && line.includes('"endOn"'),
  );

scenario(
  "app.day.42",
  "하루를 열면 그날의 일정만 읽고 그 달 전체는 읽지 않는다(그날을 못 읽을 때만 달의 것을 쓴다)",
  async () => {
    dayHolds(past, [plan(past, "하나")]);
    forgetSentRequests();
    await openApp(dayAt(past));
    await theDayAsDrawn(past);
    await settle(600);
    expect(stretchReads().length, stretchReads().join("\n")).toBe(1);
  },
);

scenario(
  "app.day.43",
  "그날의 일정을 읽지 못할 때는 달에서 읽어 둔 그날의 일정을 쓴다",
  async () => {
    // the month was read (the calendar); the day itself never was, and now there is no connection
    await openApp("/calendar");
    await todayCell();
    await waitUntilSaved("방 정리");
    cutConnection();
    await openApp(`/day/${todayOf()}`);
    expect(await within(await theDay()).findByText("방 정리")).toBeTruthy();
  },
);
