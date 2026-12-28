// @vitest-environment jsdom
import type { PostHog } from "posthog-js";
import { describe, expect, test, vi } from "vite-plus/test";
import { upload } from "~/shared/api/call.ts";
import { PhotoUnreadable } from "~/shared/lib/image/jpeg.ts";
import { clientHeaders, noteSession, screenClass } from "~/shared/telemetry/client-tag.ts";
import { Event, type EventName } from "~/shared/telemetry/events.ts";
import { reportPhotoFailure } from "~/shared/telemetry/failures.ts";
import {
  configureTelemetry,
  createTelemetry,
  hearUncaught,
  telemetry,
} from "~/shared/telemetry/telemetry.ts";
import { handlersOf } from "~/shared/telemetry/write-events.ts";

/** The PostHog the app loads, whose part that hears errors cannot be had (a blocker that knows its name). */
const sdk = vi.hoisted(() => ({
  init: vi.fn(),
  register: vi.fn(),
  get_session_id: () => "",
  onSessionId: vi.fn(),
  capture: vi.fn(),
  captureException: vi.fn(),
}));
vi.mock("posthog-js", () => ({ default: sdk }));
vi.mock("posthog-js/dist/exception-autocapture", () => {
  throw new Error("blocked");
});

/** A PostHog that keeps the calls made to it, loaded when `release` is called. */
const fakePostHog = () => {
  const calls: Array<readonly [string, ...unknown[]]> = [];
  const posthog = {
    capture: (...args: unknown[]) => calls.push(["capture", ...args]),
    identify: (...args: unknown[]) => calls.push(["identify", ...args]),
    reset: () => calls.push(["reset"]),
    captureException: (...args: unknown[]) => calls.push(["exception", ...args]),
  } as unknown as PostHog;
  const { promise, resolve } = Promise.withResolvers<PostHog>();
  return { calls, load: () => promise, release: () => resolve(posthog) };
};

const settle = () => new Promise((done) => setTimeout(done, 0));

