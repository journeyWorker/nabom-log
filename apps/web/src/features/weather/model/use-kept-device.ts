import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Effect } from "effect";
import { useEffect } from "react";
import { pushSubscriptionsCreate, pushSubscriptionsList, send } from "~/shared/api/index.ts";
import { viewerQuery } from "~/shared/auth/index.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";
import { usePrefs } from "~/shared/prefs/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { currentSubscription, partsOf, pushSupported } from "./push.ts";
import { devicesOptions } from "./queries.ts";

/**
 * Gives the server this browser's notification address again when it does not have it for this login: the login ended
 * and the person signed in again, or another device's logout took the address with the ones that said no login. Only an
 * address the browser still has (turning the notifications off takes it away) and only for who turned them on here. True
 * once there is nothing left to do, false when the server could not be asked.
 */
const keepDevice = (client: QueryClient, signal: AbortSignal): Promise<boolean> =>
  runBrowser(
    Effect.gen(function* () {
      if (Notification.permission !== "granted") return true;
      const subscription = yield* tryPromise(() => currentSubscription(signal));
      const parts = subscription === null ? undefined : partsOf(subscription);
      if (parts === undefined) return true;
      // as the server says it: what the device kept of the last person may open the app before the answer
      const { id: viewer } = yield* tryPromise(() => client.fetchQuery(viewerQuery));
      const { notifyOwner, setNotifyOwner } = usePrefs.getState();
      if (notifyOwner !== undefined && notifyOwner !== viewer) return true;
      // asked anew: what was read before this login says nothing of it
      const { items } = yield* tryPromise(() =>
        client.fetchQuery({ ...devicesOptions, staleTime: 0 }),
      );
      if (signal.aborted) return true;
      const kept = items.find((device) => device.endpoint === parts.endpoint);
      if (kept !== undefined) setNotifyOwner(viewer);
      if (kept?.current === true) return true;
      yield* tryPromise(() => send(pushSubscriptionsCreate, parts, uuidv7()));
      setNotifyOwner(viewer);
      yield* tryPromise(() => client.invalidateQueries({ queryKey: [pushSubscriptionsList.name] }));
      return true;
    }).pipe(
      // failure-policy: nothing is said of it on any screen; it is tried again when the app is come back to or opened
      Effect.catchTag("BrowserOperationError", () => Effect.succeed(false)),
    ),
  );

/**
 * Keeps the notifications of this device on its login, as the app opens (`keepDevice`). When the server could not be
 * asked it is tried again as the connection or the app comes back: an installed app may not be opened anew for days.
 * Once, at the frame of every signed-in screen. It draws nothing.
 */
export const useKeptDevice = (): void => {
  const client = useQueryClient();
  useEffect(() => {
    if (!pushSupported()) return undefined;
    const done = new AbortController();
    const { signal } = done;
    let asking = false;
    const look = (): void => {
      if (asking || document.visibilityState === "hidden") return;
      asking = true;
      void keepDevice(client, signal).then((settled) => {
        asking = false;
        if (settled) done.abort();
      });
    };
    look();
    window.addEventListener("online", look, { signal });
    document.addEventListener("visibilitychange", look, { signal });
    return () => done.abort();
  }, [client]);
};
