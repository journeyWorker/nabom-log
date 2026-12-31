import { Import } from "@nabom/contract";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Duration, Effect, Schema } from "effect";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ApiError,
  call,
  DATA_WRITES,
  importsGet,
  importUploadPath,
  send,
  uploadJson,
} from "~/shared/api/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";
import { useSingleFlight } from "~/shared/lib/use-single-flight.ts";
import { openPack } from "~/shared/lib/zip.ts";
import { holdWhile } from "~/shared/pwa/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { checkBundleFile, type Refusal } from "./check-file.ts";
import { isBadPack, reportRequestFailure } from "./failures.ts";
import { putAnswer } from "./put-answer.ts";
import { EMPTY_TALLY, uploadPack, type PhotoTally } from "./restore-photos.ts";
import { useStoredId } from "./stored-id.ts";
import { Event, telemetry } from "~/shared/telemetry/index.ts";

/** How often a restore under way is asked about again. */
const POLL = Duration.seconds(1);

const decodeImport = Schema.decodeUnknownOption(Import);

/** Why the screen is at the choice of a file when a file was chosen or one was open: what the person is told above the button. */
export type Notice = Refusal | "uploadError" | "gone";

/** What the screen shows of a file: the choice, its preview, its restore under way, stopped or done. */
export type ImportView =
  | { readonly kind: "pick" }
  | { readonly kind: "loading" }
  | { readonly kind: "unreadable" }
  | { readonly kind: "previewed" | "applying" | "failed" | "done"; readonly import: Import };

/** What went wrong with a press of `가져오기` or `닫기`, said under the buttons. */
export type Problem = "busy" | "digest" | "applyError" | "closeError";

interface Pack {
  readonly name: string;
  readonly ids: ReadonlyArray<string>;
  readonly read: (id: string) => Blob;
}

/**
 * A file's way from the choice to the restored records. The file is checked on the device and sent only when it can be
 * a bundle; its preview is the server's (`imports.get` for the id kept on the device, so the screen is what it was
 * when it is opened again); `가져오기` asks for the restore with the preview's confirmation number and the screen reads
 * its progress until it ends, which is the server's work and goes on with the app closed. When it ends every read is
 * read again. The photos of a pack the person chose go up one at a time after it.
 */
