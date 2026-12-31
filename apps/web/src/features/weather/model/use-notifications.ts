import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  pushSubscriptionsCreate,
  pushSubscriptionsDelete,
  pushSubscriptionsList,
  send,
} from "~/shared/api/index.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";
import { currentSubscription, pushSupported, subscribe } from "./push.ts";
import { useDevices, usePushKey } from "./queries.ts";
import { Event, telemetry } from "~/shared/telemetry/index.ts";

export type NotifyState =
  /** This browser, or this deployment, cannot take notifications: nothing is shown. */
  | "hidden"
  | "on"
  | "off"
  /** The device has refused them: the browser's own settings are the way. */
  | "blocked";

/**
 * Whether this device takes the notifications of rain and snow, and the one press that turns it on or off. The browser
 * asks for the permission inside the press (it will not outside one). A device that cannot (no `PushManager`, no key
 * on the server) is `hidden`: no row, no word.
 */
export const useNotifications = () => {
  const client = useQueryClient();
  const key = usePushKey();
  const devices = useDevices();
  const supported = pushSupported();
  const [own, setOwn] = useState<{ readonly read: boolean; readonly endpoint?: string }>({
    read: false,
  });
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    supported ? Notification.permission : "denied",
  );
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!supported) return;
    const reading = new AbortController();
    void currentSubscription(reading.signal).then(
      (subscription) =>
        setOwn(
          subscription === null ? { read: true } : { read: true, endpoint: subscription.endpoint },
        ),
      (error: unknown) => {
        // a device whose worker cannot be asked is one that cannot take notifications: the row stays hidden
        if (error !== reading.signal.reason)
          telemetry.exception(error, { failure: "push-subscription" });
      },
    );
    return () => reading.abort();
  }, [supported]);

  const publicKey = key.data?.publicKey;
  const kept = devices.data?.items;
  const mine =
    own.endpoint === undefined
      ? undefined
      : kept?.find((device) => device.endpoint === own.endpoint);

  const state: NotifyState =
    !supported || publicKey === undefined || !own.read || kept === undefined
      ? "hidden"
      : permission === "denied"
        ? "blocked"
        : mine !== undefined && permission === "granted"
          ? "on"
          : "off";

  const toggle = async (): Promise<void> => {
    if (publicKey === undefined || pending) return;
    setPending(true);
    setFailed(false);
    try {
      if (state === "on") {
        if (mine !== undefined) await send(pushSubscriptionsDelete, { id: mine.id }, uuidv7());
        await (await currentSubscription())?.unsubscribe();
        setOwn({ read: true });
        telemetry.track(Event.NotificationsToggled, { is_enabled: false });
      } else {
        const asked = await Notification.requestPermission();
        setPermission(asked);
        if (asked === "granted") {
          const parts = await subscribe(publicKey);
          await send(pushSubscriptionsCreate, parts, uuidv7());
          setOwn({ read: true, endpoint: parts.endpoint });
          telemetry.track(Event.NotificationsToggled, { is_enabled: true });
        }
      }
      await client.invalidateQueries({ queryKey: [pushSubscriptionsList.name] });
    } catch {
      // failure-policy: the row says it did not go and stays pressable; what the server holds is read again below
      setFailed(true);
      void client.invalidateQueries({ queryKey: [pushSubscriptionsList.name] });
    } finally {
      setPending(false);
    }
  };

  return { state, pending, failed, toggle };
};
