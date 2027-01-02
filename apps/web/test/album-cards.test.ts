/**
 * What a card of the album shows during a visit (decisions D40, D150): each row is a course of events, step by step, as
 * the server's answer the visit holds and what the device has, and what the card shows after it.
 */
import { describe, expect, test } from "vite-plus/test";
import { cardsWith } from "~/entities/insight/model/reread-album.ts";
import {
  composeCards,
  NO_VISIT,
  type Month,
  type VisitCards,
} from "~/pages/album/model/compose-cards.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";
import type { AppliedRow, DevicePhoto } from "~/shared/outbox/index.ts";

const DAY = "2026-12-10";
/** A moment the photos of a row were picked at, `n` apart in the order of picking. */
const at = (n: number): number => Date.UTC(2026, 11, 10, 3, 0, n);
/* the id of the photo picked at `n`, the same at every call: the ids of one picking are made first, before the photos have their places, so an id says nothing of the order */
const ids = new Map<number, string>();
const pho = (n: number): string => {
  const id = ids.get(n) ?? `pho_${uuidv7(at(0))}`;
  ids.set(n, id);
  return id;
};

type How = "reducing" | "sending" | "failed" | "refused";

const device = (
  n: number,
  how: How,
  more: { readonly order?: number; readonly reached?: boolean } = {},
): DevicePhoto => ({
  id: pho(n),
  date: DAY,
  order: more.order ?? at(n),
  reached: more.reached ?? false,
  status:
    how === "failed"
      ? { kind: "failed", why: "send", retryable: true }
      : how === "refused"
        ? { kind: "failed", why: "refused", retryable: false }
        : how === "sending"
          ? { kind: "sending", progress: undefined }
          : { kind: "reducing" },
});

/** The server's card of a day: the photos picked at `shown`, and `more` it does not name; words alone with none. */
const served = (shown: ReadonlyArray<number>, more = 0, day = DAY): Month => ({
  month: day.slice(0, 7),
  cards: [
    {
      day,
      photos: shown.map(pho),
      photoOrders: shown.map(at),
      morePhotos: more,
      ...(shown.length === 0 ? { line: "한 줄" } : {}),
    },
  ],
});

interface Step {
  /** The month on the head; `DAY`'s unless a row says another. */
  readonly upTo?: string;
  readonly months?: ReadonlyArray<Month>;
  readonly hasMore?: boolean;
  readonly device: ReadonlyArray<DevicePhoto>;
  readonly takenOff?: ReadonlyArray<number>;
  /** Picked on the card itself while it had no picture, from this step on. */
  readonly asked?: ReadonlyArray<number>;
  /** The card of the day after the step: its pictures and its `+N`; `null` for no card; `empty` for a pile with none. */
  readonly card: readonly [ReadonlyArray<number>, number] | "empty" | null;
}

const walk = (steps: ReadonlyArray<Step>): void => {
  let visit: VisitCards = NO_VISIT;
  let months: ReadonlyArray<Month> = [];
  let hasMore = false;
  const asked = new Set<string>();
  for (const [index, step] of steps.entries()) {
    months = step.months ?? months;
    hasMore = step.hasMore ?? hasMore;
    const gone = (step.takenOff ?? []).map(pho);
    for (const n of step.asked ?? []) asked.add(pho(n));
    const input = {
      months,
      upTo: step.upTo ?? "2026-12",
      hasMore,
      device: step.device,
      takenOff: (id: string) => gone.includes(id),
      asked,
    };
    const composed = composeCards(visit, input);
    visit = composed.visit;
    const card = composed.months.flatMap((each) => each.cards).find((each) => each.day === DAY);
    const shown =
      card === undefined
        ? null
        : composed.emptied.has(DAY)
          ? "empty"
          : [card.photos, card.morePhotos];
    const expected =
      step.card === null || step.card === "empty"
        ? step.card
        : [step.card[0].map(pho), step.card[1]];
    expect({ index, shown }).toEqual({ index, shown: expected });
    // the same input again changes nothing: the screen may work it out as often as it draws
    expect(composeCards(visit, input).visit).toBe(visit);
  }
};

describe("D150: the cards of a visit", () => {
  test.each<readonly [string, ReadonlyArray<Step>]>([
    [
      "record.photo-status.46: a day with no card: one is added on it while the first goes up, and the card never goes",
      [
        { months: [], device: [device(1, "sending")], card: [[1], 0] },
        { device: [device(1, "sending"), device(2, "reducing")], card: [[1], 0] },
        { device: [device(2, "sending")], card: [[1], 0] },
        { device: [], card: [[1, 2], 0] },
      ],
    ],
    [
      "record.photo-status.46: a card of words with a photo on its way keeps its pile as that one and another go up",
      [
        { months: [served([])], device: [device(1, "sending")], card: [[1], 0] },
        { device: [device(1, "sending"), device(2, "sending")], card: [[1], 0] },
        { device: [], card: [[1, 2], 0] },
      ],
    ],
    [
      "record.photo-status.59: a card of words grows no pile for a photo that was not picked on it, and the next visit has it",
      [
        { months: [served([])], device: [], card: [[], 0] },
        { device: [device(2, "sending")], card: [[], 0] },
        { device: [], card: [[], 0] },
      ],
    ],
    [
      "record.photo-status.49 record.photo-status.50: photos picked on a card of words stand on it at once, the three picked first and how many more",
      [
        { months: [served([])], device: [], card: [[], 0] },
        {
          asked: [1, 2, 3, 4, 5],
          device: [1, 2, 3, 4, 5].map((n) => device(n, "reducing")),
          card: [[1, 2, 3], 2],
        },
        { device: [device(4, "sending"), device(5, "failed")], card: [[1, 2, 3], 2] },
        { device: [], card: [[1, 2, 3], 2] },
      ],
    ],
    [
      "record.photo-status.46: one added to a card of words that got its pile by a pick waits for the day's photos, as on any pile",
      [
        { months: [served([])], device: [], card: [[], 0] },
        { asked: [1], device: [device(1, "sending")], card: [[1], 0] },
        { device: [device(1, "sending"), device(2, "reducing")], card: [[1], 0] },
        { device: [], card: [[1, 2], 0] },
      ],
    ],
    [
      "record.photo-status.52: a refused one of them is drawn and not counted",
      [
        { months: [served([])], device: [], card: [[], 0] },
        {
          asked: [1, 2, 3, 4],
          device: [1, 2, 3, 4].map((n) => device(n, "sending")),
          card: [[1, 2, 3], 1],
        },
        { device: [1, 2, 3, 4].map((n) => device(n, "refused")), card: [[1, 2, 3], 0] },
      ],
    ],
    [
      "record.photo-status.55: a pile with every photo erased keeps its room, and one picked on it then stands there at once",
      [
        { months: [served([])], device: [], card: [[], 0] },
        { asked: [1], device: [device(1, "failed")], card: [[1], 0] },
        { device: [], takenOff: [1], card: "empty" },
        { asked: [2], device: [device(2, "reducing")], takenOff: [1], card: [[2], 0] },
        { device: [], takenOff: [1], card: [[2], 0] },
      ],
    ],
    [
      "record.photo-status.47: another chosen for a failed one stands where it stood, and erasing all keeps the pile's room",
      [
        { months: [], device: [device(1, "failed")], card: [[1], 0] },
        { device: [device(2, "reducing", { order: at(1) })], takenOff: [1], card: [[2], 0] },
        { device: [], takenOff: [1, 2], card: "empty" },
      ],
    ],
    [
      "record.photo-status.47: a photo that went up before an earlier month is read is not counted on it again",
      [
        {
          upTo: "2027-01",
          months: [{ month: "2027-01", cards: [] }],
          hasMore: true,
          device: [device(9, "sending")],
          card: null,
        },
        { upTo: "2027-01", device: [], card: null },
        {
          upTo: "2027-01",
          months: [{ month: "2027-01", cards: [] }, served([1, 2, 3], 1)],
          hasMore: false,
          device: [],
          card: [[1, 2, 3], 1],
        },
      ],
    ],
    [
      "record.photo-status.47: one sent and not answered is not counted again beside three",
      [
        {
          months: [served([1, 2, 3], 1)],
          device: [device(9, "failed", { reached: true })],
          card: [[1, 2, 3], 1],
        },
        { device: [], card: [[1, 2, 3], 1] },
      ],
    ],
    [
      "record.photo-status.47: one sent and not answered that a card of two names is there once",
      [
        {
          months: [served([1, 2])],
          device: [device(2, "failed", { reached: true })],
          card: [[1, 2], 0],
        },
      ],
    ],
    [
      "record.photo-status.46: one added that fails is in the pile once nothing is on the way, a refused one drawn and not counted",
      [
        { months: [served([1])], device: [], card: [[1], 0] },
        { device: [device(2, "sending"), device(3, "sending")], card: [[1], 0] },
        { device: [device(2, "failed"), device(3, "refused")], card: [[1, 2, 3], 0] },
        {
          device: [device(2, "failed"), device(3, "refused"), device(4, "failed")],
          card: [[1, 2, 3], 1],
        },
      ],
    ],
    [
      "record.photo-status.46: one that failed, tried again after the others went up, does not leave the pile",
      [
        { months: [served([1])], device: [device(2, "failed")], card: [[1, 2], 0] },
        { device: [device(2, "failed"), device(3, "sending")], card: [[1, 2], 0] },
        { device: [device(2, "failed")], card: [[1, 2, 3], 0] },
        { device: [device(2, "sending")], card: [[1, 2, 3], 0] },
        { device: [], card: [[1, 2, 3], 0] },
      ],
    ],
    [
      "record.photo-status.47: a failed one picked before the server's three stands before them",
      [{ months: [served([2, 3, 4])], device: [device(1, "failed")], card: [[1, 2, 3], 1] }],
    ],
    [
      "record.photo-status.46: a day with no card when its month was read gets none",
      [
        { months: [served([1], 0, "2026-12-09")], device: [], card: null },
        { device: [device(2, "sending")], card: null },
        { device: [], card: null },
      ],
    ],
  ])("%s", (_, steps) => walk(steps));
});

test("record.photo-status.47: a photo that went up after the others stands where it was picked, on the cards laid over an older read", () => {
  const attached = {
    operation: "photos.attach",
    input: { id: pho(1), day: DAY, order: at(1) },
  } as unknown as AppliedRow;
  const [month] = cardsWith([served([2, 3])], [attached], "2026-12", false) ?? [];
  expect(month?.cards[0]?.photos).toEqual([1, 2, 3].map(pho));
});
