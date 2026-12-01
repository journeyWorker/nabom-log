// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";
import {
  goOffline,
  goOnline,
  mockState,
  openApp,
  refusedWrites,
  screen,
  serverDoes,
  serverIs,
  settle,
  waitFor,
  waitingWrites,
  within,
  useApp,
} from "./support/dom.tsx";
import { goToList } from "./support/status.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, todayOf } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import { rowsInTable } from "./support/device-store.ts";
import {
  contextList,
  clockSkips,
  feedbackKeys,
  openReportPage,
  kind,
  chosen,
  send,
  field,
  words,
  recordOf,
  posts,
  mine,
  validContext,
  sentToday,
  useRequestLog,
} from "./support/feedback.tsx";

useApp();
useRequestLog();

describe("app.feedbackform.10: only what this person sent is on the list", () => {
  test("app.feedbackform.10: another person's report is not listed, and a list of none says so", async () => {
    serverIs({
      empty: true,
      seed: (state) => {
        state.feedback.push({
          owner: "usr_other",
          report: {
            id: newId("fbk"),
            kind: "bug",
            firstLine: "다른 사람이 보낸 불편",
            createdAt: Date.now(),
            state: "delivered",
          },
          text: "다른 사람이 보낸 불편",
          context: validContext(),
          issue: "open",
        });
      },
    });
    const { user } = await openApp("/feedback-sent");
    expect(await screen.findByText(m.feedback_sent_empty())).toBeTruthy();
    expect(screen.queryByText("다른 사람이 보낸 불편")).toBeNull();
    expect(screen.queryAllByRole("listitem")).toEqual([]);
    void user;
  });
});

describe("app.feedbackform.11: the day's reports are over", () => {
  test("app.feedbackform.11: the 101st report stays on the form with its kind and words and the limit above the send, is kept as a record that was not taken with its words, and nothing sends it again by itself", async () => {
    serverIs({ seed: (state) => state.feedback.push(...sentToday(100)) });
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_idea));
    await user.type(field(), "백한 번째 제안");
    await user.click(send());
    // the page stays, with the cause and what to do next above the send, and the words kept on the list of records
    const limit = await screen.findByText(
      m.feedback_too_many(),
      { exact: false },
      { timeout: 4000 },
    );
    expect(limit.textContent).toContain(m.feedback_too_many_kept());
    expect(limit.compareDocumentPosition(send()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(m.feedback_sent_toast())).toBeNull();
    expect(words()).toBe("백한 번째 제안");
    expect(chosen(m.feedback_kind_idea)).toBe(true);
    await waitFor(async () => expect(await rowsInTable("drafts")).toHaveLength(1));
    expect((await refusedWrites()).length).toBe(1);
    expect(await waitingWrites()).toEqual([]);
    expect(mine("백한 번째 제안")).toBeUndefined();
    expect(posts().length).toBe(1);

    // the status slot leads to the record: the cause, what to do, and the words (the form, its words not sent, asks first; they are kept as its draft)
    await goToList(user, m.sync_rejected({ count: 1 }));
    await screen.findByRole("alertdialog", { name: m.common_leave_title() });
    await user.click(screen.getByRole("button", { name: m.common_leave_go() }));
    await screen.findByText("백한 번째 제안");
    expect(within(recordOf("백한 번째 제안")).getByText(m.rejected_daily_limit())).toBeTruthy();
    expect(m.rejected_daily_limit()).toBe("오늘은 더 보낼 수 없어요. 내일 다시 보내 주세요.");

    // no connection event, no time, no return to the page sends it again
    await settle(1500);
    goOffline();
    goOnline();
    document.dispatchEvent(new Event("visibilitychange"));
    await settle(500);
    expect(posts().length).toBe(1);
    expect((await refusedWrites()).length).toBe(1);

    // the page of the report has the words still (its draft); once they are taken out of the form, the kept ones
    // are offered, and take back into it
    const again = await openApp("/feedback");
    await waitFor(() => expect(words()).toBe("백한 번째 제안"));
    expect(screen.queryByRole("button", { name: m.feedback_restore() })).toBeNull();
    await again.user.clear(field());
    expect(await screen.findByText(m.feedback_too_many())).toBeTruthy();
    await again.user.click(await screen.findByRole("button", { name: m.feedback_restore() }));
    await waitFor(() => expect(words()).toBe("백한 번째 제안"));
    expect(chosen(m.feedback_kind_idea)).toBe(true);
    await waitFor(async () => expect((await refusedWrites()).length).toBe(0));
    expect(screen.queryByText(m.feedback_too_many())).toBeNull();
  });

  test("app.feedbackform.11: with the limit's sentence up the send is off and the sentence is its reason, whatever is changed in the form, and it is on again when the device's day is over", async () => {
    serverIs({ seed: (state) => state.feedback.push(...sentToday(100)) });
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_idea));
    await user.type(field(), "두 번 눌러 본 제안");
    await user.click(send());
    const sentence = await screen.findByText(
      m.feedback_too_many(),
      { exact: false },
      { timeout: 4000 },
    );
    expect(posts().length).toBe(1);
    const errors = (): string => contextList().textContent ?? "";
    const before = errors();

    // the send is off, and the sentence is what says why (the button is described by it)
    expect(send().hasAttribute("disabled")).toBe(true);
    const describing = send().getAttribute("aria-describedby");
    expect(describing).not.toBeNull();
    expect(document.getElementById(describing ?? "")).toBe(sentence);
    await user.click(send());
    expect(posts().length).toBe(1);

    // other words, the other kind: today still has no room, so it stays off and nothing is asked
    await user.type(field(), " 고쳐 썼어요");
    await user.click(kind(m.feedback_kind_bug));
    expect(send().hasAttribute("disabled")).toBe(true);
    await user.click(send());
    await settle(300);
    expect(posts().length).toBe(1);
    expect((await refusedWrites()).length).toBe(1);
    // and no line more among the latest errors that go with a report
    expect(errors()).toBe(before);

    // the device's day is over (the app is brought back): the send is on and asks the server again
    clockSkips(1);
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(send().hasAttribute("disabled")).toBe(false));
    // the form's own sentence is gone (the card that keeps the earlier words has its own, and is the only one)
    expect(send().getAttribute("aria-describedby")).toBeNull();
    expect(screen.getAllByText(m.feedback_too_many(), { exact: false }).length).toBeLessThanOrEqual(
      1,
    );
  });

  test("app.feedbackform.11: the page opened again the same day still has the send off, with the sentence", async () => {
    serverIs({ seed: (state) => state.feedback.push(...sentToday(100)) });
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_idea));
    await user.type(field(), "다시 열어 볼 제안");
    await user.click(send());
    await screen.findByText(m.feedback_too_many(), { exact: false }, { timeout: 4000 });
    await waitFor(async () => expect((await refusedWrites()).length).toBe(1));
    await openApp("/feedback");
    await waitFor(() => expect(words()).toBe("다시 열어 볼 제안"));
    expect(send().hasAttribute("disabled")).toBe(true);
    expect(await screen.findByText(m.feedback_too_many(), { exact: false })).toBeTruthy();
    expect(posts().length).toBe(1);
  });
});

