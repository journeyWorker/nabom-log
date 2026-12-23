/**
 * Where the picked photos of the device stand, told in one place: the status cell, the marks on the pictures, the sheet
 * of a photo that did not get on and the app bar read this and nothing else. A photo is in one state, and a day has one
 * thing its cell says.
 */
import type { LocalDate } from "../lib/dates.ts";
import type { PhotoSlotFailure } from "./db.ts";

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
  /** The cell's `다시 해보기`: every photo of the day another try may help. */
  readonly retryDay: (date: LocalDate) => void;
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

const NO_STATUS: DayPhotoStatus = { ready: true, places: [], summary: undefined };
const NO_FAILURES: ReadonlyArray<PhotoFailureAt> = [];
const NO_ACTIONS: PhotoActions = {
  retryDay: () => undefined,
  retry: () => undefined,
  resend: () => undefined,
  erase: () => Promise.resolve(true),
  detach: () => Promise.resolve(undefined),
};

export const useDayPhotoStatus: (date: LocalDate) => DayPhotoStatus = () => NO_STATUS;

/** Every day's photos that did not get on: what the app bar counts. */
export const usePhotoFailures: () => ReadonlyArray<PhotoFailureAt> = () => NO_FAILURES;

export const usePhotoActions: () => PhotoActions = () => NO_ACTIONS;

/**
 * The large view is open over the app bar: a photo that does not get on meanwhile is told by a toast. Returns the way
 * to say it has closed.
 */
export const photoViewerOpened: () => () => void = () => () => undefined;
