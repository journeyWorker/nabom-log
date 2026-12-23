/**
 * Where the picked photos of the device stand, told in one place: the status cell, the marks on the pictures, the sheet
 * of a photo that did not get on and the app bar read this and nothing else. A photo is in one state, and a day has one
 * thing its cell says.
 */
import { byPlace } from "@nabom/domain";
import { EXPIRED_CODE } from "../api/errors.ts";
import { m } from "../i18n/index.ts";
import type { LocalDate } from "../lib/dates.ts";
import type { OutboxRow, PhotoSlotFailure, PhotoSlotRow, RejectedRow } from "./db.ts";
import type { DayWork } from "./photo-batches.ts";
import { photoIdOf, placeOfAttach } from "./photo-line.ts";
import type { UploadFailure } from "./photo-progress.ts";
import { fullReasonOf } from "./rejections.ts";

/**
 * Why a photo did not get on its day: one row of the sheet's table. `send`: a try to send it failed. `closed`: the app
 * closed before the device kept it. `expired`: the server refused it as too old. `refused`: any other refusal.
 */
export type PhotoCause = "send" | "closed" | "expired" | "refused" | PhotoSlotFailure;

/** What one photo is doing. `sending` with no `progress` waits its turn: it has not been tried, and is no failure. */
export type PhotoStatus =
  | { readonly kind: "reducing" }
  | { readonly kind: "sending"; readonly progress: number | undefined }
  /** There is no connection: it goes up when there is one. */
  | { readonly kind: "waiting" }
  /** The server has just taken it: kept for 3 seconds. */
  | { readonly kind: "sent" }
  | {
      readonly kind: "failed";
      readonly why: PhotoCause;
      /** `다시 해보기` may help: a failed send, or a failure whose original the device still has. */
      readonly retryable: boolean;
      /** The server's refusal in words, for `refused`. */
      readonly reason?: string | undefined;
    };

/** A photo of a day that has something to say. */
export interface PhotoPlace {
  readonly id: string;
  /** Where it stands among the photos of the day (`PhotoState.order`). */
  readonly order: number;
  readonly status: PhotoStatus;
}

/**
 * The one thing a day's status cell says, the first of these that holds: `retry`, `waiting`, `reducing`, `sending`,
 * `sent`, `failed`, `unsent` (only a `떼기` waits with no connection). The `count` of `retry` and `failed` is every
 * photo of the day that did not get on; `first` is the one of that rank the sheet opens on.
 */
export type PhotoSummary =
  | { readonly kind: "retry" | "failed"; readonly count: number; readonly first: string }
  | { readonly kind: "waiting" | "sending" | "sent"; readonly count: number }
  | {
      readonly kind: "reducing";
      /** How many are made: the one being made now is the next. */
      readonly done: number;
      readonly total: number;
      /** It has been more than 10 seconds since the pick. */
      readonly slow: boolean;
    }
  | { readonly kind: "unsent" };

export interface DayPhotoStatus {
  /** The device's places have been read: until then the photos are not drawn, so nothing moves as they are. */
  readonly ready: boolean;
  /**
   * The photos of the day that have something to say, by `order`: the others are on the day with nothing to tell
   * (`useDayPhotos`). A refused one is on no other list.
   */
  readonly places: ReadonlyArray<PhotoPlace>;
  /** `undefined`: the cell keeps its place and says nothing. */
  readonly summary: PhotoSummary | undefined;
}

/** A photo of any day that has something to say. */
export interface DevicePhoto extends PhotoPlace {
  readonly date: LocalDate;
  /** Its attach has been sent: the server may have it, answered or not. */
  readonly reached: boolean;
}

/** A photo that did not get on, of any day. */
export interface PhotoFailureAt {
  readonly date: LocalDate;
  readonly id: string;
  readonly order: number;
  readonly why: PhotoCause;
}

/**
 * What the person does with a photo. `다른 사진 고르기` is not here: the file is read in the picking event
 * (`useAddPhotos().pick` with a `PhotoReplace`).
 */
