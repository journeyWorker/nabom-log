/**
 * What the device lets go of when the person who was reading it is no longer the one reading it. There are three ends,
 * and what stays differs only in what the person wrote and the server has not got (the outbox, the photos waiting to go,
 * the refused writes, the drafts), which are in the person's own store (`outbox/db.ts`):
 *
 * - the person signs out (after what could go has gone, and the question about what could not): `wipeDevice`, everything
 *   of theirs goes, their store with it;
 * - the server says the invite is withdrawn (403): `wipeDevice` too, with no question, for what they wrote can never go
 *   up;
 * - the server says the login is over (401, a session that ran out or was ended), or another account signed in:
 *   `lapseSession` / `noteViewer`, only what was read for them goes (the query cache, the copy of it on the device, the
 *   photo files the browser kept, what is drawn in memory); what they wrote stays in their store, which only their next
 *   sign-in opens, and goes up then.
 *
 * What was read goes first in every case, and the mark of who was signed in before anything else, so nothing is kept
 * for them from there on and a closed app opens the login screen, with no connection too.
 */
import type { Whoami } from "@nabom/contract";
import type { QueryClient } from "@tanstack/react-query";
import { Effect } from "effect";
import { eraseDeviceStore, openDeviceStore, openStore } from "../outbox/db.ts";
import { forgetSessionDrafts } from "../outbox/drafts.ts";
import { forgetWatchedRows } from "../outbox/hooks.ts";
import { forgetLineDraftsAhead } from "../outbox/line-drafts-ahead.ts";
import { releaseApplied } from "../outbox/settling.ts";
import { holdWhile } from "../pwa/index.ts";
import { type BrowserOperationError, runBrowser, tryPromise } from "../runtime/index.ts";
import { drawnViewer, forgetViewer, lastViewer, rememberViewer, viewerReplaced } from "./device.ts";
import { forgetPersonalKeys } from "./personal.ts";
import { forgetSavedReads } from "./persist.ts";

const PHOTO_FILES = "/v1/photos/";

/** The files of photos the browser's Cache Storage holds (a service worker may keep them). */
const forgetPhotoFilesEffect: Effect.Effect<void, BrowserOperationError> = Effect.gen(function* () {
  if (typeof caches === "undefined") return;
  const names = yield* tryPromise(() => caches.keys());
  for (const name of names) {
    const cache = yield* tryPromise(() => caches.open(name));
    const requests = yield* tryPromise(() => cache.keys());
    for (const request of requests) {
      if (new URL(request.url).pathname.startsWith(PHOTO_FILES))
        yield* tryPromise(() => cache.delete(request));
    }
  }
});

/** What is drawn in memory of the person's writes: the writes the server applied that the reads lack, the rows the screens keep of the store, and the words of the writing lines read ahead. */
const forgetDrawn = (): void => {
  forgetSessionDrafts();
  releaseApplied(() => true);
  forgetWatchedRows();
  forgetLineDraftsAhead();
};

/**
 * Drops every read and its copy on the device, the photo files, and what is drawn in memory of the person's writes.
 * `keepViewer` leaves the answer to "who am I" in place: it is the read that is in flight when another account is
 * noticed.
 */
export const forgetReads = (
  client: QueryClient,
  options: { readonly keepViewer?: boolean } = {},
): Promise<void> => {
  client.removeQueries({
    predicate: (query) => options.keepViewer !== true || query.queryKey[0] !== "whoami",
  });
  forgetDrawn();
  return runBrowser(
    Effect.all([tryPromise(() => forgetSavedReads()), forgetPhotoFilesEffect], {
      concurrency: "unbounded",
    }).pipe(
      Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
      Effect.asVoid,
    ),
  );
};

/**
 * The person's login is over (401): the mark of who was signed in goes first, then what was read for them. What they
 * wrote stays in their store and goes up when they sign in again. A refusal that comes once another account has the
 * browser was for the one before: nothing is let go for it (`viewerReplaced`).
 */
export const lapseSession = (client: QueryClient): Promise<void> => {
  if (viewerReplaced()) return Promise.resolve();
  forgetViewer();
  return forgetReads(client);
};

/**
 * Everything of the person is taken off the device: the mark of who was signed in first, then the reads, what is drawn
 * in memory, the photo files, the keys the app keeps for them in the browser's storage, and their store whole. Resolves
 * when the browser has deleted it. A sign-out the server has not heard is not this: that mark (`logoutWaiting`) is
 * the server's to finish and is left (`device.ts`). Once another account has the browser only the keys and the store of
 * the one this window drew go: the mark, the photo files and the rest are the other's, or go with the page.
 */
export const wipeDevice = (client: QueryClient): Promise<void> => {
  const mine = drawnViewer();
  if (mine !== undefined && viewerReplaced()) {
    forgetPersonalKeys(mine);
    // the page is opened anew once their store is gone
    return holdWhile(eraseDeviceStore(mine));
  }
  const owners = new Set(
    [lastViewer()?.id, openStore()?.owner].filter((owner) => owner !== undefined),
  );
  forgetViewer();
  client.removeQueries();
  forgetDrawn();
  for (const owner of owners) forgetPersonalKeys(owner);
  return runBrowser(
    Effect.all(
      [
        forgetPhotoFilesEffect,
        ...Array.from(owners, (owner) => tryPromise(() => eraseDeviceStore(owner))),
      ],
      { concurrency: "unbounded" },
    ).pipe(
      Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
      Effect.asVoid,
    ),
  );
};

/**
 * The account the server says is signed in. It is remembered as the one this device last had, and its store is the one
 * the device opens. When it is not the one the device had, whatever was read for that one is let go before the new one
 * reads anything (their writes stay in their store, which is closed).
 */
export const noteViewer = (client: QueryClient, viewer: Whoami): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      // an answer that was on its way while another window signed another account in: the mark is theirs, and stays
      if (viewerReplaced()) return;
      const last = lastViewer()?.id;
      if (last !== undefined && last !== viewer.id) {
        yield* tryPromise(() => forgetReads(client, { keepViewer: true })).pipe(
          Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
        );
      }
      rememberViewer(viewer);
      openDeviceStore(viewer.id);
    }),
  );
