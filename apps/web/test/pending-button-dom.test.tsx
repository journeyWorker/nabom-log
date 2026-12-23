// @vitest-environment jsdom
/**
 * A button that is waited for takes no second press: the second press is let go by the handler, which two presses in
 * one pass of the screen (nothing drawn between them) prove. The face of a wait and the report's page are asked in
 * `design-pending-dom.test.tsx` (app.design.04).
 */
import { act, fireEvent } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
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
import { m } from "~/shared/i18n/index.ts";
import { newId } from "~/shared/lib/ids.ts";
import { todayOf } from "~/shared/lib/dates.ts";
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

describe("a press that is waited for goes to the server once", () => {
  test("app.design.22: a key made twice in one pass (two Enters) is one key, and its name is locked while it waits", async () => {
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
    await waitFor(() => expect(form.getAttribute("aria-busy")).toBe("true"));
    expect((name as HTMLInputElement).readOnly).toBe(true);
    expect((name as HTMLInputElement).value).toBe("한 번만");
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
