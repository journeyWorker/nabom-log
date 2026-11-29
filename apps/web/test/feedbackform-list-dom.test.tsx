// @vitest-environment jsdom
import { describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import {
  device,
  lastOpenedDaysAgo,
  mockState,
  openApp,
  screen,
  serverDoes,
  serverIs,
  waitFor,
  waitUntilSaved,
  within,
  useApp,
  waitingWrites,
} from "./support/dom.tsx";
import { m } from "~/shared/i18n/index.ts";
import { dateOf, formatShort } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  cutConnection,
  restoreConnection,
  openReportPage,
  writeWords,
  OWNER,
  kind,
  send,
  validContext,
  rowOf,
  useRequestLog,
} from "./support/feedback.tsx";

useApp();
useRequestLog();

describe("app.feedbackform.08: the reports a person sent", () => {
  test("app.feedbackform.08: each shows its kind, its day, its first line and its state, the latest first", async () => {
    serverIs({
      seed: (state) => {
        state.feedback.push({
          owner: OWNER,
          report: {
            id: newId("fbk"),
            kind: "idea",
            firstLine: "방금 보낸 제안",
            createdAt: Date.now(),
            state: "sent",
          },
          text: "방금 보낸 제안\n둘째 줄",
          context: validContext(),
          issue: undefined,
        });
      },
    });
    await openApp("/feedback-sent");
    await screen.findByText("방금 보낸 제안");
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("방금 보낸 제안"),
      expect.stringContaining("글자가 작게 보일 때가 있어요"),
      expect.stringContaining("캘린더에 사진도 보였으면 좋겠어요"),
    ]);
    const states = rows.map((row) =>
      [m.feedback_state_sent(), m.feedback_state_delivered(), m.feedback_state_done()].find(
        (word) => row.textContent?.includes(word),
      ),
    );
    expect(states).toEqual([
      m.feedback_state_sent(),
      m.feedback_state_delivered(),
      m.feedback_state_done(),
    ]);
    // the day a report shows is the calendar day of the moment it was sent (as a clock shows it), not the day the person is in: from midnight to six they differ
    expect(rows[0]?.textContent).toContain(
      `${m.feedback_kind_idea()} · ${formatShort(dateOf(new Date()))}`,
    );
    expect(rows[1]?.textContent).toContain(m.feedback_kind_bug());
    // the second line of what was written is not on the list: only the first
    expect(screen.queryByText("둘째 줄")).toBeNull();
  });
});

describe("app.feedbackform.08: the state is read when the list is opened", () => {
  test("app.feedbackform.08: an issue that was closed since the list was last open shows as 반영됨 on the next open, however soon", async () => {
    device.reduceMotion(true);
    const { user } = await openApp("/feedback-sent");
    const open = (await screen.findByText("글자가 작게 보일 때가 있어요")).closest(
      "li",
    ) as HTMLElement;
    expect(within(open).getByText(m.feedback_state_delivered())).toBeTruthy();
    // the issue is closed on the tracker
    mockState().feedback = mockState().feedback.map((row) =>
      row.report.firstLine === "글자가 작게 보일 때가 있어요"
        ? { ...row, issue: "closed", report: { ...row.report, state: "done" } }
        : row,
    );
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await user.click(await screen.findByRole("link", { name: m.feedback_sent_list() }));
    await waitFor(() => {
      const row = screen.getByText("글자가 작게 보일 때가 있어요").closest("li") as HTMLElement;
      expect(within(row).getByText(m.feedback_state_done())).toBeTruthy();
    });
  });
});

