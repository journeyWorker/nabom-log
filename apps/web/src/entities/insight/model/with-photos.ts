/**
 * Photos laid over the album's cards as they are held: on the card of their day, else on a card of their own where the
 * day stands among the others. A card shows three and counts the rest, as the server's does (`momentCards`).
 */
import type { MomentCard } from "@nabom/domain";
import { monthOf, type LocalDate, type YearMonth } from "~/shared/lib/dates.ts";

/** How many pictures a card holds (`momentCards`). */
const SHOWN = 3;

export interface LaidPhoto {
  readonly id: string;
  /** Whether it is one of the day's `+N장`: a refused photo is drawn and not counted. */
  readonly counted: boolean;
}

interface Cards {
  readonly month: YearMonth;
  readonly cards: ReadonlyArray<MomentCard>;
}

const put = (card: MomentCard, photos: ReadonlyArray<LaidPhoto>): MomentCard => {
  const fresh = photos.filter((photo) => !card.photos.includes(photo.id));
  if (fresh.length === 0) return card;
  const room = Math.max(0, SHOWN - card.photos.length);
  return {
    ...card,
    photos: [...card.photos, ...fresh.slice(0, room).map((photo) => photo.id)],
    morePhotos: card.morePhotos + fresh.slice(room).filter((photo) => photo.counted).length,
  };
};

/**
 * `months` with `photos` on `day`. A day after the list's head, or in a month not read yet, is not drawn from what is
 * held: the months come back as they are.
 */
export const withPhotos = <Month extends Cards>(
  months: ReadonlyArray<Month>,
  day: LocalDate,
  photos: ReadonlyArray<LaidPhoto>,
  upTo: YearMonth,
  hasMore: boolean,
): ReadonlyArray<Month | Cards> => {
  const month = monthOf(day);
  const oldest = months.at(-1)?.month;
  if (photos.length === 0 || month > upTo || (hasMore && oldest !== undefined && month < oldest))
    return months;
  const held = months.find((each) => each.month === month);
  const card = held?.cards.find((each) => each.day === day);
  const next = put(card ?? { day, photos: [], morePhotos: 0 }, photos);
  if (next === card) return months;
  if (held === undefined)
    return [...months, { month, cards: [next] }].toSorted((a, b) => (a.month < b.month ? 1 : -1));
  const cards =
    card === undefined
      ? [...held.cards, next].toSorted((a, b) => (a.day < b.day ? 1 : -1))
      : held.cards.map((each) => (each === card ? next : each));
  return months.map((each) => (each === held ? { ...held, cards } : each));
};
