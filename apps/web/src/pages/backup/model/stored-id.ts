import { useState } from "react";
import { personalKey, useViewer } from "~/shared/auth/index.ts";

/**
 * The id of the export or the file's preview a person is on, kept on this device under their name: leaving the screen
 * and coming back (or closing the app: the server goes on with a restore) finds the same one. It is an id only; the
 * server holds the rest and answers for its owner alone.
 */
export const useStoredId = (
  kind: "export" | "import",
): readonly [string | undefined, (next: string | undefined) => void] => {
  const owner = useViewer().data?.id;
  const key = personalKey(kind, owner ?? "");
  const [id, setId] = useState<string | undefined>(() =>
    owner === undefined ? undefined : (localStorage.getItem(key) ?? undefined),
  );
  const keep = (next: string | undefined): void => {
    setId(next);
    if (owner === undefined) return;
    if (next === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, next);
  };
  return [id, keep];
};
