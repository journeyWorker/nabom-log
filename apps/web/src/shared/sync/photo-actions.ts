/**
 * What a person does with a photo that is picked or on its day (`usePhotoActions`), written on the device and sent. Where
 * the photo is decides what there is to do, and that is judged as it is done (`shared/outbox/photo-erase.ts`): a photo
 * another window or a try on its own has dealt with meanwhile is left alone.
 */
import { Effect } from "effect";
import { useMemo } from "react";
import type { WriteName } from "~/shared/api/index.ts";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import {
  clearUploadFailed,
  detachPhoto,
  erasePhoto,
  goTogether,
  photoFactsOf,
  photoIdOf,
  placeOfAttach,
  placesOfDay,
  putBack,
  refusedRowsOf,
  resendRejected,
  type PhotoActions,
  type PhotoRetry,
} from "~/shared/outbox/index.ts";
import { trackWrite } from "~/shared/telemetry/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

export interface PhotoLine {
  readonly owner: string | undefined;
  /** Writes on the device; false, and the person told why, when it could not. */
  readonly keep: (operation: string, work: (owner: string) => Promise<void>) => Promise<boolean>;
  /** A write of `operation` is on the device: what is being read of what it touches is dropped, and it is sent. */
  readonly send: (operation: WriteName) => void;
  readonly write: (
    operation: "photos.attach",
    input: {
      readonly id: string;
      readonly day: LocalDate;
      readonly today: LocalDate;
      readonly order?: number;
    },
  ) => Promise<boolean>;
  /** Makes photos again from the originals that are kept; resolves once they are over. */
  readonly makeAgain: (day: LocalDate, photos: ReadonlyArray<PhotoRetry>) => Promise<void>;
  readonly within: number;
}

export const usePhotoActionsOf = ({
  owner,
  keep,
  send,
  write,
  makeAgain,
  within,
}: PhotoLine): PhotoActions =>
  useMemo(() => {
    /** The photos of `day`, or `only` one of them, that another try may help are tried again. */
    const again = (day: LocalDate, only?: string): Promise<void> => {
      if (owner === undefined) return Promise.resolve();
      const toSend: string[] = [];
      const toMake: PhotoRetry[] = [];
      for (const { id, status } of placesOfDay(photoFactsOf(owner), day)) {
        if (status.kind !== "failed" || !status.retryable) continue;
        if (only !== undefined && only !== id) continue;
        if (status.why === "send") toSend.push(id);
        else toMake.push({ id });
      }
      if (toSend.length > 0) {
        for (const id of toSend) clearUploadFailed(id);
        goTogether(day, toSend);
        send("photos.attach");
      }
      return toMake.length > 0 ? makeAgain(day, toMake) : Promise.resolve();
    };
    return {
      retryDay: (date) => again(date),
      retry: (id) => {
        if (owner === undefined) return;
        const { rows, slots } = photoFactsOf(owner);
        const attach = rows.find((row) => photoIdOf(row) === id);
        const day =
          slots.find((slot) => slot.id === id)?.day ??
          (attach === undefined ? undefined : placeOfAttach(attach)?.day);
        if (day !== undefined) void again(day, id);
      },
      resend: (id) => {
        const row =
          owner === undefined
            ? undefined
            : refusedRowsOf(owner).find((each) => photoIdOf(each) === id);
        const day = row === undefined ? undefined : placeOfAttach(row)?.day;
        if (row?.id === undefined || day === undefined) return;
        const refused = row.id;
        void keep("photos.attach", (mine) =>
          runBrowser(
            Effect.gen(function* () {
              if (!(yield* tryPromise(() => resendRejected(mine, refused)))) return;
              goTogether(day, [id]);
              send("photos.attach");
            }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
          ),
        );
      },
      erase: (id) =>
        keep("photos.slot", (mine) =>
          runBrowser(
            Effect.gen(function* () {
              const taken = yield* tryPromise(() => erasePhoto(mine, id, within));
              if (taken?.detach !== undefined) send("photos.detach");
            }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
          ),
        ),
      detach: ({ id, day, order }) =>
        runBrowser(
          Effect.gen(function* () {
            let undo: (() => void) | undefined;
            yield* tryPromise(() =>
              keep("photos.detach", (mine) =>
                runBrowser(
                  Effect.gen(function* () {
                    const { taken, detach } = yield* tryPromise(() =>
                      detachPhoto(mine, { id, day }, within),
                    );
                    if (detach !== undefined) send("photos.detach");
                    if (taken === undefined) {
                      trackWrite("photos.detach", { id, today: todayOf() });
                      undo = () =>
                        void write("photos.attach", {
                          id,
                          day,
                          today: todayOf(),
                          ...(order === undefined ? {} : { order }),
                        });
                      return;
                    }
                    undo = () =>
                      void keep("photos.attach", (still) =>
                        runBrowser(
                          Effect.gen(function* () {
                            yield* tryPromise(() => putBack(still, taken, within));
                            if (taken.attaches.length === 0) return;
                            goTogether(day, [id]);
                            send("photos.attach");
                          }).pipe(
                            Effect.catchTag("BrowserOperationError", (err) =>
                              Effect.die(err.cause),
                            ),
                          ),
                        ),
                      );
                  }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
                ),
              ),
            );
            return undo;
          }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
        ),
    };
  }, [owner, keep, send, write, makeAgain, within]);