export interface PhotoActions {
  /**
   * The cell's `다시 해보기`: every photo of the day another try may help. Resolves once the ones made again from their
   * originals are over, on the line or not; at once when there are none to make.
   */
  readonly retryDay: (date: LocalDate) => Promise<void>;
  /** The sheet's `다시 해보기`: this photo alone. */
  readonly retry: (id: string) => void;
  /** `다시 보내기` of a photo refused as too old. */
  readonly resend: (id: string) => void;
  /**
   * `지우기`. False when the device could not save it (the person is told): the photo stays, and so does the sheet. A
   * photo that had gone up or is gone is left alone, and is true.
   */
  readonly erase: (id: string) => Promise<boolean>;
  /** `떼기`. Resolves with its `되돌리기`, or `undefined` when the device could not keep it (the person is told). */
  readonly detach: (photo: {
    readonly id: string;
    readonly day: LocalDate;
    readonly order?: number | undefined;
  }) => Promise<(() => void) | undefined>;
}

/**
 * How `다른 사진 고르기` went. `by`: that photo now stands where the old one stood. `gone`: the old one had gone up, or
 * was erased or replaced, so nothing was taken off and the files went after the day's photos. `unchanged`: the new one
 * could not be read or kept (the person is told) and the old one stands.
 */
export type PhotoReplaced = { readonly by: string } | "gone" | "unchanged";

/** The photo a pick's first file takes the place of, and who is told, once, how that went. */
export interface PhotoReplace {
  readonly id: string;
  readonly done: (how: PhotoReplaced) => void;
}

/** What the device and this window know of a person's photos. */
export interface PhotoFacts {
  /** The writes that wait to go, oldest first. */
  readonly rows: ReadonlyArray<OutboxRow>;
  /** The photos whose files are on the device: an attach with none is of a photo that had gone up before. */
  readonly files: ReadonlySet<string>;
  readonly refused: ReadonlyArray<RejectedRow>;
  readonly slots: ReadonlyArray<PhotoSlotRow>;
  readonly online: boolean;
  readonly failureOf: (id: string) => UploadFailure | undefined;
  readonly progressOf: (id: string) => number | undefined;
  /** This page holds the original of a photo the device would not take. */
  readonly holdsOriginal: (id: string) => boolean;
  readonly workOf: (day: LocalDate) => DayWork | undefined;
}

const refusal = (code: string, reason: string): PhotoStatus =>
  code === EXPIRED_CODE
    ? { kind: "failed", why: "expired", retryable: false }
    : { kind: "failed", why: "refused", retryable: false, reason };

const statusOfSlot = (slot: PhotoSlotRow, facts: PhotoFacts): PhotoStatus => {
  const { failed } = slot;
  if (failed === undefined) return { kind: "reducing" };
  if (failed === "read" && slot.closed === true)
    return { kind: "failed", why: "closed", retryable: false };
  const again =
    (failed === "storage" || failed === "other") && (slot.original || facts.holdsOriginal(slot.id));
  return { kind: "failed", why: failed, retryable: again };
};

const statusOfAttach = (row: OutboxRow, id: string, facts: PhotoFacts): PhotoStatus => {
  const failure = facts.failureOf(id);
  // refused, and about to be set apart: what the server said is said already
  if (failure?.kind === "refused")
    return failure.refusal === undefined
      ? refusal("", m.rejected_unreadable())
      : refusal(
          failure.refusal.code,
          fullReasonOf({
            owner: row.owner,
            operation: row.operation,
            input: row.input,
            createdAt: row.createdAt,
            code: failure.refusal.code,
            message: failure.refusal.message,
            ...(failure.refusal.reason === undefined ? {} : { reason: failure.refusal.reason }),
            ...(failure.refusal.field === undefined ? {} : { field: failure.refusal.field }),
          }),
        );
  if (!facts.online) return { kind: "waiting" };
  // a photo that failed is tried again on its own, and stays failed until it goes up
  if (failure !== undefined) return { kind: "failed", why: "send", retryable: true };
  return { kind: "sending", progress: facts.progressOf(id) };
};

