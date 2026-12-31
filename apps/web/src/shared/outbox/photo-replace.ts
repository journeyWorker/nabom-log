/**
 * `다른 사진 고르기`: picked files that take the places of photos that did not get on. Each file and the photo it stands in
 * for are one transaction (`replacePhoto`), made once the file has been read: until then, and whenever it fails, the old
 * photo stands as it did.
 */
import { Effect } from "effect";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { reportDeviceWriteFailure } from "../telemetry/index.ts";
import { endMaking } from "./photo-batches.ts";
import { replacePhoto } from "./photo-erase.ts";
import {
  current,
  reportUnread,
  type DateFields,
  type PickedFile,
  type Stage,
} from "./photo-reads.ts";
import { placesOf } from "./photo-slots.ts";
import type { PhotoReplaced } from "./photo-status.ts";

/**
 * The photos the files of a pick take the places of, in turn: the one that was pressed, and when that one could not be
 * read, the others of its pick that could not, in their order. Any other cause is of that photo alone.
 */
export const placesToFill = (owner: string, pressed: string): ReadonlyArray<string> => {
  const places = placesOf(owner);
  const first = places.find((place) => place.id === pressed);
  if (first?.failed !== "read" || first.batch === undefined) return [pressed];
  const others = places
    .filter(
      ({ id, day, batch, failed }) =>
        id !== pressed && day === first.day && batch === first.batch && failed === "read",
    )
    .toSorted((a, b) => a.order - b.order);
  return [pressed, ...others.map((place) => place.id)];
};

export interface Swap {
  readonly picked: PickedFile;
  /** The photo it takes the place of. */
  readonly old: string;
}

export interface SwapHooks {
  /** How it went with the pressed one. */
  readonly say: (how: PhotoReplaced) => void;
  /** A new photo could not be read (`PhotoUnreadable`) or kept. */
  readonly unkept: (error: unknown) => void;
  /** The server may have an old photo: its detach is on the line. */
  readonly detached: () => void;
}

/**
 * Puts each file in the place of its old photo and gives the photos that got one, to be made small. When the pressed one
 * (the first) is no longer there to be taken off, nothing is: every file goes to the end of the day (`atEnd`), as one
 * whose own old photo is gone does.
 */
export const replaceInTurn = (
  stage: Stage,
  date: DateFields,
  batch: string,
  swaps: ReadonlyArray<Swap>,
  atEnd: (picked: PickedFile, index: number) => Promise<string | undefined>,
  { say, unkept, detached }: SwapHooks,
): Promise<ReadonlyArray<string>> =>
  runBrowser(
    Effect.gen(function* () {
      const { store, owner, within } = stage;
      const kept: string[] = [];
      let gone = false;
      for (const [index, { picked, old }] of swaps.entries()) {
        const { id, source } = picked;
        const pressed = index === 0;
        const read = yield* tryPromise(() => picked.reading);
        yield* tryPromise(() => picked.owned);
        if (!current(stage)) return kept;
        if (!gone && "error" in read) {
          unkept(reportUnread(read.error, source));
          endMaking(date.day, id, "gone");
          if (pressed) say("unchanged");
          continue;
        }
        const next = "file" in read ? { id, input: { ...date, id }, file: read.file } : undefined;
        if (!gone && next !== undefined) {
          const replaced = yield* tryPromise(() =>
            replacePhoto(store, owner, old, next, batch, within),
          ).pipe(
            Effect.match({
              onSuccess: (taken) => ({ ok: true as const, taken }),
              onFailure: ({ cause }) => ({ ok: false as const, error: cause }),
            }),
          );
          if (!replaced.ok) {
            if (!current(stage)) return kept;
            reportDeviceWriteFailure("photos.attach", replaced.error);
            unkept(replaced.error);
            endMaking(date.day, id, "gone");
            if (pressed) say("unchanged");
            continue;
          }
          if (replaced.taken !== undefined) {
            if (replaced.taken.detach !== undefined) detached();
            kept.push(id);
            if (pressed) say({ by: id });
            continue;
          }
          if (pressed) {
            gone = true;
            say("gone");
          }
        }
        const added = yield* tryPromise(() => atEnd(picked, index));
        if (added !== undefined) kept.push(added);
      }
      return kept;
    }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );
