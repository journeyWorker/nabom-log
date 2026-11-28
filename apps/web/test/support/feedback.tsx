/**
 * What the tests of the report's screens need beyond `dom.tsx`: the connection cut and put back, the requests that
 * reached the network, a device whose storage is full, and the walk from the calendar to the report's page. They stand
 * here and not in `dom.tsx` because that file is shared with other branches.
 */
import { fireEvent } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, onTestFinished, vi, type MockInstance } from "vite-plus/test";
import { m, type Say } from "~/shared/i18n/index.ts";
import { FeedbackContext } from "@nabom/domain";
import { Schema } from "effect";
import { goOffline, goOnline, mockState, screen, serverDoes } from "./dom.tsx";
import { todayOf } from "~/shared/lib/dates.ts";
import { seedFeedback, type FeedbackMockRow } from "../../mocks/feedback/index.ts";

/** The browser says there is no connection and nothing reaches the server: airplane mode. */
export const cutConnection = (): void => {
  serverDoes("offline");
  goOffline();
};

/** The connection is back and the server answers as one that works. */
export const restoreConnection = (): void => {
  serverDoes("default");
  goOnline();
};

let requests: Array<string> = [];
let reportKeys: Array<string> = [];
let watch: MockInstance<typeof fetch> | undefined;

/** Registers the request log: every `fetch` of a test is noted as `METHOD /path`, and the log starts empty in each test. */
export const useRequestLog = (): void => {
  beforeEach(() => {
    requests = [];
    reportKeys = [];
    const original = globalThis.fetch;
    watch = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const address = input instanceof Request ? input.url : input;
      const url = new URL(address, "http://localhost");
      requests.push(`${init?.method ?? "GET"} ${url.pathname}`);
      const key = new Headers(init?.headers).get("Idempotency-Key");
      if (key !== null && url.pathname === "/v1/feedback-reports") reportKeys.push(key);
      return original(input, init);
    });
  });
  afterEach(() => watch?.mockRestore());
};

/** What the device sent to the network since the test began (or the last `forgetRequests`), in order. */
export const requestsSent = (): ReadonlyArray<string> => [...requests];

/** The `Idempotency-Key` of every report that reached the network, in order: one key for every try of one report. */
export const feedbackKeys = (): ReadonlyArray<string> => [...reportKeys];

export const forgetRequests = (): void => {
  requests = [];
};

/** The device's storage is full: a write cannot be put on it (until the test ends or `deviceHasRoom`). */
export const deviceIsFull = (): (() => void) => {
  const spy = vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(() => {
    throw new DOMException("the storage is full", "QuotaExceededError");
  });
  onTestFinished(() => spy.mockRestore());
  return () => spy.mockRestore();
};

/** The menu, then the report's page: the way a person gets there. */
export const openReportPage = async (user: UserEvent): Promise<void> => {
  await user.click(await screen.findByRole("link", { name: m.settings_title() }));
  await user.click(await screen.findByRole("link", { name: m.feedback_entry() }));
  await screen.findByRole("textbox", { name: m.feedback_text_label() });
};

/** Writes the words in the field at once (a long text typed key by key is slow and says nothing more). */
export const writeWords = (words: string): void => {
  fireEvent.change(screen.getByRole("textbox", { name: m.feedback_text_label() }), {
    target: { value: words },
  });
};

const DAY = 24 * 60 * 60 * 1000;

/**
 * The clock is `days` days later from now on (it goes on ticking; only `Date` moves, so timers and the
 * database run as they do): the day a report was sent is over. Put back when the test ends.
 */
export const clockSkips = (days: number): void => {
  if (!vi.isFakeTimers()) {
    vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
    onTestFinished(() => void vi.useRealTimers());
  }
  vi.setSystemTime(Date.now() + days * DAY);
};

export const OWNER = "usr_seed001";
export const today = todayOf();

export const kind = (name: Say) => screen.getByRole("radio", { name: name() });
/** Whether a kind is the chosen one (the radio's own state). */
export const chosen = (name: Say): boolean => {
  const radio = kind(name);
  return radio.getAttribute("aria-checked") === "true";
};
export const send = () => screen.getByRole("button", { name: m.feedback_send() });
export const contextList = () => screen.getByRole("region", { name: m.feedback_attached_title() });
export const field = () => screen.getByRole("textbox", { name: m.feedback_text_label() });
/** What the words field holds now. */
export const words = (): string => {
  const element = field();
  if (!(element instanceof HTMLTextAreaElement)) throw new Error("the words are not a text area");
  return element.value;
};
export const decodeCarried = Schema.decodeUnknownOption(
  Schema.Struct({ context: FeedbackContext }),
);
/** The record on `/rejected` that holds these words, as it is drawn now (a record waiting and the same one refused are two rows). */
export const recordOf = (text: string): HTMLElement => {
  const row = screen.getByText(text).closest("li");
  if (row === null) throw new Error(`no record holds ${text}`);
  return row;
};
export const posts = (): ReadonlyArray<string> =>
  requestsSent().filter((request) => request === "POST /v1/feedback-reports");
export const mine = (text: string): FeedbackMockRow | undefined =>
  mockState().feedback.find((row) => row.text === text);

/** The context the server's seeded reports came with: one that is valid as the contract has it. */
export const validContext = (): FeedbackMockRow["context"] => {
  const [first] = seedFeedback(today);
  if (first === undefined) throw new Error("the mock seeds no report to take a context from");
  return first.context;
};

/** A report of the server's memory with the day's count in mind: `count` of them were sent today by this person. */
export const sentToday = (count: number): ReadonlyArray<FeedbackMockRow> =>
  Array.from({ length: count }, (_, at) => ({
    owner: OWNER,
    report: {
      id: `fbk_01930000-0000-7000-8000-${String(at).padStart(12, "0")}`,
      kind: "idea" as const,
      firstLine: `오늘 ${at}번째`,
      createdAt: Date.now() - at,
      state: "sent" as const,
    },
    text: `오늘 ${at}번째`,
    context: validContext(),
    issue: undefined,
  }));

/** The row a report's first line is on, as the list draws it. */
export const rowOf = (text: string): HTMLElement => {
  const row = screen.getByText(text, { exact: false }).closest("li");
  if (row === null) throw new Error(`no row holds ${text}`);
  return row;
};
