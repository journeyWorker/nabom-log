/**
 * The photos this device has of its own, on the album's cards (decision D150): what is being made or sent, waits for the
 * connection or did not get on stands on its day's card from the first frame of a visit, drawn from the device's files.
 * What each card shows is worked out by `composeCards`; this holds its visit, and what was picked on a card with no
 * picture during it.
 */
import { useState } from "react";
import type { MomentsResult } from "~/entities/insight/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import type { LocalDate, YearMonth } from "~/shared/lib/dates.ts";
import { useDevicePhotos, wasTakenOff } from "~/shared/outbox/index.ts";
import { composeCards, NO_VISIT, type VisitCards } from "./compose-cards.ts";

export interface DeviceCards {
  /** The visit's cards with the device's photos on them. */
  readonly moments: MomentsResult;
  /** The photos that are drawn from the device's files, for as long as the visit lasts. */
  readonly ofDevice: ReadonlySet<string>;
  /** The days whose pile has no photo left, and keeps its room. */
  readonly emptied: ReadonlySet<LocalDate>;
  /** These photos were picked now on a card with no picture: they stand on it at once. Call it in the picking event. */
  readonly ask: (ids: ReadonlyArray<string>) => void;
}

interface Stored {
  readonly key: string;
  readonly visit: VisitCards;
  readonly asked: ReadonlySet<string>;
}

const NONE: ReadonlySet<never> = new Set();

/** `held` is what the visit holds of the server's answer. */
export const useDeviceCards = (month: YearMonth, held: MomentsResult): DeviceCards => {
  const key = `${useViewer().data?.id} ${month}`;
  const { ready, photos } = useDevicePhotos();
  const [stored, setStored] = useState<Stored>({ key, visit: NO_VISIT, asked: NONE });
  const now = stored.key === key ? stored : { key, visit: NO_VISIT, asked: NONE };
  const ask = (ids: ReadonlyArray<string>): void =>
    setStored((was) => ({ ...was, asked: new Set([...was.asked, ...ids]) }));
  /* cards are not drawn before the device has said what it has: one of its photos would come after them and move them */
  if (!ready || held.status !== "success") {
    if (now !== stored) setStored(now);
    const status = held.status === "error" ? "error" : "pending";
    return { moments: { ...held, status }, ofDevice: NONE, emptied: NONE, ask };
  }
  const composed = composeCards(now.visit, {
    months: held.months,
    upTo: month,
    hasMore: held.hasMore,
    device: photos,
    takenOff: wasTakenOff,
    asked: now.asked,
  });
  if (now !== stored || composed.visit !== now.visit) setStored({ ...now, visit: composed.visit });
  return {
    moments: { ...held, months: composed.months },
    ofDevice: new Set(
      [...composed.visit.cards.values()].flatMap((card) => card.own.map((photo) => photo.id)),
    ),
    emptied: composed.emptied,
    ask,
  };
};
