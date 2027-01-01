// @vitest-environment jsdom
/**
 * A text typed over a minute is one record of the person's, not one for each rest of the hand: the draft is the device's
 * own row while it is typed (one for each field), the outbox keeps of the writes of a field that have not gone only the
 * last, and what the head counts are records. Real time on purpose: the typing rests for `SAVE_AFTER` between the bursts,
 * the one delay the screen itself waits for; no fake clock reaches the app's own timers across the device's store.
 */
import { Duration } from "effect";
import { expect, onTestFinished, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  cutConnection,
  forgetSentRequests,
  mockState,
  openApp,
  requestsSent,
  restoreConnection,
  screen,
  serverIs,
  settle,
  useApp,
  waitFor,
  waitingWrites,
} from "./support/dom.tsx";
import { scenario } from "./support/day-world.ts";
import { deviceOf, SEED_OWNER } from "./support/device-store.ts";
import { toReviewStep } from "./support/review.ts";
import { said, slotButton } from "./support/status.ts";

useApp();

const today = todayOf();
const review = `/day/${today}/review`;
const BURST = "오늘은 좋은 하루였다 ";
/** The typing rests this long between the bursts: past the 1.5 seconds after which the screen saves the text. */
const REST = 1900;

/** The text a write of the diary or the line carries. */
const textOf = (row: { readonly input: unknown } | undefined): string | undefined => {
  const input = row?.input;
  return typeof input === "object" &&
    input !== null &&
    "text" in input &&
    typeof input.text === "string"
    ? input.text
    : undefined;
};

const diaryOf = () => mockState().record.days.find((each) => each.day === today)?.diary;
const writesOfDiary = async () =>
  (await waitingWrites()).filter((row) => row.operation === "days.diary");

scenario(
  "app.offline.34",
  "a diary typed in bursts with no connection is one write on the device, and one request when the connection is back",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp(review);
    await toReviewStep(user, "diary");
    const field = await screen.findByRole("textbox", { name: m.record_diary_label() });
    cutConnection();
    // four bursts of words (30 characters in all and more), the typing resting between them as it does when a person thinks
    for (let burst = 0; burst < 4; burst += 1) {
      await user.type(field, BURST);
      await settle(REST);
    }
    const rows = await writesOfDiary();
    expect(rows).toHaveLength(1);
    expect(textOf(rows[0])).toBe(BURST.repeat(4));
    // the head counts records: one
    await slotButton(said(m.sync_offline(), m.sync_pending({ count: 1 })));

    forgetSentRequests();
    restoreConnection();
    await waitFor(() => expect(diaryOf()?.trim()).toBe(BURST.repeat(4).trim()), { timeout: 8000 });
    expect(
      requestsSent().filter((request) => request.startsWith("POST ") && request.endsWith("/diary")),
    ).toHaveLength(1);
  },
);

scenario(
  "app.offline.35",
  "the writes of one text that an earlier app left one by one on the device are one when the app opens, and the head counts one record",
  async () => {
    serverIs({ empty: true });
    await openApp(`/day/${today}`);
    cutConnection();
    const store = deviceOf(SEED_OWNER);
    for (let at = 1; at <= 38; at += 1)
      await store.outbox.add({
        key: newId("key"),
        owner: SEED_OWNER,
        operation: "days.diary",
        input: { id: today, text: BURST.repeat(1).slice(0, 5).repeat(at) },
        createdAt: Date.now() + at,
      });
    // another field of the same day and a write of another kind are not put together with it
    await store.outbox.add({
      key: newId("key"),
      owner: SEED_OWNER,
      operation: "days.line",
      input: { id: today, text: "한 줄" },
      createdAt: Date.now(),
    });
    await openApp(`/day/${today}`);
    await waitFor(async () => expect(await waitingWrites()).toHaveLength(2));
    const rows = await waitingWrites();
    expect(rows.map((row) => row.operation).toSorted()).toEqual(["days.diary", "days.line"]);
    expect(textOf(rows.find((row) => row.operation === "days.diary"))).toBe(
      BURST.slice(0, 5).repeat(38),
    );
  },
);

scenario(
  "app.offline.36",
  "a text typed and not yet written is kept as one draft on the device: the app closed and opened again has it back",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp(review);
    await toReviewStep(user, "diary");
    cutConnection();
    const field = await screen.findByRole("textbox", { name: m.record_diary_label() });
    await user.type(field, "쓰다가 앱을 닫았다");
    // the typing rests for the draft (300ms), and the app is closed before the text is saved
    await settle(500);
    const drafts = await deviceOf(SEED_OWNER).drafts.toArray();
    expect(drafts.filter((row) => row.key === `diary:${today}`)).toHaveLength(1);

    const again = await openApp(review);
    await toReviewStep(again.user, "diary");
    const restored = (await screen.findByRole("textbox", {
      name: m.record_diary_label(),
    })) as HTMLTextAreaElement;
    await waitFor(() => expect(restored.value).toBe("쓰다가 앱을 닫았다"));
  },
);

scenario(
  "app.offline.37",
  "the focus leaving the line writes it at once, without waiting for the typing to rest",
  async () => {
    serverIs({ empty: true });
    const { user } = await openApp(review);
    await toReviewStep(user, "line");
    cutConnection();
    await user.click(await screen.findByRole("textbox", { name: m.record_line_label() }));
    // the typing never comes to rest here, however slow the machine: what writes the line is the focus leaving it
    // read here, as at the head of the file it would open the device's store before the harness has one
    const { SAVE_AFTER } = await import("~/entities/day-record/model/use-autosave.ts");
    const saveAfter = Duration.toMillis(SAVE_AFTER);
    const realTimeout = window.setTimeout.bind(window);
    vi.spyOn(window, "setTimeout").mockImplementation(((run: TimerHandler, ms?: number) =>
      ms === saveAfter ? 0 : realTimeout(run, ms)) as typeof window.setTimeout);
    onTestFinished(() => void vi.restoreAllMocks());
    // the emotion chosen on the way here may still wait beside it
    const ofLine = async () =>
      (await waitingWrites()).filter((row) => row.operation === "days.line").map(textOf);
    await user.paste("바로 적기");
    expect(await ofLine()).toEqual([]);
    await user.tab();
    await waitFor(async () => expect(await ofLine()).toEqual(["바로 적기"]));
  },
);
