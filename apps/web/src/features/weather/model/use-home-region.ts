import { useQueryClient } from "@tanstack/react-query";
import { regionOf, type Region } from "@nabom/domain";
import { Effect } from "effect";
import {
  profileGet,
  profilesUpdate,
  queryKeyOf,
  type Profile,
  rainNoticesList,
  send,
} from "~/shared/api/index.ts";
import { dayStartHour } from "~/shared/lib/day/index.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { useProfile, weatherDaysOptions } from "./queries.ts";
import { Event, telemetry } from "~/shared/telemetry/index.ts";

/**
 * The city, county or district the person lives in. `loaded` is that the profile has been read: before it nothing is
 * said of the place. `choose` saves it and reads the weather and the notices again for the new place; it says whether
 * it went.
 */
export const useHomeRegion = () => {
  const client = useQueryClient();
  const profile = useProfile();
  const code = profile.data?.homeRegion;
  const region: Region | undefined = code === undefined ? undefined : regionOf(code);
  return {
    loaded: profile.data !== undefined,
    region,
    choose: (chosen: string): Promise<boolean> =>
      runBrowser(
        Effect.gen(function* () {
          const sent = yield* tryPromise(() =>
            send(profilesUpdate, { id: "me", homeRegion: chosen }, uuidv7()),
          ).pipe(
            Effect.as(true),
            // failure-policy: the screen says the place was not chosen and the person presses again
            Effect.catchTag("BrowserOperationError", () => Effect.succeed(false)),
          );
          if (!sent) return false;
          // the server has the place: the profile says so at once (no read to wait for), and the place's weather is read now
          // (its own key, so nothing read for no place or for another is shown), whatever screen is open, ready when the day is
          client.setQueryData<Profile>(queryKeyOf(profileGet), (held) => ({
            ...(held ?? { id: "me", dayStart: dayStartHour() }),
            homeRegion: chosen,
          }));
          telemetry.track(Event.SettingChanged, { setting_name: "home_region" });
          void client.prefetchQuery(weatherDaysOptions(chosen));
          yield* Effect.all(
            [
              tryPromise(() => client.invalidateQueries({ queryKey: [profileGet.name] })),
              tryPromise(() =>
                client.invalidateQueries({ queryKey: [rainNoticesList.name], refetchType: "all" }),
              ),
            ],
            { concurrency: "unbounded" },
          );
          return true;
        }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
      ),
  };
};
