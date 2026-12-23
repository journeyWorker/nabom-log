import { useEffect, useState } from "react";
import { MOMENT_MS } from "../ui/bonus-moment.tsx";

/**
 * The acorn that was stuck while this page was open: its sticker id for `MOMENT_MS`, then nothing. The acorns that were
 * there when the page first had its answer (and the ones a later read brings that this device did not stick) are not new,
 * so the red panda comes only at the moment a bonus is stuck.
 */
export const useBonusMoment = (
  acornIds: ReadonlyArray<string>,
  ready: boolean,
): string | undefined => {
  const [known, setKnown] = useState<ReadonlySet<string> | undefined>(undefined);
  const [moment, setMoment] = useState<string | undefined>(undefined);
  if (known === undefined) {
    if (ready) setKnown(new Set(acornIds));
  } else {
    const fresh = acornIds.find((id) => !known.has(id));
    if (fresh !== undefined) {
      setKnown(new Set([...known, ...acornIds]));
      setMoment(fresh);
    }
  }
  useEffect(() => {
    if (moment === undefined) return;
    const timer = window.setTimeout(() => setMoment(undefined), MOMENT_MS);
    return () => window.clearTimeout(timer);
  }, [moment]);
  return moment;
};
