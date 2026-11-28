import { lastViewer } from "~/shared/auth/index.ts";
import { moveLegacyStore, openDeviceStore } from "~/shared/outbox/index.ts";

/**
 * How long the app waits for the old database's move before it opens the store without it. The old database answers
 * when nothing holds it, in a moment; when a tab of an older build holds it, or a window of this build left a question
 * to it unanswered, it does not answer at all (`shared/outbox/legacy-store.ts`), and what the person writes must not
 * wait on that.
 */
export const LEGACY_WAIT_MS = 1500;

/**
 * What the app does with the device's store as it opens, before anything reads it (`start-device.ts`, ahead of
 * `restoreQueryCache`):
 *
 * - the old single database, if the device still has it, is moved into the databases of the people it belongs to, once
 *   (`shared/outbox/legacy-store.ts`, which says when this step can go), for at most `LEGACY_WAIT_MS`. A tab of the
 *   build before this one that still holds it open leaves it unmoved (`held`, which the screen says); one that does not
 *   answer in time is let go the same way, and moves nothing from then on. The first open after that tab is closed
 *   moves it;
 * - the store that is opened is the one of the person the device last had signed in, whatever became of the move. With
 *   no mark of one there is no store to open: whoever signs in next gets theirs (`noteViewer`).
 */
export const openDevice = async (): Promise<"ready" | "held"> => {
  const giveUp = new AbortController();
  const { promise: late, resolve } = Promise.withResolvers<"held">();
  const timer = setTimeout(() => {
    giveUp.abort();
    resolve("held");
  }, LEGACY_WAIT_MS);
  let moved: "done" | "held" = "done";
  try {
    moved = await Promise.race([moveLegacyStore(giveUp.signal), late]);
  } catch {
    // failure-policy: the move puts the same rows by their own keys, so the next open does it again; the app opens meanwhile on what the people have in their own stores
  } finally {
    clearTimeout(timer);
  }
  const last = lastViewer();
  if (last !== undefined) openDeviceStore(last.id);
  return moved === "held" ? "held" : "ready";
};