describe("what the app tells PostHog", () => {
  test("what is told before PostHog has loaded waits and goes in the order it was told; a person is identified once, again when more is known of them, and forgotten on a reset", async () => {
    const { calls, load, release } = fakePostHog();
    const telemetry = createTelemetry(() => load);
    telemetry.start();
    telemetry.track(Event.AppOpened, { is_installed: true });
    telemetry.identify("usr_1", { name: "사용자 A", is_operator: false });
    telemetry.identify("usr_1", { name: "사용자 A", is_operator: false });
    telemetry.pageview("/_app/calendar");
    await settle();
    expect(calls).toEqual([]);
    release();
    await settle();
    telemetry.identify("usr_1", { name: "사용자 A", email: "a@example.com", is_operator: false });
    telemetry.reset();
    telemetry.identify("usr_2", { name: "사용자 B", is_operator: true });
    await settle();
    expect(calls.map(([call, ...rest]) => [call, rest[0]])).toEqual([
      ["capture", "App Opened"],
      ["identify", "usr_1"],
      ["capture", "$pageview"],
      ["identify", "usr_1"],
      ["reset", undefined],
      ["identify", "usr_2"],
    ]);
    expect(calls[3]?.[2]).toMatchObject({ email: "a@example.com" });
  });

  test("PostHog is not loaded before the app says so, and what was told before goes with the time it was told at", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-23T12:00:00Z"), toFake: ["Date"] });
    try {
      const { calls, load, release } = fakePostHog();
      const loader = vi.fn(load);
      const telemetry = createTelemetry(() => loader);
      telemetry.track(Event.AppOpened, { is_installed: true });
      vi.setSystemTime(new Date("2026-12-23T12:00:02Z"));
      telemetry.pageview("/_app/day");
      await settle();
      expect(loader).not.toHaveBeenCalled();
      vi.setSystemTime(new Date("2026-12-23T12:00:05Z"));
      telemetry.start();
      release();
      await settle();
      expect(loader).toHaveBeenCalledTimes(1);
      telemetry.pageview("/_app/calendar");
      await settle();
      expect(calls.map(([, event, , options]) => [event, options])).toEqual([
        ["App Opened", { timestamp: new Date("2026-12-23T12:00:00Z") }],
        ["$pageview", { timestamp: new Date("2026-12-23T12:00:02Z") }],
        // told with PostHog there: its own clock says when
        ["$pageview", undefined],
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  test("an event told as the page goes to the back is sent at once, in the way that outlives the page", async () => {
    const { calls, load, release } = fakePostHog();
    release();
    const telemetry = createTelemetry(() => load);
    telemetry.start();
    telemetry.track(Event.AppOpened, { is_installed: true });
    await settle();
    telemetry.track(
      Event.AppUpdateInterrupted,
      { install_ms: 3000, kept_file_count: 40 },
      { leaving: true },
    );
    await settle();
    expect(calls.at(-1)).toEqual([
      "capture",
      "App Update Interrupted",
      { install_ms: 3000, kept_file_count: 40 },
      { send_instantly: true, transport: "sendBeacon" },
    ]);
  });

  test("an error does not wait for the first screen: PostHog is loaded for it, and what was told before it goes first", async () => {
    const { calls, load, release } = fakePostHog();
    release();
    const telemetry = createTelemetry(() => load);
    telemetry.track(Event.AppOpened, { is_installed: true });
    telemetry.exception(new Error("the screen threw"), { failure: "render" });
    await settle();
    expect(calls.map(([call]) => call)).toEqual(["capture", "exception"]);
  });

  test("with PostHog off nothing is loaded or sent and nothing throws", () => {
    const telemetry = createTelemetry(() => undefined);
    telemetry.start();
    telemetry.track(Event.AppOpened, { is_installed: false });
    telemetry.identify("usr_1", { name: "x", is_operator: false });
    telemetry.exception(new Error("x"));
    telemetry.reset();
  });

  test("a write tells what was done and never what was written: titles, notes, lines, diaries and names are not in what is sent", () => {
    const told: Array<readonly [EventName, unknown]> = [];
    const handlers = handlersOf((event, props) => void told.push([event, props]));
    handlers["plan-items.create"]?.({
      id: "itm_1",
      title: "비밀 제목",
      category: "todo",
      placement: { kind: "someday" },
      memo: "비밀 메모",
      place: { text: "비밀 장소" },
    } as never);
    handlers["days.diary"]?.({
      day: "2026-11-20",
      today: "2026-11-20",
      text: "비밀 일기 내용",
    } as never);
    handlers["days.line"]?.({ day: "2026-11-20", today: "2026-11-20", text: "   " } as never);
    handlers["routines.create"]?.({
      id: "rtn_1",
      name: "비밀 루틴",
      color: "blue",
      days: [1, 2, 3],
      today: "2026-11-20",
    } as never);
    handlers["emotions.create"]?.({
      id: "emo_1",
      name: "비밀 감정",
      emoji: "🙂",
      today: "2026-11-20",
    } as never);
    expect(told).toEqual([
      [
        Event.PlanCreated,
        {
          item_kind: "todo",
          plan_category: "todo",
          plan_placement: "someday",
          has_time: false,
          has_place: true,
          has_note: true,
          has_parent: false,
        },
      ],
      [Event.DayDiaryWritten, { is_cleared: false, char_count: 8 }],
      [Event.DayLineWritten, { is_cleared: true, char_count: 0 }],
      [Event.RoutineCreated, { weekday_count: 3 }],
      [Event.EmotionCreated, {}],
    ]);
    expect(JSON.stringify(told)).not.toMatch(/비밀 (제목|메모|장소|루틴|감정)|일기 내용/);
  });

  test("every request says which build, contract and mode it is, and has an id of its own; the visit's session rides along once PostHog has one", () => {
    const first = new Headers();
    const second = new Headers();
    clientHeaders(first);
    noteSession("0198f3a0-1111-7222-8333-444455556666");
    clientHeaders(second);
    noteSession(undefined);
    expect(first.get("x-nabom-client")).toMatch(/^[0-9a-z.-]+;\d+;(standalone|browser)$/);
    expect(first.get("nabom-contract")).toMatch(/^\d+$/);
    expect(first.get("x-request-id")).not.toBe(second.get("x-request-id"));
    expect(first.has("x-nabom-session")).toBe(false);
    expect(second.get("x-nabom-session")).toBe("0198f3a0-1111-7222-8333-444455556666");
  });

  test("a photo's upload with its progress is sent by XMLHttpRequest and carries the same headers as every request", async () => {
    const sent = new Map<string, string>();
    class FakeRequest {
      status = 200;
      responseText = JSON.stringify({ ok: true, data: {}, meta: {} });
      timeout = 0;
      upload = { onprogress: undefined as unknown };
      onload: (() => void) | undefined;
      open = () => undefined;
      abort = () => undefined;
      addEventListener = () => undefined;
      setRequestHeader = (name: string, value: string) => void sent.set(name.toLowerCase(), value);
      send = () => queueMicrotask(() => this.onload?.());
    }
    vi.stubGlobal("XMLHttpRequest", FakeRequest);
    try {
      const form = new FormData();
      form.set("image", new Blob(["image"], { type: "image/jpeg" }), "image.jpg");
      form.set("thumbnail", new Blob(["thumb"], { type: "image/jpeg" }), "thumbnail.jpg");
      await upload("/v1/photos", form, () => undefined);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(sent.get("nabom-contract")).toMatch(/^\d+$/);
    expect(sent.get("x-nabom-client")).toMatch(/;(standalone|browser)$/);
    expect(sent.get("x-request-id")).toBeTruthy();
  });

  test("a photo that could not be made small says why, in the three words the banner uses", () => {
    const track = vi.spyOn(telemetry, "track").mockImplementation(() => undefined);
    vi.spyOn(telemetry, "exception").mockImplementation(() => undefined);
    try {
      reportPhotoFailure(new PhotoUnreadable("no decoder", "format"));
      reportPhotoFailure(new PhotoUnreadable("too slow", "size"));
      reportPhotoFailure(new PhotoUnreadable("not a jpeg"));
      reportPhotoFailure(new Error("worker died"));
      expect(
        track.mock.calls.map(([name, props]) => [
          name,
          (props as Record<string, unknown>).failure_reason,
        ]),
      ).toEqual([
        ["Photo Reduce Failed", "format"],
        ["Photo Reduce Failed", "size"],
        ["Photo Reduce Failed", "other"],
        ["Photo Reduce Failed", "other"],
      ]);
    } finally {
      vi.restoreAllMocks();
    }
  });

  test("a screen from 840px is counted expanded, as the layout draws it", () => {
    const sizeAt = (width: number) => {
      vi.stubGlobal("innerWidth", width);
      return screenClass();
    };
    try {
      expect([599, 600, 839, 840, 1023].map(sizeAt)).toEqual([
        "compact",
        "medium",
        "medium",
        "expanded",
        "expanded",
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("PostHog begins though its part that hears errors cannot be had, and the app goes on hearing them", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    configureTelemetry({
      production: true,
      build: "test",
      isDev: false,
      key: "phc_test",
      apiHost: "https://track.invalid",
    });
    hearUncaught();
    telemetry.start();
    telemetry.track(Event.AppOpened, { is_installed: true });
    await vi.waitFor(() => expect(sdk.capture).toHaveBeenCalled());
    expect(sdk.init.mock.calls[0]?.[1]).toMatchObject({ capture_exceptions: false });
    const error = new Error("nobody caught this");
    window.dispatchEvent(new ErrorEvent("error", { error }));
    await vi.waitFor(() =>
      expect(sdk.captureException).toHaveBeenCalledWith(error, { failure: "uncaught" }),
    );
    vi.restoreAllMocks();
  });
});
