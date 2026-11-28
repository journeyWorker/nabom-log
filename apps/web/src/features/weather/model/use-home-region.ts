import { useQueryClient } from "@tanstack/react-query";
import { regionOf, type Region } from "@nabom/domain";
import {
  profileGet,
  profilesUpdate,
  rainNoticesList,
  send,
  weatherDaysList,
} from "~/shared/api/index.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";
import { useProfile } from "./queries.ts";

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
    choose: async (chosen: string): Promise<boolean> => {
      try {
        await send(profilesUpdate, { id: "me", homeRegion: chosen }, uuidv7());
      } catch {
        // failure-policy: the screen says the place was not chosen and the person presses again
        return false;
      }
      await Promise.all(
        [profileGet, weatherDaysList, rainNoticesList].map((operation) =>
          client.invalidateQueries({ queryKey: [operation.name] }),
        ),
      );
      return true;
    },
  };
};
