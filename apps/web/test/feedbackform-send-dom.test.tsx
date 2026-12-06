// @vitest-environment jsdom
import { FeedbackContext } from "@nabom/domain";
import { Option, Schema } from "effect";
import { describe, expect, test, vi } from "vite-plus/test";
import {
  device,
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
import { m } from "~/shared/i18n/index.ts";
import { dateOf, formatShort } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";
import { deviceOf, rowsInTable } from "./support/device-store.ts";
import {
  cutConnection,
  deviceIsFull,
  feedbackKeys,
  openReportPage,
  restoreConnection,
  writeWords,
  OWNER,
  kind,
  chosen,
  send,
  contextList,
  field,
  words,
  decodeCarried,
  recordOf,
  posts,
  mine,
  validContext,
  useRequestLog,
} from "./support/feedback.tsx";

useApp();
useRequestLog();

describe("app.feedbackform.01: a report is sent with what the screen showed", () => {
  test("app.feedbackform.01: kind and words are sent, the page leaves with a sent mark once the server has them, and the server got the context as it was shown", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_idea));
    await user.type(field(), "달력에 사진도 보였으면 좋겠어요\n둘째 줄");
    const shown = contextList().textContent ?? "";
    await user.click(send());
    await waitFor(() => expect(mine("달력에 사진도 보였으면 좋겠어요\n둘째 줄")).toBeDefined());
    await screen.findByText(m.feedback_sent_toast());
    // the page is left: the menu is under it
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: m.feedback_text_label() })).toBeNull(),
    );
    const got = mine("달력에 사진도 보였으면 좋겠어요\n둘째 줄");
    expect(got?.report.kind).toBe("idea");
    expect(got?.report.state).toBe("sent");
    const context = got?.context;
    if (context === undefined) throw new Error("the server holds no context");
    expect(context.screen).toBe("/growth");
    // every value the server holds was on the screen before the press, said as a word: the screen by its name, the
    // contract's number after the app's
    for (const value of [
      m.common_tab_growth(),
      m.feedback_attached_build({ build: context.app.build, contract: context.app.contract }),
      `${context.app.build} (${context.app.contract})`,
      m.feedback_attached_pending_count({ count: context.unsent }),
      m.feedback_attached_language({ language: context.device.language }),
      m.feedback_attached_zone({ zone: context.device.timeZone }),
      m.feedback_attached_size({
        width: context.device.screen.width,
        height: context.device.screen.height,
      }),
    ])
      expect(shown, value).toContain(value);
    // it went straight to the server: once, nothing waited on the device, and no status said it was not up
    expect(posts().length).toBe(1);
    expect(await waitingWrites()).toEqual([]);
    expect(
      screen.queryByRole("button", { name: new RegExp(m.sync_pending({ count: 1 })) }),
    ).toBeNull();
  });

  test("app.feedbackform.01: the page waits for the server's answer: the button is waiting, no sent mark is up before it, and the mark leads to the list", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_bug));
    await user.type(field(), "답을 기다리는 제보");
    serverDoes("slow");
    await user.click(send());
    // the server has not answered: the button says it waits, the words stay, nothing says sent, nothing is on the device
    await waitFor(() => expect(send().hasAttribute("data-pending")).toBe(true));
    expect(words()).toBe("답을 기다리는 제보");
    expect(screen.queryByText(m.feedback_sent_toast())).toBeNull();
    expect(await waitingWrites()).toEqual([]);
    // the answer: the mark comes with a way to the list, and the page is left
    await screen.findByText(m.feedback_sent_toast(), {}, { timeout: 4000 });
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: m.feedback_text_label() })).toBeNull(),
    );
    serverDoes("default");
    await user.click(screen.getByRole("button", { name: m.feedback_see_sent() }));
    const row = (await screen.findByText("답을 기다리는 제보")).closest("li") as HTMLElement;
    expect(within(row).getByText(m.feedback_state_sent())).toBeTruthy();
  });
});