describe("app.feedbackform.09: a state that could not be read", () => {
  test("app.feedbackform.09: one quiet line says the state was not read and the last state known is shown, the same for either cause, with no cause no person can act on", async () => {
    serverIs({ scenario: "github-down" });
    await openApp("/feedback-sent");
    const note = await screen.findByText(m.feedback_unread_note());
    // a line of words on the paper, not a band: no alert, no surface, no button
    expect(note.tagName).toBe("P");
    expect(note.getAttribute("role")).toBe("status");
    expect(note.className).toContain("text-muted-foreground");
    expect(note.className).not.toMatch(/bg-/);
    expect(screen.queryByRole("alert")).toBeNull();
    // above the list
    const list = screen.getAllByRole("list")[0] as HTMLElement;
    expect(note.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const open = (await screen.findByText("글자가 작게 보일 때가 있어요")).closest(
      "li",
    ) as HTMLElement;
    expect(within(open).getByText(m.feedback_state_delivered())).toBeTruthy();
    const closed = screen
      .getByText("캘린더에 사진도 보였으면 좋겠어요")
      .closest("li") as HTMLElement;
    expect(within(closed).getByText(m.feedback_state_done())).toBeTruthy();

    serverDoes("github-denied");
    await openApp("/feedback-sent");
    // the other cause says the very same words, and never that there is no permission
    const denied = await screen.findAllByText(m.feedback_unread_note());
    expect(denied).toHaveLength(1);
    expect(screen.getByRole("main").textContent).not.toContain("권한");
    const again = (await screen.findByText("글자가 작게 보일 때가 있어요")).closest(
      "li",
    ) as HTMLElement;
    expect(within(again).getByText(m.feedback_state_delivered())).toBeTruthy();
  });

  test("app.feedbackform.09: when the read itself fails on top of a state not read, one band with 다시 시도 says it, not two lines", async () => {
    device.reduceMotion(true);
    serverIs({ scenario: "github-down" });
    const { user } = await openApp("/feedback-sent");
    await screen.findByText(m.feedback_unread_note());
    // the list is opened again while the server cannot answer: the last list stays, with the one band
    serverDoes("error");
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await user.click(await screen.findByRole("link", { name: m.feedback_sent_list() }));
    const band = await screen.findByRole("alert", {}, { timeout: 8000 });
    expect(within(band).getByRole("button", { name: m.common_retry() })).toBeTruthy();
    expect(screen.queryByText(m.feedback_unread_note())).toBeNull();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByText("글자가 작게 보일 때가 있어요")).toBeTruthy();

    // the server answers again: 다시 시도 reads the list and the band is gone
    serverDoes("default");
    await user.click(within(band).getByRole("button", { name: m.common_retry() }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.queryByText(m.feedback_unread_note())).toBeNull();
  });

  test("app.feedbackform.09: the line ends in 다시 읽기, off while it reads, and the line is gone when the state could be read", async () => {
    serverIs({ scenario: "github-down" });
    const { user } = await openApp("/feedback-sent");
    const note = await screen.findByText(m.feedback_unread_note());
    const reread = within(note.parentElement as HTMLElement).getByRole("button", {
      name: m.feedback_reread(),
    });
    expect(m.feedback_reread()).toBe("다시 읽기");
    // the server answers slowly, and well: the button is off while it is read, then the line is gone
    serverDoes("slow");
    await user.click(reread);
    await waitFor(() => expect(reread.getAttribute("aria-disabled")).toBe("true"));
    expect(screen.getByText(m.feedback_unread_note())).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(m.feedback_unread_note())).toBeNull(), {
      timeout: 6000,
    });
    expect(screen.queryByRole("button", { name: m.feedback_reread() })).toBeNull();
  });

  test("app.feedbackform.09: with every state read there is no such line", async () => {
    await openApp("/feedback-sent");
    await screen.findByText("글자가 작게 보일 때가 있어요");
    expect(screen.queryByText(m.feedback_unread_note())).toBeNull();
  });
});

describe("app.feedbackform.16: a row of the list opens in place", () => {
  test("app.feedbackform.16: a report still on the device opens to all its words and shuts again, and a row the server gave opens to its first line whole and never to words the list does not have", async () => {
    device.reduceMotion(true);
    // layout is not measured in jsdom: say that every first line is cut at two lines, as a narrow phone cuts a long one
    const scroll = vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(120);
    const client = vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(40);
    onTestFinished(() => {
      scroll.mockRestore();
      client.mockRestore();
    });
    // the server cannot take it now (it waits on the device) but still gives the list it has
    serverIs({ scenario: "tracker-unset" });
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_idea));
    writeWords("보내고 있는 첫 줄\n둘째 줄에 더 쓴 말\n셋째 줄");
    await user.click(send());
    await user.click(await screen.findByRole("button", { name: m.feedback_see_sent() }));

    // on the device: all of it is known, so the row opens to all of it
    const waiting = rowOf("보내고 있는 첫 줄");
    const toggle = within(waiting).getByRole("button");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(waiting.textContent).not.toContain("둘째 줄에 더 쓴 말");
    await user.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(waiting.textContent).toContain("둘째 줄에 더 쓴 말");
    expect(waiting.textContent).toContain("셋째 줄");
    await user.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await waitFor(() => expect(waiting.textContent).not.toContain("둘째 줄에 더 쓴 말"));

    // the server's row has the first line and no more: opened, it shows that line whole and nothing made up
    const served = rowOf("글자가 작게 보일 때가 있어요");
    const opener = within(served).getByRole("button");
    await user.click(opener);
    expect(opener.getAttribute("aria-expanded")).toBe("true");
    expect(served.textContent).toContain("글자가 작게 보일 때가 있어요");
    expect(served.textContent).not.toContain("둘째");
    await user.click(opener);
    expect(opener.getAttribute("aria-expanded")).toBe("false");
  });

  test("app.feedbackform.16: a row that is open when its report goes up stays open with its words, only the state changes, and shuts as the others do", async () => {
    device.reduceMotion(true);
    const { user } = await openApp("/growth");
    await screen.findByRole("link", { name: m.settings_title() });
    cutConnection();
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_idea));
    writeWords("올라가는 순간의 첫 줄\n그때 열어 둔 둘째 줄");
    await user.click(send());
    await user.click(await screen.findByRole("button", { name: m.feedback_see_sent() }));
    const waiting = rowOf("올라가는 순간의 첫 줄");
    const toggle = within(waiting).getByRole("button");
    await user.click(toggle);
    expect(within(waiting).getByText(m.feedback_state_waiting())).toBeTruthy();
    expect(waiting.textContent).toContain("그때 열어 둔 둘째 줄");

    // the connection is back: the server has it, the state word is 보냄, and the open row has not shut
    restoreConnection();
    await waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 4000 });
    await waitFor(() =>
      expect(mockState().feedback.some((row) => row.text.includes("그때 열어 둔"))).toBe(true),
    );
    await waitFor(() => {
      const now = rowOf("올라가는 순간의 첫 줄");
      expect(within(now).getByText(m.feedback_state_sent())).toBeTruthy();
      expect(within(now).queryByText(m.feedback_state_waiting())).toBeNull();
    });
    const up = rowOf("올라가는 순간의 첫 줄");
    expect(within(up).getByRole("button").getAttribute("aria-expanded")).toBe("true");
    expect(up.textContent).toContain("그때 열어 둔 둘째 줄");

    // shut, it is the server's row: the first line, and no words the list does not have
    await user.click(within(up).getByRole("button"));
    await waitFor(() =>
      expect(rowOf("올라가는 순간의 첫 줄").textContent).not.toContain("그때 열어 둔"),
    );
  });

  test("app.feedbackform.16: a row whose first line is all there is, and shows whole, has nothing to open", async () => {
    await openApp("/feedback-sent");
    const served = (await screen.findByText("글자가 작게 보일 때가 있어요")).closest("li");
    expect(served).not.toBeNull();
    expect(within(served as HTMLElement).queryByRole("button")).toBeNull();
  });
});

