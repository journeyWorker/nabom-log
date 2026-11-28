import { addDays, type LocalDate } from "../../src/shared/lib/dates.ts";
import { OWNER } from "../data/journal.ts";
import type { FeedbackMockRow } from "./state.ts";

/** What a seeded report was sent from: the same kinds of tokens a device sends (`FeedbackContext`). */
const CONTEXT: FeedbackMockRow["context"] = {
  screen: "/",
  app: { build: "0.0.0", contract: 1 },
  device: {
    os: "android",
    osVersion: "14",
    installed: true,
    persisted: true,
    screen: { width: 390, height: 844 },
    language: "ko-KR",
    timeZone: "Asia/Seoul",
  },
  unsent: 0,
  failures: [],
};

/** Noon of a day of the profile's time zone, in epoch milliseconds. */
const noonOf = (day: LocalDate): number => Date.parse(`${day}T12:00:00+09:00`);

/** Two reports the person sent days ago: one whose issue is closed and one whose issue is open. */
export const seedFeedback = (today: LocalDate): ReadonlyArray<FeedbackMockRow> => [
  {
    owner: OWNER,
    report: {
      id: "fbk_01930000-0000-7000-8000-0000000000a1",
      kind: "idea",
      firstLine: "캘린더에 사진도 보였으면 좋겠어요",
      createdAt: noonOf(addDays(today, -6)),
      state: "done",
    },
    text: "캘린더에 사진도 보였으면 좋겠어요",
    context: CONTEXT,
    issue: "closed",
  },
  {
    owner: OWNER,
    report: {
      id: "fbk_01930000-0000-7000-8000-0000000000a2",
      kind: "bug",
      firstLine: "글자가 작게 보일 때가 있어요",
      createdAt: noonOf(addDays(today, -2)),
      state: "delivered",
    },
    text: "글자가 작게 보일 때가 있어요",
    context: CONTEXT,
    issue: "open",
  },
];