describe("app.feedbackform.02: a report with no kind or no words cannot go", () => {
  test("app.feedbackform.02: before a kind is chosen the send is off and a line beside it says to choose one; with no words the press says what to write and nothing is sent", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    // nothing is chosen at first, and the send is off with the one line beside it
    expect(chosen(m.feedback_kind_idea)).toBe(false);
    expect(chosen(m.feedback_kind_bug)).toBe(false);
    expect(send().hasAttribute("disabled")).toBe(true);
    expect(
      within(send().parentElement as HTMLElement).getByText(m.feedback_need_kind()),
    ).toBeTruthy();
    await user.type(field(), "글만 있어요");
    expect(send().hasAttribute("disabled")).toBe(true);
    await user.click(send());
    expect(posts()).toEqual([]);

    // a kind and only blanks: the press is taken, says what to do under the words, and sends nothing
    await user.clear(field());
    await user.click(kind(m.feedback_kind_bug));
    expect(send().hasAttribute("disabled")).toBe(false);
    expect(screen.queryByText(m.feedback_need_kind())).toBeNull();
    writeWords("   \n  ");
    await user.click(send());
    expect(await screen.findByText(m.feedback_need_text())).toBeTruthy();
    expect(field().getAttribute("aria-invalid")).toBe("true");
    expect(posts()).toEqual([]);
    expect(await waitingWrites()).toEqual([]);
    expect(mockState().feedback.length).toBe(2);

    // writing clears the words' complaint
    await user.type(field(), "고쳐 적어요");
    await waitFor(() => expect(screen.queryByText(m.feedback_need_text())).toBeNull());
  });
});

describe("app.feedbackform.03: the server refuses a report as invalid", () => {
  test("app.feedbackform.03: a report whose context the server's Schema does not take is kept as a record that was not taken, with its words, and is not sent again by itself", async () => {
    // what an older app wrote: a screen with a date in it, which the contract refuses with INPUT_INVALID
    await openApp("/growth");
    await deviceOf(OWNER).outbox.add({
      key: uuidv7(),
      owner: OWNER,
      operation: "feedback-reports.create",
      input: {
        id: newId("fbk"),
        kind: "bug",
        text: "앱을 열면 느려요",
        context: { ...validContext(), screen: "/day/2026-11-26" },
      },
      createdAt: Date.now(),
    });
    await openApp("/rejected");
    await waitFor(async () => expect((await refusedWrites()).length).toBe(1), { timeout: 4000 });
    await screen.findByText(m.rejected_text_invalid());
    const card = recordOf("앱을 열면 느려요");
    expect(card.textContent).toContain(m.feedback_kind_bug());
    // the person can take the words with them; the server will refuse the same thing again, so no `다시 보내기`
    expect(within(card).getByRole("button", { name: m.rejected_copy_text() })).toBeTruthy();
    expect(within(card).queryByRole("button", { name: m.rejected_resend() })).toBeNull();
    expect(mockState().feedback.length).toBe(2);
    expect((await refusedWrites()).map((row) => row.code)).toEqual(["INPUT_INVALID"]);
    expect(await waitingWrites()).toEqual([]);
    await settle(1500);
    goOffline();
    goOnline();
    await settle(300);
    expect(posts().length).toBe(1);
  });
});

