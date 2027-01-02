/**
 * What the album's cards show during a visit (decisions D40, D150), worked out here and nowhere else from what the visit
 * holds and what the device has. A card's pile is taken from the server's answer as the card was first held, with the
 * device's photos of that moment that the answer does not have; both stay for the visit, whatever becomes of the sending.
 * A card whose pile has a photo is given the photos added to its day once none of the day's is on the way. One with no
 * picture (a card of words, or a pile the person erased all of) is given the photos picked on the card itself at once
 * (`asked`): that pick makes the room, and nothing that comes after it does. Any other photo of a card of words is drawn
 * at the next visit. No card goes, and none is made after its month is first held.
 */
import type { MomentCard } from "@nabom/domain";
import { isRead, withCard } from "~/entities/insight/index.ts";
import { monthOf, type LocalDate, type YearMonth } from "~/shared/lib/dates.ts";
import type { DevicePhoto } from "~/shared/outbox/index.ts";
import { encodeJsonSync } from "~/shared/runtime/index.ts";

/** How many pictures a card holds (`momentCards`). */
const SHOWN = 3;

/** A photo of the device on a card. */
interface Own {
  readonly id: string;
  /** Where the person picked it among the day's (`PhotoState.order`). */
  readonly order: number;
  /** Whether it is one of the day's `+N장`: a refused photo is drawn and not counted. */
  readonly counted: boolean;
}

export interface CardState {
  /** The server's pile of the card as it was first held. */
  readonly photos: ReadonlyArray<string>;
  readonly photoOrders: ReadonlyArray<number>;
  readonly morePhotos: number;
  /** The device's photos on the card beside it. */
  readonly own: ReadonlyArray<Own>;
  /** Added to the day during the visit, until none of the day's is on the way. */
  readonly added: ReadonlyArray<Own>;
  /** Every photo of the day the visit has met: one that is not is new. */
  readonly met: ReadonlyArray<string>;
  /** It has had a pile, and keeps its room for one. */
  readonly pile: boolean;
}

export interface VisitCards {
  /** The oldest month whose cards have been held, empty once no earlier one is left; none before the first. */
  readonly from: YearMonth | undefined;
  readonly cards: ReadonlyMap<LocalDate, CardState>;
}

export const NO_VISIT: VisitCards = { from: undefined, cards: new Map() };

export interface Month {
  readonly month: YearMonth;
  readonly cards: ReadonlyArray<MomentCard>;
}

export interface Composed {
  /** What the visit holds from here on: the one it was given when nothing of it changed. */
  readonly visit: VisitCards;
  readonly months: ReadonlyArray<Month>;
  /** The days whose pile has no photo left (the person erased them): the card keeps the pile's room. */
  readonly emptied: ReadonlySet<LocalDate>;
}

const refused = ({ status }: DevicePhoto): boolean =>
  status.kind === "failed" && (status.why === "refused" || status.why === "expired");

const onTheWay = ({ status }: DevicePhoto): boolean => status.kind !== "failed";

const own = (photo: DevicePhoto): Own => ({
  id: photo.id,
  order: photo.order,
  counted: !refused(photo),
});

/** A card as it is first held, with what the device has of its day then. */
const first = (card: MomentCard | undefined, device: ReadonlyArray<DevicePhoto>): CardState => {
  const photos = card?.photos ?? [];
  const beside = device.filter(
    (photo) =>
      !photos.includes(photo.id) &&
      // of a card of three the server may count one it was sent without naming it: that one is not counted again
      !(photo.reached && photos.length >= SHOWN),
  );
  return {
    photos,
    photoOrders: card?.photoOrders ?? [],
    morePhotos: card?.morePhotos ?? 0,
    own: beside.map(own),
    added: [],
    met: [...new Set([...photos, ...device.map((photo) => photo.id)])],
    pile: photos.length + beside.length > 0,
  };
};

