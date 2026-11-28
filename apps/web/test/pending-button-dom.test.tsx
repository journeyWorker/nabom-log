// @vitest-environment jsdom
/**
 * A button that is waited for looks off, says it is busy and takes no second press. The face and the attribute are the
 * shared button's own (`shared/ui`), so every waiting button has them; the second press is also let go by the handler,
 * which two presses in one pass of the screen (nothing drawn between them) prove.
 */
import { act, fireEvent, render } from "@testing-library/react";
import { describe, expect, test, vi } from "vite-plus/test";
import {
  forgetSentRequests,
  mockState,
  openApp,
  requestsSent,
  screen,
  serverIs,
  serverTakesTime,
  useApp,
  waitFor,
  waitingWrites,
} from "./support/dom.tsx";
import { chosen, kind, openReportPage, send, writeWords } from "./support/feedback.tsx";
import { m } from "~/shared/i18n/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { Button } from "~/shared/ui/index.ts";
import { deviceOf, rowsInTable } from "./support/device-store.ts";

useApp();

/** Two presses that come in one pass: nothing is drawn between them, so only the handler can tell the second from the first. */
const pressTwice = (target: Element): void =>
  act(() => {
    fireEvent.click(target);
    fireEvent.click(target);
  });

/** What the device sent to the server that is not a read, as `METHOD /path`. */
const writesTo = (path: RegExp): ReadonlyArray<string> =>
  requestsSent().filter((request) => !/^(GET|QUERY) /.test(request) && path.test(request));

describe("the button of a press that is waited for", () => {
  test("is off to the eye, busy to a reader, and takes no press while it is waited for", async () => {
    const pressed = vi.fn();
    const { rerender } = render(
      <Button onClick={pressed} pending>
        보내기
      </Button>,
    );
    const waiting = screen.getByRole("button", { name: "보내기" });
    expect(waiting.getAttribute("aria-busy")).toBe("true");
    expect(waiting.getAttribute("aria-disabled")).toBe("true");
    // the face of a wait: the fill and the label at 40% (a disabled button is at 50%), and a turning mark beside the label
    expect(waiting.className).toContain("data-pending:opacity-40");
    expect(waiting.className).toContain("disabled:opacity-50");
    const mark = waiting.querySelector("[data-slot=spinner]");
    expect(mark).not.toBeNull();
    expect(mark?.getAttribute("class")).not.toContain("opacity-0");
    fireEvent.click(waiting);
    expect(pressed).not.toHaveBeenCalled();
    // the wait is over: it is a button again, and its mark is kept in its place, unseen, so the label does not move
    rerender(
      <Button onClick={pressed} pending={false}>
        보내기
      </Button>,
    );
    const back = screen.getByRole("button", { name: "보내기" });
    expect(back.getAttribute("aria-busy")).toBeNull();
    expect(back.querySelector("[data-slot=spinner]")?.getAttribute("class")).toContain("opacity-0");
    fireEvent.click(back);
    expect(pressed).toHaveBeenCalledTimes(1);
  });
});