describe("app.feedbackform.04: what goes along is made only of what the contract takes", () => {
  test("a photo that could not be opened before upload is included in the sent report", async () => {
    const { user } = await openApp("/growth");
    // openApp starts a fresh module instance, including the in-memory failure ring.
    const { PhotoUnreadable } = await import("~/shared/lib/image/index.ts");
    const { reportPhotoFailure } = await import("~/shared/telemetry/index.ts");
    reportPhotoFailure(
      new PhotoUnreadable("decoder offline", "other", {
        stage: "codec_wasm",
        errorName: "RuntimeError",
        format: "heif",
      }),
      new File(["private photo"], "private.heic", { type: "image/heic" }),
    );
    await openReportPage(user);
    const label = contextList().textContent ?? "";
    const id = /PHOTO_CODEC_WASM_FAILED · ([a-f\d-]{36})/.exec(label)?.[1];
    expect(id, label).toBeDefined();
    expect(label).not.toContain("private");
    await user.click(kind(m.feedback_kind_bug));
    await user.type(field(), "사진을 못 올렸어요");
    await user.click(send());
    await waitFor(() =>
      expect(mine("사진을 못 올렸어요")?.context.failures).toContainEqual({
        code: "PHOTO_CODEC_WASM_FAILED",
        requestId: id,
      }),
    );
  });
  test("app.feedbackform.04: the device, the failures and the screen are shown and sent as tokens, never as free text or a date", async () => {
    const agent = vi
      .spyOn(navigator, "userAgent", "get")
      .mockReturnValue("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36");
    const language = vi.spyOn(navigator, "language", "get").mockReturnValue("한국어 ko_KR");
    try {
      device.standalone(true);
      // reads that failed leave their codes and request numbers on the device
      serverIs({ scenario: "error" });
      const { user } = await openApp("/growth");
      await settle(800);
      serverDoes("default");
      await openReportPage(user);
      const shown = contextList().textContent ?? "";
      expect(shown).toContain("Android 14");
      expect(shown).toContain(m.feedback_device_installed());
      expect(shown).toContain(m.common_tab_growth());
      // the screen is said by its name only, and the contract's number is no word of its own
      expect(shown).not.toContain(" · /");
      expect(shown).not.toContain("규격");
      expect(shown).not.toContain("형식");
      expect(shown).toContain(m.feedback_attached_language({ language: "ko_KR" }));
      const failures = shown.match(/STORE_UNAVAILABLE · req_[0-9a-f-]+/g) ?? [];
      expect(failures.length).toBeGreaterThan(0);
      expect(failures.length).toBeLessThanOrEqual(5);
      // the page says how many, in words; the codes and request numbers are under 자세히 보기, closed, and are what is sent
      expect(shown).toContain(m.feedback_attached_error_count({ count: failures.length }));
      const folds = within(contextList())
        .getAllByText(m.feedback_attached_more())
        .map((summary) => summary.closest("details"));
      // one for the failures and one for the device, each closed
      expect(folds).toHaveLength(2);
      expect(folds.every((fold) => fold !== null && !fold.open)).toBe(true);
      expect(folds.filter((fold) => fold?.textContent?.includes(failures[0] ?? "")).length).toBe(1);
      // of the device a person reads the system and whether it is installed; how it stores, the size of its screen, its language and its time zone are under the other
      const deviceFold = folds.find((fold) => fold?.textContent?.includes("ko_KR"));
      for (const detail of [
        m.feedback_device_not_persisted(),
        m.feedback_attached_language({ language: "ko_KR" }),
      ])
        expect(deviceFold?.textContent, detail).toContain(detail);
      expect(deviceFold?.textContent).toMatch(/화면 \d+×\d+/);
      expect(deviceFold?.textContent).toMatch(/시간대 \S+/);
      const lines = [...contextList().querySelectorAll("dd")].map((line) => line.textContent ?? "");
      expect(lines.some((line) => /req_|STORE_UNAVAILABLE/.test(line))).toBe(false);
      expect(lines.some((line) => /ko_KR|저장 방식|시간대|화면 \d/.test(line))).toBe(false);
      // the language the device gave is cut to the token the contract takes
      expect(shown).not.toContain("한국어");

      await user.click(kind(m.feedback_kind_bug));
      await user.type(field(), "기기 정보가 같이 가요");
      await user.click(send());
      await waitFor(() => expect(mine("기기 정보가 같이 가요")).toBeDefined());
      const context = mine("기기 정보가 같이 가요")?.context;
      expect(Schema.is(FeedbackContext)(context)).toBe(true);
      expect(context?.device).toMatchObject({ os: "android", osVersion: "14", installed: true });
      expect(context?.device.language).toBe("ko_KR");
      expect(context?.failures.length).toBe(failures.length);
      expect(context?.failures[0]?.code).toBe("STORE_UNAVAILABLE");
      expect(JSON.stringify(context)).not.toMatch(/\d{4}-\d{2}-\d{2}|[가-힣]/);
    } finally {
      agent.mockRestore();
      language.mockRestore();
    }
  });

  test("app.feedbackform.04: the screen is the one the person came from, as the router's pattern, and the menu when the page was opened by its address", async () => {
    const first = await openApp("/growth");
    await openReportPage(first.user);
    expect(contextList().textContent).toContain(m.common_tab_growth());
    expect(contextList().textContent).not.toContain("/growth");
    await openApp("/feedback");
    await screen.findByRole("textbox", { name: m.feedback_text_label() });
    expect(contextList().textContent).toContain(m.settings_title());
    expect(contextList().textContent).not.toContain("/settings");
  });

  test("app.feedbackform.04: the page left and opened again from the menu names itself, not its address", async () => {
    device.reduceMotion(true);
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    // the menu comes back with the page just left as the screen before it
    await user.click(await screen.findByRole("link", { name: m.feedback_entry() }));
    await screen.findByRole("textbox", { name: m.feedback_text_label() });
    expect(contextList().textContent).toContain(
      `${m.feedback_attached_screen()}${m.feedback_title()}`,
    );
    expect(contextList().textContent).not.toContain("/feedback");
  });

  test("app.feedbackform.04: every screen a person can be on has a name, so no address is ever what is read; the value sent is still the pattern", async () => {
    const { router } = await import("~/app/router.tsx");
    const { SCREEN_NAMES, screenNameOf } =
      await import("~/features/feedback-form/model/screen-names.ts");
    // the dev server's gallery is a tool of the makers, not a screen a person is on
    const patterns = Object.keys(router.routesByPath).filter(
      (path) => !path.startsWith("/login") && !path.startsWith("/dev/"),
    );
    expect(patterns.length).toBeGreaterThan(15);
    for (const pattern of patterns) {
      expect(Object.hasOwn(SCREEN_NAMES, pattern), `no name for ${pattern}`).toBe(true);
      expect(screenNameOf(pattern), pattern).not.toContain("/");
    }
    // the sent pattern is not changed by the name
    expect(screenNameOf("/day/$date/items/$id")).toBe(m.day_form_title_edit());
  });
});

