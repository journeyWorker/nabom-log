import { useQueryClient } from "@tanstack/react-query";
import { Effect } from "effect";
import { useEffect } from "react";
import { profileGet, profilesUpdate, queryKeyOf, send, type Profile } from "~/shared/api/index.ts";
import { setDayStart, useDayStart } from "~/shared/lib/day/index.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { Event, telemetry } from "~/shared/telemetry/index.ts";
import { useProfile } from "./queries.ts";

/**
 * The hour the person's day begins at is on the profile; the screens ask `todayOf` and the like, which read the hour the
 * device kept of the last reading (`shared/lib/day-start.ts`), so the first frame has the right day without waiting. This
 * keeps the device's hour as the profile says, wherever the hour was chosen. Once, at the frame of every signed-in screen.
 */
export const useDayStartSync = (): void => {
  const read = useProfile().data?.dayStart;
  useEffect(() => {
    if (read !== undefined) setDayStart(read);
  }, [read]);
};

/** The hour the day begins at (0 to 23), and `choose`, which saves another and says whether it went. */
export const useChosenDayStart = () => {
  const client = useQueryClient();
  const hour = useDayStart();
  return {
    hour,
    choose: (chosen: number): Promise<boolean> =>
      runBrowser(
        Effect.gen(function* () {
          const sent = yield* tryPromise(() =>
            send(profilesUpdate, { id: "me", dayStart: chosen }, uuidv7()),
          ).pipe(
            Effect.as(true),
            // failure-policy: the screen says the hour was not chosen and the person presses again
            Effect.catchTag("BrowserOperationError", () => Effect.succeed(false)),
          );
          if (!sent) return false;
          // the server has the hour: today changes with it at once on this device, and what was read for the old today is read
          // again: what is on the screen now, the rest when its screen opens (a read brought back from the device has no way to
          // be asked until a screen takes it)
          client.setQueryData<Profile>(queryKeyOf(profileGet), (held) => ({
            ...(held ?? { id: "me" }),
            dayStart: chosen,
          }));
          setDayStart(chosen);
          telemetry.track(Event.SettingChanged, { setting_name: "day_start" });
          yield* tryPromise(() => client.invalidateQueries());
          return true;
        }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
      ),
  };
};
