import { useEffect, useState } from "react";
import { openStoreOf } from "./db.ts";
import { photoBlob } from "./photos.ts";

/**
 * The address of the file of one photo that is waiting on the device (`image` or `thumbnail`), made when the tile that
 * draws it is, and let go when it goes. The file is read for this photo alone, once: the photos that come after it
 * (the list of waiting photos holds no files) do not read it again and do not change its address.
 */
export const usePendingPhotoUrl = (
  owner: string | undefined,
  id: string,
  file: "image" | "thumbnail",
  wanted: boolean,
): string | undefined => {
  const [url, setUrl] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!wanted || owner === undefined) {
      setUrl(undefined);
      return undefined;
    }
    let made: string | undefined;
    let gone = false;
    // failure-policy: a store that does not answer, or a photo that has gone up meanwhile, leaves the tile as a place held for it
    void openStoreOf(owner)
      ?.photos.get(id)
      .then((row) => {
        if (gone || row === undefined) return;
        made = URL.createObjectURL(photoBlob(row[file]));
        setUrl(made);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      if (made !== undefined) URL.revokeObjectURL(made);
    };
  }, [owner, id, file, wanted]);
  return url;
};
