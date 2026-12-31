import { DateTime, Effect } from "effect";
import { useEffect, useRef, useState } from "react";
import { ApiError, download, exportFilePath, photoFileUrl } from "~/shared/api/index.ts";
import { saveFile } from "~/shared/lib/save-file.ts";
import { useSingleFlight } from "~/shared/lib/use-single-flight.ts";
import { holdWhile } from "~/shared/pwa/index.ts";
import { BrowserOperationError, runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { zipOf, type PackEntry } from "~/shared/lib/zip.ts";
import { makePack, photosOfBundle, type BundlePhoto, type Carried } from "./photo-pack.ts";

export type PackStatus =
  | { readonly kind: "idle" }
  | { readonly kind: "making"; readonly done: number; readonly total: number }
  /** A zip was saved and photos remain: the next press makes the next zip. */
  | {
      readonly kind: "partial";
      readonly done: number;
      readonly total: number;
      readonly missing: number;
    }
  | { readonly kind: "done"; readonly count: number; readonly missing: number }
  | { readonly kind: "none" }
  | { readonly kind: "error" };

interface Where {
  readonly photos: ReadonlyArray<BundlePhoto>;
  readonly next: number;
  readonly carried: Carried | undefined;
  readonly missing: number;
  /** The zip the press makes is the `part`th. */
  readonly part: number;
  /** What the zip being made holds already: a press that failed leaves it, and the next goes on from the photo that failed. */
  readonly entries: ReadonlyArray<PackEntry>;
  readonly used: number;
}

/** A photo's file; the server not having it any more is `undefined`, any other refusal or no connection stops the zip. */
const fetchImage =
  (signal: AbortSignal) =>
  (photo: BundlePhoto): Promise<Blob | undefined> =>
    runBrowser(
      tryPromise(() => download(photoFileUrl(photo.id, "image"), signal)).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) =>
          cause instanceof ApiError && cause.code === "PHOTO_NOT_FOUND"
            ? Effect.succeed(undefined)
            : Effect.die(cause),
        ),
      ),
    );

/**
 * `사진 받기`: the list of photos is the export's bundle, the files are fetched one at a time and zipped on the device, and
 * a zip that reaches the limit is saved and the next press begins where it stopped. A press that fails (no connection)
 * leaves the place and the photos already fetched as they were, so the same press goes on from the photo that failed; `cancel`
 * stops the press that is being made and leaves them the same way.
 */
export const usePhotoPack = (input: {
  readonly exportId: string;
  /** A name for a zip: `part` is the number of the file when there are several. */
  readonly nameOf: (part: number) => string;
  readonly createdAt: number;
  /** The server says the export is gone (it was kept seven days). */
  readonly onExpired: () => void;
}) => {
  const [status, setStatus] = useState<PackStatus>({ kind: "idle" });
  const where = useRef<Where | undefined>(undefined);
  const flight = useSingleFlight();
  /* the work of a press is not cut by the app being drawn again for an update (`holdWhile`): half of a restore, an export or a zip is worse than none */
  const once: typeof flight = (name, work) => flight(name, () => holdWhile(work()));
  const stop = useRef(new AbortController());
  /** The person stopped the press: its abort is theirs, and says so on the screen (nothing is left running). */
  const cancelled = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    stop.current = controller;
    return () => controller.abort();
  }, []);

  const makeZip = (): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        const signal = stop.current.signal;
        const total = where.current?.photos.length ?? 0;
        setStatus({ kind: "making", done: where.current?.next ?? 0, total });
        yield* Effect.gen(function* () {
          if (where.current === undefined) {
            const bundle = yield* tryPromise(() =>
              download(exportFilePath(input.exportId, "bundle"), signal),
            );
            const text = yield* tryPromise(() => bundle.text());
            const photos = yield* Effect.try({
              try: () => photosOfBundle(text),
              catch: (cause) => new BrowserOperationError({ cause }),
            });
            where.current = {
              photos,
              next: 0,
              carried: undefined,
              missing: 0,
              part: 1,
              entries: [],
              used: 0,
            };
          }
          const here = where.current;
          const made = yield* tryPromise(() =>
            makePack({
              photos: here.photos,
              from: here.next,
              carried: here.carried,
              entries: here.entries,
              used: here.used,
              fetchPhoto: fetchImage(signal),
              onPhoto: (done) => setStatus({ kind: "making", done, total: here.photos.length }),
            }),
          );
          const missing = here.missing + made.missing;
          if (made.failure !== undefined) {
            // the photos fetched so far are kept: the next press goes on from the one that failed
            where.current = {
              ...here,
              next: made.next,
              carried: made.carried,
              missing,
              entries: made.entries,
              used: made.used,
            };
            return yield* Effect.fail(new BrowserOperationError({ cause: made.failure }));
          }
          if (made.entries.length > 0) {
            const zip = yield* tryPromise(() =>
              zipOf(made.entries, DateTime.toDateUtc(DateTime.makeUnsafe(input.createdAt))),
            );
            yield* Effect.try({
              try: () => saveFile(zip, input.nameOf(here.part)),
              catch: (cause) => new BrowserOperationError({ cause }),
            });
          }
          const left = here.photos.length - missing;
          if (made.next < here.photos.length) {
            where.current = {
              ...here,
              next: made.next,
              carried: made.carried,
              missing,
              part: made.entries.length > 0 ? here.part + 1 : here.part,
              entries: [],
              used: 0,
            };
            setStatus({ kind: "partial", done: made.next, total: here.photos.length, missing });
          } else {
            // all of them are in zips: the next press makes them again from the start
            where.current = undefined;
            setStatus(left === 0 ? { kind: "none" } : { kind: "done", count: left, missing });
          }
        }).pipe(
          Effect.catchTag("BrowserOperationError", ({ cause }) =>
            Effect.sync(() => {
              if (signal.aborted) {
                // stopped by the person: the place is kept, the press is not being made, and the next press goes on
                if (cancelled.current) {
                  cancelled.current = false;
                  setStatus({ kind: "idle" });
                }
                return;
              }
              if (cause instanceof ApiError && cause.code === "EXPORT_NOT_FOUND") input.onExpired();
              else setStatus({ kind: "error" });
            }),
          ),
        );
      }),
    );

  /* a second press that comes before the first is drawn as waiting is let go */
  const press = (): Promise<unknown> => once("pack", makeZip);

  /* the press that is being made is stopped; a new signal is made for the next one */
  const cancel = (): void => {
    cancelled.current = true;
    stop.current.abort();
    stop.current = new AbortController();
  };

  return { status, press, cancel };
};