describe("a press that is waited for goes to the server once", () => {
  test("a report sent twice in one pass is one report, and the button is busy while it goes", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_idea));
    writeWords("두 번 눌러도 한 번만 가요");
    expect(chosen(m.feedback_kind_idea)).toBeTruthy();
    serverTakesTime(300);
    forgetSentRequests();
    const button = send();
    pressTwice(button);
    await waitFor(() => expect(send().getAttribute("aria-busy")).toBe("true"));
    await waitFor(() => expect(mockState().feedback.length).toBeGreaterThan(0), { timeout: 4000 });
    expect(writesTo(/\/v1\/feedback-reports$/)).toHaveLength(1);
  });

  test("a key made twice in one pass (two Enters) is one key", async () => {
    const { user } = await openApp("/settings/tokens/new");
    const name = await screen.findByRole("textbox", { name: m.tokens_form_name() });
    await user.type(name, "한 번만");
    serverTakesTime(300);
    forgetSentRequests();
    const form = name.closest("form");
    if (form === null) throw new Error("the name is not in a form");
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    await screen.findByText(m.tokens_issued_title());
    expect(writesTo(/\/v1\/tokens$/)).toHaveLength(1);
    expect(mockState().account.tokens.filter((token) => token.name === "한 번만")).toHaveLength(1);
  });

  test("an export asked for twice in one pass is one export", async () => {
    await openApp("/settings/export");
    const ask = await screen.findByRole("button", { name: m.backup_export_request() });
    serverTakesTime(300);
    forgetSentRequests();
    pressTwice(ask);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: m.backup_export_request() }).getAttribute("aria-busy"),
      ).toBe("true"),
    );
    await waitFor(() => expect(writesTo(/\/v1\/exports$/).length).toBeGreaterThan(0), {
      timeout: 4000,
    });
    await waitFor(() => expect(mockState().data.exports.length).toBeGreaterThan(0));
    expect(writesTo(/\/v1\/exports$/)).toHaveLength(1);
  });

  test("a sign-out asked for twice in one pass is one sign-out", async () => {
    await openApp("/settings");
    const out = await screen.findByRole("button", { name: m.auth_logout() });
    serverTakesTime(300);
    forgetSentRequests();
    pressTwice(out);
    await screen.findByRole("button", { name: m.auth_google() });
    await waitFor(() => expect(writesTo(/sign-out/).length).toBeGreaterThan(0), { timeout: 4000 });
    expect(writesTo(/sign-out/)).toHaveLength(1);
  });

  test("a sign-in asked for twice in one pass is one sign-in", async () => {
    serverIs({ scenario: "signed-out" });
    await openApp("/login");
    const start = await screen.findByRole("button", { name: m.auth_google() });
    serverTakesTime(300);
    forgetSentRequests();
    pressTwice(start);
    await waitFor(() => expect(start.getAttribute("aria-busy")).toBe("true"));
    await waitFor(() => expect(writesTo(/sign-in/).length).toBeGreaterThan(0), { timeout: 4000 });
    expect(writesTo(/sign-in/)).toHaveLength(1);
  });

  test("a refused record sent again twice in one pass goes back among the waiting once", async () => {
    const id = newId("itm");
    await deviceOf().rejected.add({
      owner: "usr_seed001",
      operation: "plan-items.create",
      input: {
        id,
        title: "다시 보낼 일정",
        category: "todo",
        placement: { kind: "date", on: todayOf() },
      },
      code: "OPERATION_EXPIRED",
      message: "the key is older than its record is kept",
      createdAt: Date.now(),
    });
    await openApp("/rejected");
    const again = await screen.findByRole("button", { name: m.rejected_resend() });
    serverTakesTime(300);
    forgetSentRequests();
    pressTwice(again);
    await waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 4000 });
    await waitFor(() =>
      expect(mockState().items.filter((item) => item.title === "다시 보낼 일정")).toHaveLength(1),
    );
    expect(writesTo(/\/v1\/plan-items$/)).toHaveLength(1);
    expect(await rowsInTable("rejected")).toHaveLength(0);
  });

  test("the list of sent reports read again twice in one pass is read once, and the button is busy while it is", async () => {
    serverIs({ scenario: "github-down" });
    await openApp("/feedback-sent");
    const again = await screen.findByRole("button", { name: m.feedback_reread() });
    serverTakesTime(300);
    forgetSentRequests();
    pressTwice(again);
    await waitFor(() => expect(again.getAttribute("aria-busy")).toBe("true"));
    await waitFor(() => expect(screen.queryByText(m.feedback_unread_note())).not.toBeNull());
    await waitFor(() => expect(again.getAttribute("aria-busy")).toBeNull(), { timeout: 4000 });
    expect(requestsSent().filter((request) => /feedback-reports/.test(request))).toHaveLength(1);
  });
});