/** The photos of `day` that have something to say, by their order on it. */
export const placesOfDay = (facts: PhotoFacts, day: LocalDate): ReadonlyArray<PhotoPlace> => {
  const places = new Map<string, PhotoPlace>();
  for (const slot of facts.slots)
    if (slot.day === day)
      places.set(slot.id, { id: slot.id, order: slot.order, status: statusOfSlot(slot, facts) });
  for (const row of facts.refused) {
    const place = placeOfAttach(row);
    if (place?.day === day)
      places.set(place.id, {
        id: place.id,
        order: place.order,
        status: refusal(row.code, fullReasonOf(row)),
      });
  }
  // on the line is where a photo is, whatever was left of it elsewhere
  for (const row of facts.rows) {
    const place = placeOfAttach(row);
    if (place?.day === day && facts.files.has(place.id))
      places.set(place.id, {
        id: place.id,
        order: place.order,
        status: statusOfAttach(row, place.id, facts),
      });
  }
  for (const [id, order] of facts.workOf(day)?.taken ?? [])
    places.set(id, { id, order, status: { kind: "sent" } });
  return [...places.values()].toSorted(byPlace);
};

/**
 * What the one photo `id` of `day` is doing, also when it is no place of its day's: the attach of one that had gone up
 * before (`되돌리기`) has no files here, and goes as the others do. Nothing when no row of the device names it.
 */
export const statusOfPhoto = (
  facts: PhotoFacts,
  day: LocalDate,
  id: string,
): PhotoStatus | undefined => {
  const place = placesOfDay(facts, day).find((each) => each.id === id);
  if (place !== undefined) return place.status;
  const attach = facts.rows.find((row) => photoIdOf(row) === id);
  return attach === undefined ? undefined : statusOfAttach(attach, id, facts);
};

/** The one thing the day's cell says of `places` (`PhotoSummary`: the first of the ranks that holds). */
export const summaryOf = (
  facts: PhotoFacts,
  day: LocalDate,
  places: ReadonlyArray<PhotoPlace>,
): PhotoSummary | undefined => {
  const work = facts.workOf(day);
  const of = (kind: PhotoStatus["kind"]): number =>
    places.filter((place) => place.status.kind === kind).length;
  const failed = places.filter((place) => place.status.kind === "failed");
  const again = failed.find((place) => place.status.kind === "failed" && place.status.retryable);
  if (again !== undefined) return { kind: "retry", count: failed.length, first: again.id };
  const reducing = of("reducing");
  // the ones still being made small go up with the connection too: the count does not climb as each is made
  if (of("waiting") > 0) return { kind: "waiting", count: of("waiting") + reducing };
  if (reducing > 0)
    return work !== undefined && work.making.size > 0
      ? { kind: "reducing", done: work.done, total: work.total, slow: work.slow }
      : { kind: "reducing", done: 0, total: reducing, slow: false };
  const sending = of("sending");
  if (sending > 0)
    return {
      kind: "sending",
      count: Math.max(sending, work !== undefined && work.going.size > 0 ? work.line.size : 0),
    };
  if (work?.justOver === true) return { kind: "sent", count: work.sent.size };
  const [first] = failed;
  if (first !== undefined) return { kind: "failed", count: failed.length, first: first.id };
  const detached = facts.rows.some(
    (row) => row.operation === "photos.detach" && row.ignoreMissing !== true && row.day === day,
  );
  return !facts.online && detached ? { kind: "unsent" } : undefined;
};

/** Every day's photos that have something to say, by day and then by their order on it. */
export const devicePhotosOf = (facts: PhotoFacts): ReadonlyArray<DevicePhoto> => {
  const days = new Set<LocalDate>(facts.slots.map((slot) => slot.day));
  for (const row of [...facts.rows, ...facts.refused]) {
    const day = photoIdOf(row) === undefined ? undefined : placeOfAttach(row)?.day;
    if (day !== undefined) days.add(day);
  }
  const reached = new Set(
    facts.rows.flatMap((row) => (row.unsent === true ? [] : (photoIdOf(row) ?? []))),
  );
  return [...days]
    .toSorted()
    .flatMap((date) =>
      placesOfDay(facts, date).map((place) => ({ ...place, date, reached: reached.has(place.id) })),
    );
};

/** Every day's photos that did not get on. */
export const failuresOf = (facts: PhotoFacts): ReadonlyArray<PhotoFailureAt> =>
  devicePhotosOf(facts).flatMap(({ date, id, order, status }) =>
    status.kind === "failed" ? [{ date, id, order, why: status.why }] : [],
  );