describe("app.feedbackform.17: the list when there is nothing, and what the states mean", () => {
  test("app.feedbackform.17: an empty list has the green 제안·불편 보내기 line under its words, which opens the report's page, and no list of states", async () => {
    serverIs({ empty: true });
    const { user } = await openApp("/feedback-sent");
    const words = await screen.findByText(m.feedback_sent_empty());
    const line = screen.getByRole("button", { name: m.feedback_entry() });
    expect(words.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/보냄: |전달됨: |반영됨: /);
    await user.click(line);
    expect(await screen.findByRole("textbox", { name: m.feedback_text_label() })).toBeTruthy();
  });

  test("app.feedbackform.17: a list with reports says each state once, by its label, and has no line after it that says what the states mean", async () => {
    await openApp("/feedback-sent");
    const served = (await screen.findByText("글자가 작게 보일 때가 있어요")).closest("li");
    expect(served).not.toBeNull();
    const list = screen.getAllByRole("list")[0] as HTMLElement;
    // the list is the last thing in the page: nothing follows it
    const page = list.parentElement as HTMLElement;
    expect(page.lastElementChild).toBe(list);
    // each row names its state with one label
    const labels = [m.feedback_state_sent(), m.feedback_state_delivered(), m.feedback_state_done()];
    const shown = labels.filter((label) => within(list).queryAllByText(label).length > 0);
    expect(shown.length).toBeGreaterThan(0);
    for (const label of labels)
      for (const row of within(list).getAllByRole("listitem"))
        expect(within(row).queryAllByText(label).length).toBeLessThanOrEqual(1);
    // no sentence that explains the labels: none of them is followed by a colon and a meaning
    expect(document.body.textContent).not.toMatch(/보냄: |전달됨: |반영됨: /);
    expect(screen.queryByText(m.feedback_sent_empty())).toBeNull();
  });
});

describe("app.feedbackform.20: the page's own frame while the app opens", () => {
  test("app.feedbackform.20: opening 내가 보낸 제안 or the report's page by their address shows their head and place, not the calendar's month, until the app is up", async () => {
    // the device knows who is signed in (it has seen them, and the reads it kept are too old to show): that is whose frame is drawn
    await openApp("/growth");
    await screen.findByRole("link", { name: m.settings_title() });
    await waitUntilSaved("whoami");
    await lastOpenedDaysAgo(31);
    serverDoes("slow");
    for (const [path, title] of [
      ["/feedback-sent", m.feedback_sent_list()],
      ["/feedback", m.feedback_title()],
    ] as const) {
      // the frame is what is looked at: the launch as it begins, not after the app is up
      await openApp(path, { frame: true });
      const frame = document.querySelector("main[aria-busy]");
      expect(frame).not.toBeNull();
      expect(within(frame as HTMLElement).getByText(title)).toBeTruthy();
      expect(screen.queryByText(m.common_tab_growth(), { selector: "h1" })).toBeNull();
      expect(document.querySelector("[role=grid], [role=group][aria-busy]")).toBeNull();
    }
    // and when the app is up, the page is the page
    serverDoes("default");
    await openApp("/feedback-sent");
    expect(await screen.findByText("글자가 작게 보일 때가 있어요")).toBeTruthy();
  });
});
