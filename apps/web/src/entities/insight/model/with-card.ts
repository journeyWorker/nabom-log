/** One day's card changed among the months of the album's cards, or made where the day stands among the others. */
import type { MomentCard } from "@nabom/domain";
import { monthOf, type LocalDate, type YearMonth } from "~/shared/lib/dates.ts";

interface Cards {
  readonly month: YearMonth;
  readonly cards: ReadonlyArray<MomentCard>;
}

/** Whether a day of `month` is among what is read: not after the list's head, nor in a month not read yet. */
export const isRead = (
  months: ReadonlyArray<Cards>,
  month: YearMonth,
  upTo: YearMonth,
  hasMore: boolean,
): boolean => {
  const oldest = months.at(-1)?.month;
  return month <= upTo && !(hasMore && oldest !== undefined && month < oldest);
};

/**
 * `months` with `change` made to the card of `day`, which starts empty where the day has none. A day that is not read is
 * not drawn from what is held: the months come back as they are.
 */
export const withCard = <Month extends Cards>(
  months: ReadonlyArray<Month>,
  day: LocalDate,
  change: (card: MomentCard) => MomentCard,
  upTo: YearMonth,
  hasMore: boolean,
): ReadonlyArray<Month | Cards> => {
  const month = monthOf(day);
  if (!isRead(months, month, upTo, hasMore)) return months;
  const held = months.find((each) => each.month === month);
  const card = held?.cards.find((each) => each.day === day);
  const next = change(card ?? { day, photos: [], photoOrders: [], morePhotos: 0 });
  if (held === undefined)
    return [...months, { month, cards: [next] }].toSorted((a, b) => (a.month < b.month ? 1 : -1));
  const cards =
    card === undefined
      ? [...held.cards, next].toSorted((a, b) => (a.day < b.day ? 1 : -1))
      : held.cards.map((each) => (each === card ? next : each));
  return months.map((each) => (each === held ? { ...held, cards } : each));
};
