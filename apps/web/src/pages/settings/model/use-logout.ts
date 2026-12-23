import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  startLogout,
  useLogoutWaiting,
  useViewer,
  viewerReplaced,
  wipeDevice,
} from "~/shared/auth/index.ts";
import { Event, telemetry } from "~/shared/telemetry/index.ts";
import { useSingleFlight } from "~/shared/lib/use-single-flight.ts";
import { countLeftOnDevice } from "~/shared/outbox/index.ts";
import { useSync } from "~/shared/sync/index.ts";

/** How long 로그아웃 waits for what is still to go up before it asks about what is left. */
const SEND_LIMIT_MS = 5000;

/** What is asked: how many records are left, and whether the question is on screen (it stays drawn, with its number, while it leaves). */
interface Question {
  readonly count: number;
  readonly open: boolean;
}

/**
 * Signs out, and leaves nothing of the person on the device. Pressed, it sends first what waits to go up (the button
 * waits, as every waiting button does). When all has gone up it signs out at once, with no question. When something is
 * left (no connection, a server that does not take it, a write it refused) it asks once, before anything is taken: the
 * number of records left and that they go with the sign-out; 취소 leaves everything as it was and the person signed in.
 *
 * Signing out takes everything of the person off the device at once, with or without a connection (`wipeDevice`): the
 * mark of who was signed in and everything read for them, the keys the app keeps for them and their whole store. The
 * next person on this device opens nothing of theirs and a closed app opens the login screen. The server's cookie is not
 * the device's to delete: with no connection the sign-out waits (`logoutWaiting`) and is the first request after the
 * connection is back. Nothing is said about the records after the sign-out: the login screen is the next person's.
 */
export const useLogout = () => {
  const owner = useViewer().data?.id;
  const waitingForServer = useLogoutWaiting();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { sendAll } = useSync();
  const [question, setQuestion] = useState<Question | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const once = useSingleFlight();

  const signOut = async (): Promise<void> => {
    // the first step of both is synchronous: the mark and the reads are gone before the server is asked anything
    telemetry.track(Event.UserSignedOut, {});
    telemetry.reset();
    // asked before anything is let go. A window another account has taken over is opened anew by this and goes nowhere itself: the mark there is theirs, and the login would send it back
    const replaced = viewerReplaced();
    const forgetting = wipeDevice(queryClient);
    const outcome = startLogout();
    if (!replaced) await navigate({ to: "/login" });
    await Promise.all([forgetting, outcome]);
  };

  /* the press waits for the writes to go up, then signs out or asks; a second press while it waits is let go */
  const press = (): Promise<unknown> =>
    once("sign-out", async () => {
      setBusy(true);
      try {
        if (owner !== undefined) {
          await sendAll(SEND_LIMIT_MS);
          const count = await countLeftOnDevice(owner);
          if (count > 0) {
            setQuestion({ count, open: true });
            setBusy(false);
            return;
          }
        }
        await signOut();
      } catch (error) {
        setBusy(false);
        throw error;
      }
    });

  const confirm = (): Promise<unknown> =>
    once("sign-out", async () => {
      setBusy(true);
      try {
        await signOut();
      } catch (error) {
        setBusy(false);
        throw error;
      }
    });

  return {
    /** The sign-out was made and the server has not heard it yet. */
    waitingForServer,
    /** The question about the records left, or none. */
    question,
    /** Sending, or signing out: the button is waiting. */
    signingOut: busy,
    press: () => void press(),
    confirm: () => void confirm(),
    cancel: () => setQuestion((asked) => asked && { ...asked, open: false }),
  };
};