export const useImport = () => {
  const client = useQueryClient();
  const [id, keep] = useStoredId("import");
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<Notice | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<Problem | undefined>(undefined);
  const [pack, setPack] = useState<Pack | undefined>(undefined);
  const [packError, setPackError] = useState(false);
  const [tally, setTally] = useState<PhotoTally | undefined>(undefined);
  const [sending, setSending] = useState(false);
  const stop = useRef(new AbortController());
  /* every press that is waited for is held here too: a second one can come before the first is drawn as waiting */
  const flight = useSingleFlight();
  /* the work of a press is not cut by the app being drawn again for an update (`holdWhile`): half of a restore, an export or a zip is worse than none */
  const once: typeof flight = (name, work) => flight(name, () => holdWhile(work()));
  useEffect(() => {
    const controller = new AbortController();
    stop.current = controller;
    return () => controller.abort();
  }, []);

  const query = useQuery({
    queryKey: ["imports.get", id],
    enabled: id !== undefined,
    // the server's answer is what is shown: a copy read a moment ago may be of an export or a preview that is gone now
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: ({ signal }) => call(importsGet, { id: id ?? "" }, signal),
    refetchInterval: (each) =>
      each.state.data?.state === "applying" ? Duration.toMillis(POLL) : false,
    retry: false,
  });
  const gone = query.error instanceof ApiError && query.error.code === "IMPORT_NOT_FOUND";
  const held = id === undefined || gone ? undefined : query.data;

  const view: ImportView = (() => {
    if (id === undefined || gone) return { kind: "pick" };
    if (held === undefined) return query.isError ? { kind: "unreadable" } : { kind: "loading" };
    if (held.state === "closed") return { kind: "pick" };
    return { kind: held.state, import: held };
  })();
  const shownNotice: Notice | undefined = notice ?? (gone ? "gone" : undefined);

  const pick = (file: File): Promise<unknown> =>
    once("pick", () =>
      runBrowser(
        Effect.gen(function* () {
          setNotice(undefined);
          setProblem(undefined);
          setChecking(true);
          yield* Effect.ensuring(
            Effect.gen(function* () {
              const checked = yield* tryPromise(() => checkBundleFile(file));
              if (checked.kind === "refused") {
                setNotice(checked.reason);
                return;
              }
              const next = newId("imp");
              const preview = yield* tryPromise(() =>
                uploadJson(importUploadPath(next), checked.text),
              );
              putAnswer(client, ["imports.get", next], decodeImport(preview));
              setPack(undefined);
              setTally(undefined);
              keep(next);
            }).pipe(
              Effect.catchTag("BrowserOperationError", ({ cause }) =>
                Effect.sync(() => {
                  if (cause instanceof ApiError && cause.code === "IMPORT_INVALID")
                    setNotice(cause.reason === "format" ? "format" : "unreadable");
                  else if (cause instanceof ApiError && cause.code === "IMPORT_TOO_LARGE")
                    setNotice("tooLarge");
                  else setNotice("uploadError");
                }),
              ),
            ),
            Effect.sync(() => {
              setChecking(false);
            }),
          );
        }),
      ),
    );

  /** Sends the photos of `chosen` that the restored records point at, one at a time. */
  const sendPhotos = (chosen: Pack): Promise<unknown> =>
    once("photos", () =>
      runBrowser(
        Effect.gen(function* () {
          const signal = stop.current.signal;
          setSending(true);
          setTally(EMPTY_TALLY);
          yield* Effect.ensuring(
            Effect.gen(function* () {
              const uploaded = yield* tryPromise(() =>
                uploadPack({ ids: chosen.ids, read: chosen.read, onPhoto: setTally, signal }),
              );
              setTally(uploaded);
            }).pipe(
              Effect.catchTag("BrowserOperationError", ({ cause }) =>
                Effect.sync(() => {
                  // stopped with the screen: nothing failed
                  if (!signal.aborted) {
                    reportRequestFailure("restore-photos", cause);
                    setTally({ ...EMPTY_TALLY, network: chosen.ids.length });
                  }
                }),
              ),
            ),
            Effect.sync(() => {
              setSending(false);
              // the pictures are on the days now: the reads that drew them as missing are read again
              if (!signal.aborted) void client.invalidateQueries();
            }),
          );
        }),
      ),
    );

  /** The pack is kept for after the restore; chosen once the restore is done it goes up at once. */
  const pickPack = (file: File): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        setPackError(false);
        const opened = yield* tryPromise(() => openPack(file));
        const chosen = { name: file.name, ids: opened.ids, read: opened.read };
        setPack(chosen);
        if (view.kind === "done") void sendPhotos(chosen);
      }).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) =>
          Effect.sync(() => {
            if (!isBadPack(cause)) telemetry.exception(cause, { failure: "restore-pack" });
            setPackError(true);
          }),
        ),
      ),
    );

  const apply = (confirmOtherAccount: boolean): Promise<unknown> =>
    once("apply", () =>
      runBrowser(
        Effect.gen(function* () {
          if (held === undefined) return;
          const current = held;
          setProblem(undefined);
          setAsking(true);
          yield* Effect.ensuring(
            Effect.gen(function* () {
              const applying = yield* tryPromise(() =>
                send(
                  DATA_WRITES["imports.apply"],
                  {
                    id: current.id,
                    planDigest: current.planDigest,
                    ...(confirmOtherAccount ? { confirmOtherAccount: true } : {}),
                    today: todayOf(),
                  },
                  uuidv7(),
                ),
              );
              telemetry.track(Event.ImportApplied, {});
              putAnswer(client, ["imports.get", current.id], decodeImport(applying));
            }).pipe(
              Effect.catchTag("BrowserOperationError", ({ cause }) =>
                Effect.sync(() => {
                  if (cause instanceof ApiError && cause.code === "IMPORT_NOT_FOUND")
                    void query.refetch();
                  else if (cause instanceof ApiError && cause.code === "IMPORT_CONFLICT")
                    setProblem(cause.reason === "busy" ? "busy" : "digest");
                  else setProblem("applyError");
                }),
              ),
            ),
            Effect.sync(() => {
              setAsking(false);
            }),
          );
        }),
      ),
    );

  /** Closes a preview that was not applied (or one that stopped): nothing of the records changes. A restore that is done is only put away. */
  const close = (): Promise<unknown> =>
    once("close", () =>
      runBrowser(
        Effect.gen(function* () {
          setProblem(undefined);
          if (held !== undefined && (held.state === "previewed" || held.state === "failed")) {
            const currentId = held.id;
            setAsking(true);
            const deleted = yield* Effect.ensuring(
              tryPromise(() =>
                send(DATA_WRITES["imports.delete"], { id: currentId }, uuidv7()),
              ).pipe(
                Effect.as(true),
                Effect.catchTag("BrowserOperationError", ({ cause }) =>
                  Effect.sync(() => {
                    if (cause instanceof ApiError && cause.code === "IMPORT_NOT_FOUND") return true;
                    setProblem("closeError");
                    return false;
                  }),
                ),
              ),
              Effect.sync(() => {
                setAsking(false);
              }),
            );
            if (!deleted) return;
          }
          keep(undefined);
          setPack(undefined);
          setTally(undefined);
        }),
      ),
    );

  /* a restore that ends brings the records the screens read; the photos of a chosen pack follow it */
  const doneId = view.kind === "done" ? view.import.id : undefined;
  const readAgain = useRef<string | undefined>(undefined);
  const ended = useEffectEvent(() => {
    void client.invalidateQueries();
    if (pack !== undefined) void sendPhotos(pack);
  });
  useEffect(() => {
    if (doneId === undefined || readAgain.current === doneId) return;
    readAgain.current = doneId;
    ended();
  }, [doneId]);

  return {
    view,
    checking,
    notice: shownNotice,
    asking,
    problem,
    pack,
    packError,
    tally,
    sending,
    pick,
    pickPack,
    apply,
    close,
    retryPhotos: () => pack !== undefined && void sendPhotos(pack),
    retry: () => void query.refetch(),
  };
};
