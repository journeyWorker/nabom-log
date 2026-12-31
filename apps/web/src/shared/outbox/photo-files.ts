import { Effect } from "effect";
import { useEffect, useState } from "react";
import { BrowserOperationError, forkBrowser, tryPromise } from "../runtime/index.ts";
import { reportHandled, STORE_GONE } from "../telemetry/index.ts";
import { openStoreOf } from "./db.ts";
import { photoBlob } from "./photos.ts";

/**
 * The address of the file of one photo that is waiting on the device (`image` or `thumbnail`), made when the tile that
 * draws it is, and let go when it goes. The file is read for this photo alone, once: the photos that come after it
 * (the list of waiting photos holds no files) do not read it again and do not change its address. `null`: the device was
 * asked and has no file of it (it went up, or is still being made); none yet while it is asked.
 */
export const usePendingPhotoUrl = (
  owner: string | undefined,
  id: string,
  file: "image" | "thumbnail",
  wanted: boolean,
): string | null | undefined => {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  const asked = wanted && owner !== undefined;
  if (!asked && url !== undefined) setUrl(undefined);
  useEffect(() => {
    if (!wanted || owner === undefined) return undefined;
    let made: string | undefined;
    let gone = false;
    /* a store that does not answer leaves the tile as a place held for the photo */
    const cancel = forkBrowser(
      Effect.gen(function* () {
        const store = openStoreOf(owner);
        if (store === undefined) return;
        const row = yield* tryPromise(() => store.photos.get(id));
        if (gone) return;
        if (row === undefined) {
          setUrl(null);
          return;
        }
        made = yield* Effect.try({
          try: () => URL.createObjectURL(photoBlob(row[file])),
          catch: (cause) => new BrowserOperationError({ cause }),
        });
        setUrl(made);
      }).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) =>
          Effect.sync(() => reportHandled("photo-file", cause, STORE_GONE)),
        ),
      ),
    );
    return () => {
      gone = true;
      cancel();
      if (made !== undefined) URL.revokeObjectURL(made);
    };
  }, [owner, id, file, wanted]);
  return url;
};
