import { Export } from "@nabom/contract";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DateTime, Duration, Effect, Schema } from "effect";
import { useState } from "react";
import {
  ApiError,
  call,
  DATA_WRITES,
  download,
  exportFilePath,
  exportsGet,
  send,
  type ExportFile,
} from "~/shared/api/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { dateOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";
import { saveFile } from "~/shared/lib/save-file.ts";
import { useSingleFlight } from "~/shared/lib/use-single-flight.ts";
import { holdWhile } from "~/shared/pwa/index.ts";
import { usePendingPhotos } from "~/shared/outbox/index.ts";
import {
  BrowserOperationError,
  nowMillis,
  runBrowser,
  tryPromise,
} from "~/shared/runtime/index.ts";
import { reportRequestFailure } from "./failures.ts";
import { putAnswer } from "./put-answer.ts";
import { useStoredId } from "./stored-id.ts";
import { usePhotoPack } from "./use-photo-pack.ts";
import { Event, telemetry } from "~/shared/telemetry/index.ts";

/** How often a pending export is asked about again. */
const POLL = Duration.seconds(2);

/** What the export screen shows: nothing asked for yet, one being made, one that can be received, or why there is none. */
export type ExportView =
  | { readonly kind: "none" }
  | { readonly kind: "loading" }
  | { readonly kind: "unreadable" }
  | { readonly kind: "expired" }
  | { readonly kind: "pending" }
  | { readonly kind: "failed" }
  | { readonly kind: "ready"; readonly export: Export };

const EXTENSIONS = { bundle: "json", calendar: "ics", someday: "ics" } as const;

const decodeExport = Schema.decodeUnknownOption(Export);

/**
 * The export of the person: asked for with a new id (the same id is the same export), read until it is ready, and
 * received as its three files. The id is kept on the device, so the screen is what it was when it is opened again.
 * Nothing here is a write of the outbox: with no connection none of it can begin, and the screen says so.
 */
export const useExport = () => {
  const owner = useViewer().data?.id;
  const client = useQueryClient();
  const [id, keep] = useStoredId("export");
  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState(false);
  const [receiving, setReceiving] = useState<ExportFile | undefined>(undefined);
  const [receiveError, setReceiveError] = useState(false);
  /** The files that were saved from this export, for the line under their button. */
  const [received, setReceived] = useState<ReadonlySet<ExportFile>>(new Set());
  const pendingPhotos = usePendingPhotos(owner).length;
  /* every press that is waited for is held here too: a second one can come before the first is drawn as waiting */
  const flight = useSingleFlight();
  /* the work of a press is not cut by the app being drawn again for an update (`holdWhile`): half of a restore, an export or a zip is worse than none */
  const once: typeof flight = (name, work) => flight(name, () => holdWhile(work()));

  const query = useQuery({
    queryKey: ["exports.get", id],
    enabled: id !== undefined,
    // the server's answer is what is shown: a copy read a moment ago may be of an export or a preview that is gone now
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: ({ signal }) => call(exportsGet, { id: id ?? "" }, signal),
    refetchInterval: (each) =>
      each.state.data?.state === "pending" ? Duration.toMillis(POLL) : false,
    retry: false,
  });
  const gone = query.error instanceof ApiError && query.error.code === "EXPORT_NOT_FOUND";
  const made = id === undefined || gone ? undefined : query.data;

  const view: ExportView = (() => {
    if (id === undefined) return { kind: "none" };
    if (gone) return { kind: "expired" };
    if (made === undefined) return query.isError ? { kind: "unreadable" } : { kind: "loading" };
    if (made.state === "ready") return { kind: "ready", export: made };
    return { kind: made.state };
  })();

  const request = (): Promise<unknown> =>
    once("request", () =>
      runBrowser(
        Effect.gen(function* () {
          const next = newId("exp");
          setRequesting(true);
          setRequestError(false);
          yield* Effect.ensuring(
            Effect.gen(function* () {
              const created = yield* tryPromise(() =>
                send(DATA_WRITES["exports.create"], { id: next }, uuidv7()),
              );
              telemetry.track(Event.ExportRequested, {});
              putAnswer(client, ["exports.get", next], decodeExport(created));
              keep(next);
              setReceiveError(false);
              setReceived(new Set());
            }).pipe(
              Effect.catchTag("BrowserOperationError", ({ cause }) =>
                Effect.sync(() => {
                  reportRequestFailure("export-request", cause);
                  setRequestError(true);
                }),
              ),
            ),
            Effect.sync(() => {
              setRequesting(false);
            }),
          );
        }),
      ),
    );

  /* nothing is received before the export is read, so what stands in for its time until then is never seen */
  const [openedAt] = useState(() => nowMillis());
  const createdAt = made?.createdAt ?? openedAt;
  const day = dateOf(DateTime.toDateUtc(DateTime.makeUnsafe(createdAt)));
  const expired = () => void query.refetch();
  const photos = usePhotoPack({
    exportId: id ?? "",
    createdAt,
    nameOf: (part) => `nabom-log-photos-${day}-${part}.zip`,
    onExpired: expired,
  });

  const receive = (file: ExportFile): Promise<unknown> =>
    once(`receive:${file}`, () =>
      runBrowser(
        Effect.gen(function* () {
          if (id === undefined) return;
          const exportId = id;
          setReceiving(file);
          setReceiveError(false);
          setReceived((was) => new Set([...was].filter((each) => each !== file)));
          yield* Effect.ensuring(
            Effect.gen(function* () {
              const name = file === "someday" ? `nabom-log-someday-${day}` : `nabom-log-${day}`;
              const blob = yield* tryPromise(() => download(exportFilePath(exportId, file)));
              yield* Effect.try({
                try: () => saveFile(blob, `${name}.${EXTENSIONS[file]}`),
                catch: (cause) => new BrowserOperationError({ cause }),
              });
              setReceived((was) => new Set([...was, file]));
            }).pipe(
              Effect.catchTag("BrowserOperationError", ({ cause }) =>
                Effect.sync(() => {
                  if (cause instanceof ApiError && cause.code === "EXPORT_NOT_FOUND") expired();
                  else setReceiveError(true);
                }),
              ),
            ),
            Effect.sync(() => {
              setReceiving(undefined);
            }),
          );
        }),
      ),
    );

  return {
    view,
    requesting,
    requestError,
    receiving,
    receiveError,
    received,
    pendingPhotos,
    photos,
    request,
    receive,
    retry: () => void query.refetch(),
  };
};
