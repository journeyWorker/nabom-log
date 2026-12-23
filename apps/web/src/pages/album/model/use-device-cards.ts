/**
 * The photos this device has of its own, on the album's cards (decision D150): what is being made or sent, waits for the
 * connection or did not get on stands on its day's card from the first frame of a visit, drawn from the device's files,
 * and stays there as it goes up, so no card changes its size or its place (D40). A photo the person adds to a card that
 * has a pile is in the pile and the count once the day's photos have all gone up or failed.
 */
import { useState } from "react";
import { withPhotos, type MomentsResult } from "~/entities/insight/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import type { LocalDate, YearMonth } from "~/shared/lib/dates.ts";
import { useDevicePhotos, wasTakenOff, type DevicePhoto } from "~/shared/outbox/index.ts";

interface Pile {
  readonly photos: ReadonlyArray<string>;
  readonly morePhotos: number;
}

interface Visit {
  readonly key: string;
  /** What the device had as the visit began, another chosen for one of them standing in its place; unknown until it says. */
  readonly arrived: ReadonlyArray<DevicePhoto> | undefined;
  /** The days a photo has been added to during the visit. */
  readonly added: ReadonlyArray<LocalDate>;
  /** The piles of those days as the server has had them since. */
  readonly followed: ReadonlyMap<LocalDate, Pile>;
}

const begun = (key: string): Visit => ({
  key,
  arrived: undefined,
  added: [],
  followed: new Map(),
});

export interface DeviceCards {
  /** The visit's cards with the device's photos on them. */
  readonly moments: MomentsResult;
  /** The photos that are drawn from the device's files, for as long as the visit lasts. */
  readonly ofDevice: ReadonlySet<string>;
}

const cardOf = (moments: MomentsResult, day: LocalDate) =>
  moments.months.flatMap((each) => each.cards).find((card) => card.day === day);

const refused = ({ status }: DevicePhoto): boolean =>
  status.kind === "failed" && (status.why === "refused" || status.why === "expired");

/** `held` is what the visit holds of the server's answer, `live` what the server says now. */
export const useDeviceCards = (
  month: YearMonth,
  held: MomentsResult,
  live: MomentsResult,
): DeviceCards => {
  const key = `${useViewer().data?.id} ${month}`;
  const { ready, photos } = useDevicePhotos();
  const [stored, setVisit] = useState(() => begun(key));
  const visit = stored.key === key ? stored : begun(key);
  const here = new Map(photos.map((photo) => [photo.id, photo]));

  /* one taken off leaves the card, and another chosen for it stands where it stood */
  let replaced = false;
  const arrived =
    visit.arrived === undefined
      ? ready
        ? photos
        : undefined
      : visit.arrived.flatMap((photo) => {
          if (here.has(photo.id) || !wasTakenOff(photo.id)) return [photo];
          replaced = true;
          const other = photos.find(
            (each) => each.date === photo.date && each.order === photo.order,
          );
          return other === undefined ? [] : [other];
        });
  const known = new Set(arrived?.map((photo) => photo.id));
  const fresh =
    arrived === undefined
      ? []
      : photos.filter((photo) => !known.has(photo.id) && !visit.added.includes(photo.date));
  const added = [...new Set([...visit.added, ...fresh.map((photo) => photo.date)])];

  /* a day added to follows the server's pile once nothing of it is on the way and the answer has every write */
  const followed = new Map(visit.followed);
  let moved = false;
  if (live.status === "success" && !live.outdated)
    for (const day of added) {
      const onTheWay = photos.some((each) => each.date === day && each.status.kind !== "failed");
      const card = cardOf(live, day);
      if (onTheWay || card === undefined || card.photos.length === 0) continue;
      const was = followed.get(day);
      if (was?.morePhotos === card.morePhotos && was.photos.join() === card.photos.join()) continue;
      followed.set(day, { photos: card.photos, morePhotos: card.morePhotos });
      moved = true;
    }

  if (
    stored.key !== key ||
    moved ||
    replaced ||
    added.length !== visit.added.length ||
    (visit.arrived === undefined && arrived !== undefined)
  )
    setVisit({ key, arrived, added, followed });

  const ofDevice = new Set(arrived?.map((photo) => photo.id));
  /* cards are not drawn before the device has said what it has: one of its photos would come after them and move them */
  if (arrived === undefined)
    return {
      moments: { ...held, status: held.status === "error" ? "error" : "pending" },
      ofDevice,
    };
  if (held.status !== "success") return { moments: held, ofDevice };

  let months: MomentsResult["months"] = held.months.map((each) => ({
    month: each.month,
    cards: each.cards.map((card) => {
      const pile = followed.get(card.day);
      // a card of words stays one for the visit: a pile would make it taller and push what is under it
      return pile === undefined || card.photos.length === 0 ? card : { ...card, ...pile };
    }),
  }));
  for (const day of new Set(arrived.map((photo) => photo.date))) {
    /* a day that follows the server has what went up in its pile already */
    const laid = arrived
      .filter((photo) => photo.date === day && (!followed.has(day) || here.has(photo.id)))
      .map((photo) => ({ id: photo.id, counted: !refused(here.get(photo.id) ?? photo) }));
    months = withPhotos(months, day, laid, month, held.hasMore);
  }
  return { moments: { ...held, months }, ofDevice };
};