describe("app.feedbackform.12: the server cannot take a report right now", () => {
  test("app.feedbackform.12: 503 is waited out with no sentence of a limit, the report waits on the device under its own key and shows as 올리는 중, and goes up once the server can", async () => {
    serverIs({ scenario: "tracker-unset" });
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_bug));
    await user.type(field(), "서버가 못 받을 때 쓴 불편");
    await user.click(send());
    await screen.findByText(m.feedback_waiting_toast());
    expect(screen.queryByText(m.feedback_sent_toast())).toBeNull();
    await waitFor(() => expect(posts().length).toBeGreaterThan(0));
    await settle(500);
    // it waits on the device: not refused, not lost, and no sentence of a limit
    expect((await waitingWrites()).map((row) => row.operation)).toEqual([
      "feedback-reports.create",
    ]);
    expect(await refusedWrites()).toEqual([]);
    expect(document.body.textContent).not.toContain(m.rejected_daily_limit());
    expect(mine("서버가 못 받을 때 쓴 불편")).toBeUndefined();
    // every try of it, the first straight to the server and those after from the device, is the one report
    expect(new Set(feedbackKeys()).size).toBe(1);

    await user.click(await screen.findByRole("button", { name: m.feedback_see_sent() }));
    const row = (await screen.findByText("서버가 못 받을 때 쓴 불편")).closest("li") as HTMLElement;
    expect(within(row).getByText(m.feedback_state_waiting())).toBeTruthy();

    // the server can take it: the same report goes up, once
    serverDoes("default");
    goOffline();
    goOnline();
    await waitFor(() => expect(mine("서버가 못 받을 때 쓴 불편")).toBeDefined(), { timeout: 6000 });
    await waitFor(async () => expect(await waitingWrites()).toEqual([]));
    expect(
      mockState().feedback.filter((each) => each.text === "서버가 못 받을 때 쓴 불편").length,
    ).toBe(1);
    expect(await refusedWrites()).toEqual([]);
    expect(new Set(feedbackKeys()).size).toBe(1);
    await waitFor(() => expect(screen.getAllByText(m.feedback_state_sent()).length).toBe(1));
  });
});