describe("app.feedbackform.05: what is typed stays on the device", () => {
  test("app.feedbackform.05: going back, a reload and a closed app keep the kind and the words, and a sent report leaves none", async () => {
    device.reduceMotion(true);
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_bug));
    await user.type(field(), "쓰다가 만 글");
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    // going back with words not sent asks first; 나가기 leaves them as the page's draft
    await screen.findByRole("alertdialog", { name: m.common_leave_title() });
    await user.click(screen.getByRole("button", { name: m.common_leave_go() }));
    await user.click(await screen.findByRole("link", { name: m.feedback_entry() }));
    await screen.findByRole("textbox", { name: m.feedback_text_label() });
    await waitFor(() => expect(words()).toBe("쓰다가 만 글"));
    expect(chosen(m.feedback_kind_bug)).toBe(true);
    expect(words()).toBe("쓰다가 만 글");

    // the app is closed and opened again at the page
    await openApp("/feedback");
    await screen.findByRole("textbox", { name: m.feedback_text_label() });
    await waitFor(() => expect(words()).toBe("쓰다가 만 글"));
    expect(chosen(m.feedback_kind_bug)).toBe(true);
    expect(await rowsInTable("drafts")).toHaveLength(1);

    // sent: the draft is let go and the page opens blank
    const again = await openApp("/feedback");
    await waitFor(() => expect(words()).toBe("쓰다가 만 글"));
    await again.user.click(send());
    await waitFor(() => expect(mine("쓰다가 만 글")).toBeDefined());
    await waitFor(async () => expect(await rowsInTable("drafts")).toHaveLength(0));
    await openApp("/feedback");
    await screen.findByRole("textbox", { name: m.feedback_text_label() });
    expect(words()).toBe("");
    expect(chosen(m.feedback_kind_bug)).toBe(false);
  });

  test("app.feedbackform.05: leaving the page gives the focus back to the row that opened it", async () => {
    device.reduceMotion(true);
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(screen.getByRole("button", { name: m.common_back() }));
    const row = await screen.findByRole("link", { name: m.feedback_entry() });
    await waitFor(() => expect(document.activeElement).toBe(row));
  });
});