/** The card's state after what the device has now; the same one when that changes nothing. */
const next = (
  state: CardState,
  device: ReadonlyArray<DevicePhoto>,
  takenOff: (id: string) => boolean,
  asked: ReadonlySet<string>,
): CardState => {
  const here = new Map(device.map((photo) => [photo.id, photo]));
  const met = new Set(state.met);
  /* one taken off leaves, another chosen for it stands where it stood, and what is here says whether it is counted */
  const keep = (list: ReadonlyArray<Own>): ReadonlyArray<Own> =>
    list.flatMap((each) => {
      const now = here.get(each.id);
      if (now !== undefined) return [own(now)];
      if (!takenOff(each.id)) return [each];
      const other = device.find((photo) => photo.order === each.order && !met.has(photo.id));
      if (other === undefined) return [];
      met.add(other.id);
      return [own(other)];
    });
  let kept = keep(state.own);
  let added = keep(state.added);
  let { pile } = state;
  for (const photo of device)
    if (!met.has(photo.id)) {
      met.add(photo.id);
      if (asked.has(photo.id)) {
        kept = [...kept, own(photo)];
        pile = true;
      } else if (pile) added = [...added, own(photo)];
    }
  if (added.length > 0 && !device.some(onTheWay)) {
    kept = [...kept, ...added];
    added = [];
  }
  const after = { ...state, own: kept, added, met: [...met], pile };
  return encodeJsonSync(after) === encodeJsonSync(state) ? state : after;
};

/** The pile of a card: the three the person picked first that can be told apart, and how many more. */
const pileOf = (state: CardState): Pick<MomentCard, "photos" | "photoOrders" | "morePhotos"> => {
  /* the server's photos keep their order; where each stands among the day's places the device's among them */
  const all = state.photos.map((id, at) => ({
    id,
    order: state.photoOrders[at] ?? 0,
    counted: true,
  }));
  for (const photo of state.own.toSorted((a, b) => a.order - b.order)) {
    if (state.photos.includes(photo.id)) continue;
    const after = all.findIndex((each) => each.order > photo.order);
    all.splice(after < 0 ? all.length : after, 0, photo);
  }
  const shown = all.slice(0, SHOWN);
  return {
    photos: shown.map((each) => each.id),
    photoOrders: shown.map((each) => each.order),
    morePhotos: state.morePhotos + all.slice(SHOWN).filter((each) => each.counted).length,
  };
};

export const composeCards = (
  visit: VisitCards,
  {
    months,
    upTo,
    hasMore,
    device,
    takenOff,
    asked,
  }: {
    /** The server's answer as the visit holds it. */
    readonly months: ReadonlyArray<Month>;
    readonly upTo: YearMonth;
    readonly hasMore: boolean;
    /** The device's photos that are on their way, wait or did not get on. */
    readonly device: ReadonlyArray<DevicePhoto>;
    readonly takenOff: (id: string) => boolean;
    /** The photos picked during the visit on a card that had no picture then. */
    readonly asked: ReadonlySet<string>;
  },
): Composed => {
  const served = new Map(months.flatMap((each) => each.cards.map((card) => [card.day, card])));
  const ofDay = Map.groupBy(device, (photo) => photo.date);
  /* a month held before: a day that had no card then has none for the visit */
  const heldBefore = (day: LocalDate): boolean => {
    const month = monthOf(day);
    return visit.from !== undefined && month <= upTo && month >= visit.from;
  };
  const cards = new Map(visit.cards);
  let changed = false;
  for (const day of new Set([...served.keys(), ...ofDay.keys(), ...visit.cards.keys()])) {
    const was = cards.get(day);
    const photos = ofDay.get(day) ?? [];
    const card = served.get(day);
    let now: CardState | undefined;
    if (was !== undefined) now = next(was, photos, takenOff, asked);
    else if (
      isRead(months, monthOf(day), upTo, hasMore) &&
      (card !== undefined || !heldBefore(day))
    )
      now = first(card, photos);
    if (now !== undefined && now !== was) {
      cards.set(day, now);
      changed = true;
    }
  }
  const from = hasMore ? (months.at(-1)?.month ?? upTo) : "";
  if (from !== visit.from) changed = true;

  let composed = months;
  const emptied = new Set<LocalDate>();
  for (const [day, state] of cards) {
    const pile = pileOf(state);
    /* a day with neither words nor a pile has no card */
    if (!state.pile && !served.has(day)) continue;
    if (state.pile && pile.photos.length === 0) emptied.add(day);
    composed = withCard(composed, day, (card) => ({ ...card, ...pile }), upTo, hasMore);
  }
  return { visit: changed ? { from, cards } : visit, months: composed, emptied };
};
