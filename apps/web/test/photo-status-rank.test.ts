/**
 * What a day says of its picked photos (`shared/outbox/photo-status.ts`): the state of each, the one thing the status cell
 * says of them and how many, and what the app bar counts. And how the photos that go together are counted while they do
 * (`photo-batches.ts`).
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import type { OutboxRow, PhotoSlotRow, RejectedRow } from "~/shared/outbox/db.ts";
import {
  beginMaking,
  endMaking,
  failedOnWay,
  forgetWork,
  goTogether,
  onPhotosMissed,
  photoViewerOpened,
  takenOffWay,
  wentUp,
  workOf,
} from "~/shared/outbox/photo-batches.ts";
import type { UploadFailure } from "~/shared/outbox/photo-progress.ts";
import {
  failuresOf,
  placesOfDay,
  statusOfPhoto,
  summaryOf,
  type PhotoFacts,
} from "~/shared/outbox/photo-status.ts";

const DAY = "2026-12-22";
const OTHER = "2026-12-20";

const attach = (id: string, order: number, day = DAY): OutboxRow => ({
  seq: order,
  key: `key-${id}`,
  owner: "usr_a",
  operation: "photos.attach",
  input: { id, day, today: day, order },
  createdAt: order,
});
const detach = (id: string, more: Partial<OutboxRow> = {}): OutboxRow => ({
  ...attach(id, 99),
  operation: "photos.detach",
  input: { id, today: DAY },
  ...more,
});
const refused = (id: string, order: number, code: string, day = DAY): RejectedRow => ({
  ...attach(id, order, day),
  id: order,
  code,
  message: "x",
});
const slot = (id: string, order: number, more: Partial<PhotoSlotRow> = {}): PhotoSlotRow => ({
  id,
  day: DAY,
  order,
  original: false,
  ...more,
});

const facts = (
  given: Partial<Omit<PhotoFacts, "failureOf">> & {
    readonly failed?: Readonly<Record<string, UploadFailure>>;
  },
): PhotoFacts => {
  const rows = given.rows ?? [];
  return {
    rows,
    files: new Set(rows.map((row) => (row.input as { id: string }).id)),
    refused: [],
    slots: [],
    online: true,
    progressOf: () => undefined,
    holdsOriginal: () => false,
    workOf,
    ...given,
    failureOf: (id) => given.failed?.[id],
  };
};
const says = (known: PhotoFacts) => summaryOf(known, DAY, placesOfDay(known, DAY));
const FAILED: UploadFailure = { kind: "failed" };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  forgetWork();
  vi.useRealTimers();
});

describe("record.photo-status.02: the first rank that holds is said, and a failure counts every photo that did not get on", () => {
  const unread = slot("unread", 1, { failed: "read" });
  const old = refused("old", 2, "OPERATION_EXPIRED");
  const failing = attach("failing", 3);
  const going = attach("going", 4);
  const turning = slot("turning", 5);

  test("record.photo-status.02: from every state at once down to nothing", () => {
    const all = {
      rows: [failing, going],
      refused: [old],
      slots: [unread, turning],
      failed: { failing: FAILED },
    };
    expect(says(facts(all))).toEqual({ kind: "retry", count: 3, first: "failing" });
    // without a connection the failed send waits with the others, and the ones being made go up with them
    expect(says(facts({ ...all, online: false }))).toEqual({ kind: "waiting", count: 3 });
    expect(says(facts({ ...all, rows: [going], failed: {} }))).toMatchObject({ kind: "reducing" });
    expect(says(facts({ rows: [going], refused: [old], slots: [unread] }))).toEqual({
      kind: "sending",
      count: 1,
    });
    wentUp(DAY, "up", 6);
    expect(says(facts({ refused: [old], slots: [unread] }))).toEqual({ kind: "sent", count: 1 });
    vi.advanceTimersByTime(3000);
    expect(says(facts({ refused: [old], slots: [unread] }))).toEqual({
      kind: "failed",
      count: 2,
      first: "unread",
    });
    expect(says(facts({}))).toBeUndefined();
  });

  test("record.photo-status.31: a photo only taken off with no connection is unsent on its own day alone", () => {
    const rows = [detach("up", { day: DAY })];
    const known = facts({ rows, files: new Set(), online: false });
    expect(says(known)).toEqual({ kind: "unsent" });
    expect(summaryOf(known, OTHER, [])).toBeUndefined();
    // one that is for the server alone is nothing the person did
    const quiet = [detach("up", { day: DAY, ignoreMissing: true })];
    expect(says(facts({ rows: quiet, files: new Set(), online: false }))).toBeUndefined();
  });
});

describe("record.photo-status.28: a photo that failed", () => {
  test("record.photo-status.28: it stays failed while it is tried again on its own", () => {
    const known = facts({
      rows: [attach("a", 1)],
      failed: { a: FAILED },
      progressOf: () => 0.4,
    });
    expect(placesOfDay(known, DAY).map((place) => place.status)).toEqual([
      { kind: "failed", why: "send", retryable: true },
    ]);
  });

  test("record.photo-status.08: another try is offered only where an original is left, and a closed app is a cause of its own", () => {
    const known = facts({
      slots: [
        slot("kept", 1, { failed: "storage", original: true }),
        slot("lost", 2, { failed: "storage" }),
        slot("here", 3, { failed: "other" }),
        slot("closed", 4, { failed: "read", closed: true }),
        slot("format", 5, { failed: "format", original: true }),
      ],
      refused: [refused("old", 6, "OPERATION_EXPIRED"), refused("bad", 7, "PHOTO_INVALID")],
      holdsOriginal: (id) => id === "here",
    });
    expect(
      placesOfDay(known, DAY).flatMap(({ id, status }) =>
        status.kind === "failed" ? [[id, status.why, status.retryable]] : [],
      ),
    ).toEqual([
      ["kept", "storage", true],
      ["lost", "storage", false],
      ["here", "other", true],
      ["closed", "closed", false],
      ["format", "format", false],
      ["old", "expired", false],
      ["bad", "refused", false],
    ]);
  });

  test("record.photo-status.17 record.photo-status.40: every day's failures are listed once, a waiting photo is none of them", () => {
    const known = {
      rows: [attach("sent-again", 2), attach("failing", 3, OTHER)],
      // the record of the refusal is still in one list as the photo is in the other
      refused: [refused("sent-again", 2, "OPERATION_EXPIRED"), refused("bad", 1, "PHOTO_INVALID")],
      slots: [slot("full", 4, { failed: "storage" })],
      failed: { failing: FAILED },
    };
    const ids = (each: PhotoFacts) => failuresOf(each).map(({ date, id }) => `${date} ${id}`);
    expect(ids(facts(known))).toEqual([`${OTHER} failing`, `${DAY} bad`, `${DAY} full`]);
    expect(ids(facts({ ...known, online: false }))).toEqual([`${DAY} bad`, `${DAY} full`]);
  });

  test("record.photo-status.30: a photo put back on its day after it had gone up waits for the connection too, and one no row names is nowhere", () => {
    const known = { rows: [attach("back", 1)], files: new Set<string>() };
    expect(statusOfPhoto(facts({ ...known, online: false }), DAY, "back")).toEqual({
      kind: "waiting",
    });
    expect(statusOfPhoto(facts(known), DAY, "back")).toEqual({
      kind: "sending",
      progress: undefined,
    });
    expect(statusOfPhoto(facts(known), DAY, "erased")).toBeUndefined();
  });
});

describe("record.photo-status.01: the photos of one pick are counted together", () => {
  const sending = (...ids: ReadonlyArray<string>) =>
    says(facts({ rows: ids.map((id, at) => attach(id, at + 1)) }));

  test("record.photo-status.01: the count stands until all of them are over, then says how many went up, for 3 seconds", () => {
    beginMaking(DAY, ["a", "b", "c"], true);
    // the first goes up while the others are still being made small
    endMaking(DAY, "a", "line");
    wentUp(DAY, "a", 1);
    endMaking(DAY, "b", "line");
    endMaking(DAY, "c", "line");
    expect(sending("b", "c")).toEqual({ kind: "sending", count: 3 });
    wentUp(DAY, "b", 2);
    expect(sending("c")).toEqual({ kind: "sending", count: 3 });
    wentUp(DAY, "c", 3);
    expect(sending()).toEqual({ kind: "sent", count: 3 });
    vi.advanceTimersByTime(2999);
    expect(sending()).toEqual({ kind: "sent", count: 3 });
    // one taken off right after it went up is not drawn by its mark
    takenOffWay("b");
    expect(placesOfDay(facts({}), DAY).map((place) => place.id)).not.toContain("b");
    vi.advanceTimersByTime(1);
    expect(sending()).toBeUndefined();
  });

  test("record.photo-status.06: photos sent again are counted anew, without the ones that had gone up", () => {
    beginMaking(DAY, ["a", "b"], true);
    endMaking(DAY, "a", "line");
    endMaking(DAY, "b", "line");
    wentUp(DAY, "a", 1);
    failedOnWay("b");
    goTogether(DAY, ["b"]);
    expect(sending("b")).toEqual({ kind: "sending", count: 1 });
    wentUp(DAY, "b", 2);
    expect(sending()).toEqual({ kind: "sent", count: 1 });
  });

  test("record.photo-status.03: a pick that takes more than 10 seconds says so and keeps its n of m, and one taken off ends the wait for it", () => {
    beginMaking(DAY, ["a", "b", "c"], true);
    endMaking(DAY, "a", "line");
    const slots = [slot("b", 2), slot("c", 3)];
    expect(says(facts({ slots }))).toEqual({ kind: "reducing", done: 1, total: 3, slow: false });
    vi.advanceTimersByTime(10_000);
    expect(says(facts({ slots }))).toEqual({ kind: "reducing", done: 1, total: 3, slow: true });
    takenOffWay("b");
    endMaking(DAY, "c", "failed");
    wentUp(DAY, "a", 1);
    expect(sending()).toEqual({ kind: "sent", count: 1 });
  });

  test("record.photo-status.18: what does not get on while the large view is open is told once for its pick, and nothing when it is not", () => {
    const told: number[] = [];
    const stop = onPhotosMissed((count) => told.push(count));
    const closed = photoViewerOpened();
    beginMaking(DAY, ["a", "b", "c"], true);
    endMaking(DAY, "a", "failed");
    endMaking(DAY, "b", "line");
    endMaking(DAY, "c", "line");
    failedOnWay("b");
    expect(told).toEqual([]);
    wentUp(DAY, "c", 3);
    expect(told).toEqual([2]);
    closed();
    beginMaking(DAY, ["d"], true);
    endMaking(DAY, "d", "failed");
    expect(told).toEqual([2]);
    stop();
  });
});
