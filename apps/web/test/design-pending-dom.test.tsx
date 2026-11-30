// @vitest-environment jsdom
/**
 * The button of a press that is waited for (brief ds-base F2), as the report's page draws it: sending a report is
 * waited for, so the button goes faint with a turning mark and takes no second press; and when the report cannot be
 * kept the button is a button again and what was written is still there. The face and the attribute are `shared/ui`'s
 * own (`pending-button-dom.test.tsx` asks the same of every waiting button in the app).
 */
import { act, fireEvent, render } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { Button } from "~/shared/ui/index.ts";
import {
  forgetSentRequests,
  mockState,
  openApp,
  requestsSent,
  screen,
  serverDoes,
  serverTakesTime,
  useApp,
  waitFor,
  waitingWrites,
} from "./support/dom.tsx";
import {
  chosen,
  deviceIsFull,
  field,
  kind,
  openReportPage,
  send,
  words,
  writeWords,
} from "./support/feedback.tsx";
import { rowsInTable } from "./support/device-store.ts";

useApp();

/** What the device sent to the server that is not a read, as `METHOD /path`. */
const writesTo = (path: RegExp): ReadonlyArray<string> =>
  requestsSent().filter((request) => !/^(GET|QUERY) /.test(request) && path.test(request));

describe("app.design.04: a button that is waited for goes faint, turns a mark and takes no second press", () => {
  test("app.design.04: the faint fill and label at 40%, the turning mark beside the label that is not moved, aria-busy, and no press while it waits", () => {
    let pressed = 0;
    const { rerender } = render(
      <Button
        onClick={() => {
          pressed += 1;
        }}
        pending
      >
        보내기
      </Button>,
    );
    const waiting = document.querySelector("button");
    if (waiting === null) throw new Error("no button");
    expect(waiting.getAttribute("aria-busy")).toBe("true");
    expect(waiting.hasAttribute("data-pending")).toBe(true);
    expect(waiting.className).toContain("data-pending:opacity-40");
    expect(waiting.className).toContain("data-pending:pointer-events-none");
    expect(waiting.textContent).toBe("보내기");
    const mark = waiting.querySelector("[data-slot=spinner]");
    expect(mark?.getAttribute("class")).toContain("animate-spin");
    expect(mark?.getAttribute("class")).not.toContain("opacity-0");
    fireEvent.click(waiting);
    expect(pressed).toBe(0);

    rerender(
      <Button
        onClick={() => {
          pressed += 1;
        }}
        pending={false}
      >
        보내기
      </Button>,
    );
    expect(waiting.hasAttribute("aria-busy")).toBe(false);
    expect(waiting.hasAttribute("data-pending")).toBe(false);
    expect(waiting.textContent).toBe("보내기");
    expect(waiting.querySelector("[data-slot=spinner]")?.getAttribute("class")).toContain(
      "opacity-0",
    );
    fireEvent.click(waiting);
    expect(pressed).toBe(1);
  });

  test("app.design.04: pressing 보내기 on the report's page twice in one pass is one request; the button is faint and busy while it goes, and the page leaves when the server has the report", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_idea));
    writeWords("두 번 눌러도 한 번만 가요");
    expect(send().hasAttribute("aria-busy")).toBe(false);
    serverTakesTime(300);
    forgetSentRequests();
    const button = send();
    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    await waitFor(() => expect(send().getAttribute("aria-busy")).toBe("true"));
    expect(send().hasAttribute("data-pending")).toBe(true);
    expect(send().className).toContain("data-pending:opacity-40");
    expect(send().querySelector("[data-slot=spinner]")?.getAttribute("class")).not.toContain(
      "opacity-0",
    );
    expect(send().textContent).toBe(m.feedback_send());
    // the wait is the form's: the words and the kinds are at half strength and take nothing, the pending button keeps its place, and what was written stays
    const form = field().closest("form") as HTMLFormElement;
    expect(form.getAttribute("aria-busy")).toBe("true");
    for (const locked of [field(), kind(m.feedback_kind_idea), kind(m.feedback_kind_bug)]) {
      expect(locked.hasAttribute("data-locked")).toBe(true);
      expect(locked.hasAttribute("inert")).toBe(true);
    }
    expect((field() as HTMLTextAreaElement).readOnly).toBe(true);
    const bug = kind(m.feedback_kind_bug) as HTMLButtonElement;
    expect(bug.disabled || bug.getAttribute("aria-disabled") === "true").toBe(true);
    expect(send().hasAttribute("data-locked")).toBe(false);
    expect(send().hasAttribute("inert")).toBe(false);
    await user.type(field(), "더");
    expect(words()).toBe("두 번 눌러도 한 번만 가요");
    await waitFor(() => expect(mockState().feedback.length).toBeGreaterThan(0), { timeout: 4000 });
    expect(writesTo(/\/v1\/feedback-reports$/)).toHaveLength(1);
    await waitFor(() => expect(document.querySelector("textarea")).toBeNull());
  });
});

describe("app.design.05: a report that is not kept leaves the button as a button and the words where they are", () => {
  test("app.design.05: with no connection and a device that has no room the press ends, the button is not busy, not faint and not off, and the kind and the words are still on the page", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_bug));
    await user.type(field(), "저장 공간이 가득 찼어요");
    // the server is not reached and the device cannot keep it: nothing keeps the report
    serverDoes("offline");
    deviceIsFull();
    await user.click(send());
    expect(await screen.findByText(m.errors_device_full())).toBeTruthy();
    await waitFor(() => expect(send().getAttribute("aria-busy")).toBeNull());
    const back = send();
    expect(back.hasAttribute("data-pending")).toBe(false);
    expect(back.hasAttribute("aria-disabled")).toBe(false);
    expect(back.hasAttribute("disabled")).toBe(false);
    // the mark is kept in its place, unseen
    expect(back.querySelector("[data-slot=spinner]")?.getAttribute("class")).toContain("opacity-0");
    expect(words()).toBe("저장 공간이 가득 찼어요");
    expect(chosen(m.feedback_kind_bug)).toBe(true);
    // what the wait locked is let go: the words and the kinds take input again and nothing is left at half strength
    const form = field().closest("form") as HTMLFormElement;
    expect(form.querySelectorAll("[data-locked]")).toHaveLength(0);
    expect(form.hasAttribute("aria-busy")).toBe(false);
    expect((field() as HTMLTextAreaElement).readOnly).toBe(false);
    expect(kind(m.feedback_kind_bug).getAttribute("aria-disabled")).not.toBe("true");
    expect(await waitingWrites()).toEqual([]);
    // the page keeps what was typed on the device: written when the typing rests
    await waitFor(async () => expect(await rowsInTable("drafts")).toHaveLength(1));
    expect(mockState().feedback.every((row) => row.text !== "저장 공간이 가득 찼어요")).toBe(true);
  });
});