describe("app.feedbackform.13: sending a refused report again is the person's choice", () => {
  test("app.feedbackform.13: 다시 보내기 on the day's limit is off the day it was sent, asks the server again the day after, which still says no and keeps the words, and takes it once there is room", async () => {
    serverIs({ seed: (state) => state.feedback.push(...sentToday(100)) });
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_idea));
    await user.type(field(), "다시 보내 볼 제안");
    await user.click(send());
    await waitFor(async () => expect((await refusedWrites()).length).toBe(1), { timeout: 4000 });
    await goToList(user, m.sync_rejected({ count: 1 }));
    await screen.findByRole("alertdialog", { name: m.common_leave_title() });
    await user.click(screen.getByRole("button", { name: m.common_leave_go() }));
    await screen.findByText("다시 보내 볼 제안");
    const resend = (): HTMLElement =>
      within(recordOf("다시 보내 볼 제안")).getByRole("button", { name: m.rejected_resend() });
    expect(posts().length).toBe(1);

    // the day it was sent: the button is off, with the day to wait for beside it, and pressing it asks nothing
    expect(resend().hasAttribute("disabled")).toBe(true);
    expect(
      within(recordOf("다시 보내 볼 제안")).getByText(m.rejected_resend_tomorrow()),
    ).toBeTruthy();
    await user.click(resend());
    await settle(300);
    expect(posts().length).toBe(1);
    expect((await refusedWrites()).length).toBe(1);

    // the next day on the device, and the server's day is as full as it was: it is asked, refuses again, and the
    // record is back with its words (sent today now, so off again)
    clockSkips(1);
    mockState().feedback = mockState().feedback.map((row) => ({
      ...row,
      report: { ...row.report, createdAt: Date.now() },
    }));
    const second = await openApp("/rejected");
    await screen.findByText("다시 보내 볼 제안");
    expect(resend().hasAttribute("disabled")).toBe(false);
    expect(
      within(recordOf("다시 보내 볼 제안")).queryByText(m.rejected_resend_tomorrow()),
    ).toBeNull();
    await second.user.click(resend());
    await waitFor(() => expect(posts().length).toBe(2), { timeout: 4000 });
    await waitFor(async () => expect((await refusedWrites()).length).toBe(1));
    await waitFor(() =>
      expect(
        within(recordOf("다시 보내 볼 제안")).getByText(m.rejected_daily_limit()),
      ).toBeTruthy(),
    );
    expect(resend().hasAttribute("disabled")).toBe(true);
    expect(mockState().feedback.length).toBe(102);

    // a day with room: the same words are taken
    clockSkips(1);
    mockState().feedback = mockState().feedback.filter((row) => !row.text.startsWith("오늘 "));
    const third = await openApp("/rejected");
    await screen.findByText("다시 보내 볼 제안");
    await third.user.click(resend());
    await waitFor(() => expect(mine("다시 보내 볼 제안")).toBeDefined(), { timeout: 4000 });
    await waitFor(async () => expect(await refusedWrites()).toEqual([]));
    expect(posts().length).toBe(3);
  });
});

describe("app.feedbackform.21: the card of a report the day's limit turned away", () => {
  test("app.feedbackform.21: its kind line says what was sent and on which day, and 다시 보내기 is off, with the day to wait for, until the device's day is over", async () => {
    serverIs({ seed: (state) => state.feedback.push(...sentToday(100)) });
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_bug));
    await user.type(field(), "하루가 지나야 보낼 불편");
    await user.click(send());
    await waitFor(async () => expect((await refusedWrites()).length).toBe(1), { timeout: 4000 });
    await openApp("/rejected");
    await screen.findByText("하루가 지나야 보낼 불편");
    const card = recordOf("하루가 지나야 보낼 불편");
    // not the menu row's name any more: the kind the person chose, and the day it was sent
    expect(card.textContent).toContain(
      `${m.feedback_kind_bug()} · ${formatShortWeekday(todayOf())}`,
    );
    expect(card.textContent).not.toContain(m.rejected_kind_feedback());
    const resend = within(card).getByRole("button", { name: m.rejected_resend() });
    expect(resend.hasAttribute("disabled")).toBe(true);
    expect(within(card).getByText(m.rejected_resend_tomorrow())).toBeTruthy();
    expect(m.rejected_resend_tomorrow()).toBe("내일부터 다시 보낼 수 있어요");

    // the day is over on the device: the same card has it on
    clockSkips(1);
    await openApp("/rejected");
    await screen.findByText("하루가 지나야 보낼 불편");
    const later = within(recordOf("하루가 지나야 보낼 불편"));
    expect(later.getByRole("button", { name: m.rejected_resend() }).hasAttribute("disabled")).toBe(
      false,
    );
    expect(later.queryByText(m.rejected_resend_tomorrow())).toBeNull();
    void user;
  });
});