describe("app.feedbackform.06: a report sent with no connection", () => {
  test("app.feedbackform.06: the form and the toast say it waits on the device, the list says 올리는 중, and it goes up once the connection is back, once", async () => {
    const { user } = await openApp("/growth");
    await screen.findByRole("link", { name: m.settings_title() });
    cutConnection();
    await openReportPage(user);
    // before the press the form says what will happen, under the send
    expect(
      within(send().parentElement as HTMLElement).getByText(m.feedback_offline_note()),
    ).toBeTruthy();
    await user.click(kind(m.feedback_kind_idea));
    await user.type(field(), "연결이 없을 때 쓴 제안");
    await user.click(send());
    await screen.findByText(m.feedback_offline_toast());
    expect(screen.queryByText(m.feedback_sent_toast())).toBeNull();
    const waiting = await waitingWrites();
    expect(waiting.map((row) => row.operation)).toEqual(["feedback-reports.create"]);
    expect(posts()).toEqual([]);
    expect(mine("연결이 없을 때 쓴 제안")).toBeUndefined();

    // the list shows it at once, as on its way and not as sent
    await user.click(await screen.findByRole("button", { name: m.feedback_see_sent() }));
    const row = (await screen.findByText("연결이 없을 때 쓴 제안")).closest("li") as HTMLElement;
    expect(within(row).getByText(m.feedback_state_waiting())).toBeTruthy();
    expect(within(row).queryByText(m.feedback_state_sent())).toBeNull();
    // the calendar day of the moment it was written, not the day the person is in (they differ from midnight to six)
    expect(row.textContent).toContain(
      `${m.feedback_kind_idea()} · ${formatShort(dateOf(new Date()))}`,
    );

    // the connection is back: it goes up with what it carried, and the list holds it once, as sent
    restoreConnection();
    await waitFor(async () => expect(await waitingWrites()).toEqual([]), { timeout: 4000 });
    const got = mine("연결이 없을 때 쓴 제안");
    expect(got?.context).toEqual(Option.getOrUndefined(decodeCarried(waiting[0]?.input))?.context);
    expect(posts().length).toBe(1);
    await waitFor(() => expect(screen.getAllByText("연결이 없을 때 쓴 제안").length).toBe(1));
    await waitFor(() => expect(screen.getAllByText(m.feedback_state_sent()).length).toBe(1));
    expect(screen.queryByText(m.feedback_state_waiting())).toBeNull();
  });
});

