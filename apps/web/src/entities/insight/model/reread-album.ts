/**
 * The album read behind (decisions D40): once the server has applied writes of photos, days or emotions, the reads the
 * album is drawn from that no screen holds are read again at once, so a visit finds the new answer. Until they have
 * landed the writes are kept here, to be laid over what a visit begins with.
 */
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { byPlace, momentCards, type MomentCard } from "@nabom/domain";
import { Effect, Option, Schema } from "effect";
import { insightsList, type Insight } from "~/shared/api/index.ts";
import { monthOf, todayOf, type YearMonth } from "~/shared/lib/dates.ts";
import {
  appliedRows,
  onAppliedChange,
  readOrder,
  readOutdated,
  type AppliedRow,
} from "~/shared/outbox/index.ts";
import { forkBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { momentsQuery, monthQuery, PAGE_BLOCKS, type Include } from "./queries.ts";
import { withCard } from "./with-card.ts";

const ALBUM: Readonly<Record<string, true>> = { photos: true, days: true, emotions: true };
const collectionOf = (row: AppliedRow): string => row.operation.split(".")[0] ?? "";

/* the album's writes the server applied that a read on the device may lack, in the order it applied them */
let kept: ReadonlyArray<AppliedRow> = [];

const keep = (rows: ReadonlyArray<AppliedRow>): void => {
  const held = new Set(kept.map((row) => row.appliedIn));
  const fresh = rows.filter(
    (row) => Object.hasOwn(ALBUM, collectionOf(row)) && !held.has(row.appliedIn),
  );
  if (fresh.length > 0)
    kept = [...kept, ...fresh].toSorted((one, other) => one.appliedIn - other.appliedIn);
};
/* every write is heard of as it is kept: one the sync lets go of before anything is read behind is here all the same */
onAppliedChange((change) => keep(change.kept));

/**
 * The album's writes the read `queryKey` holds does not have: none known when this page did not ask that read (one
 * brought back from the device), or nothing is known of what made it old.
 */
export const unseenWrites = (
  client: QueryClient,
  queryKey: QueryKey,
): ReadonlyArray<AppliedRow> | undefined => {
  const read = client.getQueryCache().find({ queryKey, exact: true });
  const order = read === undefined ? 0 : readOrder(read);
  if (order === 0) return undefined;
  keep(appliedRows());
  const unseen = kept.filter((row) => row.appliedIn > order);
  return unseen.length === 0 ? undefined : unseen;
};

/** What the writes of a day and of a photo say, as the web wrote them (`operations-record.ts`). */
const Written = Schema.Struct({
  id: Schema.String,
  day: Schema.optional(Schema.String),
  text: Schema.optional(Schema.String),
  emotionId: Schema.optional(Schema.String),
  order: Schema.optional(Schema.Finite),
});
const decodeWritten = Schema.decodeUnknownOption(Written);
/* none when the device's copy of the write cannot be read: what it changed has to be read from the server */
const inputOf = (row: AppliedRow): typeof Written.Type | undefined =>
  Option.getOrUndefined(decodeWritten(row.input));

/** The card after a write of its day's words or face; none when the card cannot be told from what is held. */
const written = (
  card: MomentCard,
  row: AppliedRow,
  input: typeof Written.Type,
): MomentCard | undefined => {
  const { text = "", emotionId } = input;
  if (row.operation === "days.mood" && emotionId !== undefined) return { ...card, mood: emotionId };
  if (row.operation === "days.clear-mood") {
    const { mood: _, ...rest } = card;
    return rest;
  }
  if (row.operation === "days.line") {
    if (card.diaryLines !== undefined) return card;
    const { line: _, ...rest } = card;
    return text === "" ? rest : { ...rest, line: text };
  }
  /* the server's own rule for the lines a card shows of a diary */
  const diaryLines = momentCards([{ day: card.day, diary: text }], [])[0]?.diaryLines;
  // an emptied diary leaves no card, or one that shows the day's line, which the card does not hold
  if (diaryLines === undefined) return card.diaryLines === undefined ? card : undefined;
  const { line: _, ...rest } = card;
  return { ...rest, diaryLines };
};

/** The card with a photo the server has put on its day: where it was picked, or after the others when the write says no place, as the server does. */
const withPhoto = (card: MomentCard, id: string, order: number | undefined): MomentCard => {
  const photos = card.photos
    .map((photo, at) => ({ id: photo, order: card.photoOrders[at] ?? 0 }))
    .concat({ id, order: order ?? Math.max(0, ...card.photoOrders) + 1 })
    .toSorted(byPlace);
  return {
    ...card,
    photos: photos.map((photo) => photo.id),
    photoOrders: photos.map((photo) => photo.order),
  };
};

interface Cards {
  readonly month: YearMonth;
  readonly cards: ReadonlyArray<MomentCard>;
}

/**
 * The months with `writes` laid over their cards, when they change the words and the face of cards that stay, or put
 * photos on a day with fewer than three: the server has those, so they are on the card at once. None when they change
 * more (a photo taken off, one put on a day of three or more, a card of words that comes or goes): that has to be read.
 */
export const cardsWith = (
  months: ReadonlyArray<Cards>,
  writes: ReadonlyArray<AppliedRow>,
  upTo: YearMonth,
  hasMore: boolean,
): ReadonlyArray<Cards> | undefined => {
  let laid = months;
  for (const row of writes) {
    if (collectionOf(row) === "emotions") continue;
    if (row.operation === "photos.attach") {
      const input = inputOf(row);
      if (input?.day === undefined) return undefined;
      const { id, day, order } = input;
      const card = laid.flatMap((each) => each.cards).find((each) => each.day === day);
      if (card?.photos.includes(id) === true) continue;
      // a card of three counts the rest without naming them: whether this one is among them already cannot be told
      if (card !== undefined && card.photos.length >= 3) return undefined;
      const put = (to: MomentCard): MomentCard => withPhoto(to, id, order);
      laid = withCard(laid, day, put, upTo, hasMore);
      continue;
    }
    if (collectionOf(row) !== "days") return undefined;
    // a memo is on no card
    if (row.operation === "days.memo") continue;
    const input = inputOf(row);
    if (input === undefined) return undefined;
    const { id: day, text = "" } = input;
    const month = monthOf(day);
    const oldest = laid.at(-1)?.month;
    // a day after the list's head, or in a month not read yet, is not drawn from what is held
    if (month > upTo || (hasMore && oldest !== undefined && month < oldest)) continue;
    const card = laid.flatMap((each) => each.cards).find((each) => each.day === day);
    if (card === undefined) {
      if (row.operation === "days.diary" && text.trim() !== "") return undefined;
      continue;
    }
    const next = written(card, row, input);
    if (next === undefined) return undefined;
    laid = laid.map((each) =>
      each.month === month
        ? { ...each, cards: each.cards.map((one) => (one.day === day ? next : one)) }
        : each,
    );
  }
  return laid;
};

/**
 * Whether `writes` leave a month's insight as it is held. The top mood is counted by the server, so it is not made up
 * here: a face chosen in the month has to be read.
 */
export const insightStands = (
  insight: Insight | undefined,
  writes: ReadonlyArray<AppliedRow>,
  month: YearMonth,
  include: ReadonlyArray<Include>,
): boolean =>
  writes.every((row) => {
    if (
      collectionOf(row) === "emotions" ||
      row.operation === "days.line" ||
      row.operation === "days.memo"
    )
      return true;
    const input = inputOf(row);
    if (input === undefined) return false;
    const { id, day, text = "" } = input;
    if (row.operation === "photos.attach") return day === undefined || monthOf(day) !== month;
    // a photo taken off says no day
    if (collectionOf(row) === "photos") return false;
    if (monthOf(id) !== month) return true;
    if (row.operation !== "days.diary") return !include.includes("moods");
    if (!include.includes("moments")) return true;
    // a diary with words in a month that already kept something changes nothing of whether it has a page
    return (
      text.trim() !== "" &&
      (insight?.topMood !== undefined ||
        (insight?.photos?.length ?? 0) > 0 ||
        (insight?.moments?.length ?? 0) > 0)
    );
  });

/* the month the album showed last */
let drawn: YearMonth | undefined;
export const noteAlbumMonth = (month: YearMonth): void => {
  drawn = month;
};

/* the newest write there was when a read was last asked again from here */
const askedFor = new WeakMap<object, number>();

/** Lets go of the writes every month read on the device has. */
const prune = (client: QueryClient): void => {
  const orders = client
    .getQueryCache()
    .findAll({ queryKey: [insightsList.name] })
    .flatMap((read) => (readOrder(read) > 0 ? [readOrder(read)] : []));
  const oldest = Math.min(...orders);
  kept = kept.filter((row) => row.appliedIn > oldest);
};

/**
 * Reads again what the album shows that is out of date and on no screen: the month its tab opens on, and when it last
 * showed an earlier month, that month's cards and its folder. A read nobody made before is left for its screen.
 */
export const rereadAlbum = (client: QueryClient): void => {
  keep(appliedRows());
  const newest = kept.at(-1)?.appliedIn ?? 0;
  const again = (queryKey: QueryKey, ask: () => Promise<unknown>): Effect.Effect<void> =>
    Effect.gen(function* () {
      const read = client.getQueryCache().find({ queryKey, exact: true });
      if (read?.state.data === undefined || read.isActive() || !readOutdated(read)) return;
      // one on its way that was asked before the newest write cannot have it
      if (read.state.fetchStatus !== "idle" && (askedFor.get(read) ?? 0) < newest)
        yield* tryPromise(() => client.cancelQueries({ queryKey, exact: true })).pipe(
          // failure-policy: cancellation failure does not block the fresh read below
          Effect.ignore({ log: "Warn", message: "reread-album cancelQueries failed" }),
        );
      askedFor.set(read, newest);
      // failure-policy: a read that fails keeps the old answer and stays out of date, and the next visit asks
      yield* tryPromise(ask).pipe(
        Effect.ignore({ log: "Warn", message: "reread-album refetch failed" }),
      );
    });
  const today = todayOf();
  const thisMonth = monthOf(today);
  const past = drawn !== undefined && drawn < thisMonth ? drawn : undefined;
  const reads: Array<Effect.Effect<void>> = [thisMonth, ...(past === undefined ? [] : [past])].map(
    (month) => {
      const options = momentsQuery(today, month);
      return again(options.queryKey, () => client.infiniteQuery({ ...options, staleTime: 0 }));
    },
  );
  if (past !== undefined) {
    const options = monthQuery(past, today, PAGE_BLOCKS);
    reads.push(again(options.queryKey, () => client.query({ ...options, staleTime: 0 })));
  }
  forkBrowser(
    Effect.all(reads, { concurrency: "unbounded" }).pipe(
      Effect.andThen(Effect.sync(() => prune(client))),
    ),
  );
};