describe("app.feedbackform.07: the device cannot keep the write", () => {
  test("app.feedbackform.07: the page stays with the kind and the words and says why, and a second press, once there is room, keeps it under the key it was first sent with", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_bug));
    await user.type(field(), "저장 공간이 가득 찼어요");
    // the server cannot be reached as it is pressed, so the report has to be kept on the device, which cannot
    serverDoes("offline");
    const room = deviceIsFull();
    await user.click(send());
    expect(await screen.findByText(m.errors_device_full())).toBeTruthy();
    // still here, with what was typed
    expect(words()).toBe("저장 공간이 가득 찼어요");
    expect(chosen(m.feedback_kind_bug)).toBe(true);
    expect(await waitingWrites()).toEqual([]);
    expect(screen.queryByText(m.feedback_sent_toast())).toBeNull();
    // and the draft is on the device still
    await waitFor(async () => expect(await rowsInTable("drafts")).toHaveLength(1));
    const first = feedbackKeys();
    expect(first.length).toBe(1);

    room();
    await user.click(send());
    await screen.findByText(m.feedback_offline_toast());
    await waitFor(async () => expect(await rowsInTable("drafts")).toHaveLength(0));
    // the same report: the write on the device and every request carry the key of the first try
    const [kept] = await waitingWrites();
    expect(kept?.key).toBe(first[0]);
    expect(new Set(feedbackKeys()).size).toBe(1);
  });

  test("app.feedbackform.07: with a connection the server's answer is all that is needed: a full device does not stop a report the server takes", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await user.click(kind(m.feedback_kind_bug));
    await user.type(field(), "연결이 있으면 저장 공간은 상관없어요");
    deviceIsFull();
    await user.click(send());
    await screen.findByText(m.feedback_sent_toast());
    expect(mine("연결이 있으면 저장 공간은 상관없어요")).toBeDefined();
    expect(screen.queryByText(m.errors_device_full())).toBeNull();
  });
});

describe("app.feedbackform.14: the send is under the words and what goes along is under the send", () => {
  test("app.feedbackform.14: the words, the send, then what goes along, unfolded, in a person's words, with no line about what is not sent", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    const after = (first: Element, second: Element): boolean =>
      (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(after(field(), send())).toBe(true);
    expect(after(send(), contextList())).toBe(true);
    // nothing to open: what goes along is all in the page, not in a closed disclosure
    expect(contextList().closest("details")).toBeNull();
    expect(screen.queryByRole("button", { name: m.feedback_attached_title() })).toBeNull();
    const shown = contextList().textContent ?? "";
    for (const label of [
      m.feedback_attached_screen(),
      m.feedback_attached_version(),
      m.feedback_attached_pending(),
      m.feedback_attached_errors(),
      m.feedback_attached_device(),
    ])
      expect(shown, label).toContain(label);
    // the words of a person, not the codes of the app: no contract number, no address, a plain 없음
    expect(shown).not.toContain("규격");
    expect(shown).not.toMatch(/·\s*\//);
    expect(shown).toContain(`${m.feedback_attached_screen()}${m.common_tab_growth()}`);
    expect(shown).toContain(m.feedback_attached_none());
    expect(shown).toContain(m.feedback_device_not_persisted());
    // the title is followed by what goes along at once: no line reassures about what is not sent (issue #33)
    const title = screen.getByRole("heading", { name: m.feedback_attached_title() });
    expect(title.nextElementSibling?.tagName).toBe("DL");
    expect(shown).not.toContain("보내지 않아요");
    // the send is the first thing under the words, with the line that says a kind is needed beside it
    expect(
      within(send().parentElement as HTMLElement).getByText(m.feedback_need_kind()),
    ).toBeTruthy();
    void user;
  });
});

describe("app.feedbackform.15: the words field and its count", () => {
  test("app.feedbackform.15: the count is not there before 3600 letters, is there from 3600, and the field grows to eight lines and no further", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    const count = (): string =>
      screen
        .getAllByRole("status")
        .map((each) => each.textContent)
        .join("");
    writeWords("가".repeat(3599));
    expect(count()).not.toContain("/4000");
    writeWords("가".repeat(3600));
    await waitFor(() => expect(count()).toContain(m.record_count({ count: 3600, max: 4000 })));
    expect(m.record_count({ count: 3600, max: 4000 })).toBe("3600/4000");
    // the count sits in the field's own block, under it at the right, so it moves nothing when it comes
    const block = field().closest("div")?.parentElement?.parentElement as HTMLElement;
    expect(within(block).getByText("3600/4000")).toBeTruthy();
    // the field stops at 4000 and at eight lines; what is more is scrolled inside it
    expect(field().getAttribute("maxlength")).toBe("4000");
    expect(field().style.maxHeight).toBe("calc(8lh + 1.5rem)");
    expect(field().style.overflowY).toBe("auto");
    void user;
  });
});

describe("app.feedbackform.18: the arrow keys choose the kind", () => {
  test("app.feedbackform.18: Tab enters the kinds once, an arrow key moves the focus and chooses, and the other arrow goes back", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    expect(chosen(m.feedback_kind_idea)).toBe(false);
    expect(chosen(m.feedback_kind_bug)).toBe(false);
    kind(m.feedback_kind_idea).focus();
    // a key is let go after the focus has moved, as on a real keyboard (the radio group chooses on the move)
    const arrow = async (key: string): Promise<void> => {
      await user.keyboard(`{${key}>}`);
      await user.keyboard(`{/${key}}`);
    };
    await arrow("ArrowRight");
    expect(document.activeElement).toBe(kind(m.feedback_kind_bug));
    expect(chosen(m.feedback_kind_bug)).toBe(true);
    expect(chosen(m.feedback_kind_idea)).toBe(false);
    await arrow("ArrowLeft");
    expect(document.activeElement).toBe(kind(m.feedback_kind_idea));
    expect(chosen(m.feedback_kind_idea)).toBe(true);
    expect(chosen(m.feedback_kind_bug)).toBe(false);
    // the send is no longer waiting for a kind
    expect(send().hasAttribute("disabled")).toBe(false);
  });
});

describe("app.feedbackform.19: what is behind a page is not reachable", () => {
  test("app.feedbackform.19: while the page is open the screen behind it is inert and Tab stays on the page, there is no tab bar on it, and what was behind is let go when it is left", async () => {
    device.reduceMotion(true);
    const { user } = await openApp("/growth");
    // (the app's own tab bar: the frame drawn while it opens has one that is gone by now)
    await screen.findByRole("link", { name: m.settings_title() });
    const tabs = (): HTMLElement => screen.getByRole("navigation", { name: m.common_tab_bar() });
    expect(tabs().closest("[inert]")).toBeNull();
    await openReportPage(user);
    // a form shows no tabs, and the screen behind is inert too (whatever the first screen was), and what the page has is not
    expect(
      screen
        .getByRole("navigation", { name: m.common_tab_bar(), hidden: true })
        .hasAttribute("inert"),
    ).toBe(true);
    expect(field().closest("[inert]")).toBeNull();
    expect(send().closest("[inert]")).toBeNull();

    // what Tab could reach: the browser skips an inert element, and jsdom does not, so the proof is that every
    // control outside the page is inert (the page's own are not)
    const layer = field().closest("[data-scroll-restoration-id=page]") as HTMLElement;
    const controls = [
      ...document.querySelectorAll<HTMLElement>("a[href], button, input, textarea"),
    ];
    const behind = controls.filter((control) => !layer.contains(control));
    for (const control of behind) expect(control.closest("[inert]")).not.toBeNull();
    // (a place the page holds for what is not there yet, the draft's line, is shut on purpose: it says so, `aria-hidden`)
    expect(
      controls
        .filter(
          (control) => layer.contains(control) && control.closest("[aria-hidden=true]") === null,
        )
        .every((c) => c.closest("[inert]") === null),
    ).toBe(true);

    await user.click(screen.getByRole("button", { name: m.common_back() }));
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: m.feedback_text_label() })).toBeNull(),
    );
    expect(tabs().closest("[inert]")).toBeNull();
    expect(document.querySelectorAll("[inert]").length).toBe(0);
  });
});

describe("app.feedbackform.22: where the focus is", () => {
  test("app.feedbackform.22: the page opens with the focus on the first thing to do, the kind 제안, and a press with no words leaves it in the words field", async () => {
    const { user } = await openApp("/growth");
    await openReportPage(user);
    await waitFor(() => expect(document.activeElement).toBe(kind(m.feedback_kind_idea)));
    // a kind chosen and nothing written: the press says what to write, and the focus is where it is written
    await user.click(kind(m.feedback_kind_bug));
    await user.click(send());
    expect(await screen.findByText(m.feedback_need_text())).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field()));
  });
});
