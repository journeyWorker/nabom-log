/**
 * The reads of the record, each with the writes still waiting on the device applied on top (`overlay.ts`). A read the
 * server cannot answer now shows what was last read (`stale`); the shell reads everything again after the server has
 * applied writes, and a write cancels a read in flight, so none of these needs a hook of its own for that.
 */
import {
  useIsFetching,
  useQuery,
  type QueryClient,
  type QueryKey,
  type UseQueryResult,
} from "@tanstack/react-query";
import { Duration } from "effect";
import { useMemo } from "react";
import {
  type DayState,
  type EmotionState,
  isReplacedBuiltin,
  type PhotoState,
} from "@nabom/domain";
import type { DaySummary } from "~/shared/api/index.ts";
import {
  call,
  callAll,
  daysGet,
  daysList,
  emotionsList,
  MONTH_FRESH,
  MONTH_GC,
  photosList,
  queryKeyOf,
  firstFailure,
  readFailureOf,
  type ReadFailure,
} from "~/shared/api/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import type { LocalDate, YearMonth } from "~/shared/lib/dates.ts";
import {
  type OutboxRow,
  usePendingPhotos,
  useReadOrder,
  useShownWrites,
} from "~/shared/outbox/index.ts";
import { applyPending, dayOfSummary, photosAfter, summariesAfter } from "./overlay.ts";
import { dayPhotosInput, EMOTIONS_INPUT, monthInput } from "./queries.ts";

export type ReadStatus = "pending" | "error" | "success";

export interface ReadState {
  readonly status: ReadStatus;
  /** Why a read failed (`readFailureOf`: no answer came, or the server answered with a failure); what was read before is what is shown, if anything. */
  readonly stale: ReadFailure | undefined;
  readonly refetch: () => void;
}

/** The status of reads that must all have an answer to show anything. */
const combine = (...reads: ReadonlyArray<UseQueryResult<unknown>>): ReadState => {
  const answered = reads.every((read) => read.data !== undefined);
  const failed = reads.some((read) => read.isError);
  return {
    status: answered ? "success" : failed ? "error" : "pending",
    stale: firstFailure(...reads.map(readFailureOf)),
    refetch: () => {
      for (const read of reads) void read.refetch();
    },
  };
};

/** The reads of the record a screen draws on, their keys by the collection each is of. */
interface RecordReads {
  readonly days?: QueryKey;
  readonly photos?: QueryKey;
  readonly emotions?: QueryKey;
}

const useOrderOf = (read: QueryKey | undefined): number =>
  useReadOrder(read === undefined ? [] : [read]);

/**
 * The writes to draw over the reads: those waiting to go, and those the server applied after the read of their own
 * collection was asked. A day read again has its writes, however long ago the emotions beside it were read: an old
 * text drawn over it would hide what another device wrote since.
 */
const useWrites = (reads: RecordReads): ReadonlyArray<OutboxRow> => {
  const shown = useShownWrites(useViewer().data?.id, Object.values(reads));
  const days = useOrderOf(reads.days);
  const photos = useOrderOf(reads.photos);
  const emotions = useOrderOf(reads.emotions);
  return useMemo(() => {
    const orders: Readonly<Record<string, number>> = { days, photos, emotions };
    return shown.filter(
      (row) =>
        !("appliedIn" in row) ||
        Number(row.appliedIn) > (orders[row.operation.split(".")[0] ?? ""] ?? 0),
    );
  }, [shown, days, photos, emotions]);
};

const EMOTIONS_KEY = queryKeyOf(emotionsList, EMOTIONS_INPUT);

/** The person's emotions as the server read them, before any waiting write. */
export const useEmotionList = () =>
  useQuery({
    queryKey: EMOTIONS_KEY,
    queryFn: ({ signal }) => callAll(emotionsList, EMOTIONS_INPUT, signal),
    placeholderData: (previous) => previous,
    select: (page) => page.items,
  });

/** Asks the server for the list again. Settles when that read is over, and at once with no connection. */
export const rereadEmotions = (client: QueryClient): Promise<void> =>
  client.refetchQueries({ queryKey: EMOTIONS_KEY });

export interface Emotions extends ReadState {
  /** The list in order, excluding built-in duplicates. Hidden and deleted entries stay for existing records. */
  readonly emotions: ReadonlyArray<EmotionState>;
  /** All identities remain readable for days that already have them. */
  readonly byId: ReadonlyMap<string, EmotionState>;
  /** A read of the list is on its way. */
  readonly fetching: boolean;
}

/** The emotion list with the writes waiting on the device applied. */
export const useEmotions = (): Emotions => {
  const read = useEmotionList();
  const writes = useWrites({ emotions: EMOTIONS_KEY });
  const { emotions, byId } = useMemo(() => {
    const emotions: Array<EmotionState> = [];
    if (read.data === undefined) return { emotions, byId: new Map<string, EmotionState>() };
    const byId = applyPending({ emotions: read.data }, writes).emotions;
    for (const emotion of byId.values()) {
      if (!isReplacedBuiltin(emotion, byId.values())) emotions.push(emotion);
    }
    emotions.sort((a, b) => a.order - b.order);
    return { emotions, byId };
  }, [read.data, writes]);
  return { emotions, byId, fetching: read.isFetching, ...combine(read) };
};

export interface MonthDays extends ReadState {
  /** The days of the month that hold something that is left, by day: mood, line and the length of the diary. */
  readonly days: ReadonlyMap<LocalDate, DaySummary>;
  /** The days of the month that have a photo on them. */
  readonly photoDays: ReadonlySet<LocalDate>;
}

/** What a calendar reads of a month: the days that hold something and the days that have a photo. */
export const useMonthDays = (
  month: YearMonth,
  options: { readonly enabled?: boolean } = {},
): MonthDays => {
  const input = monthInput(month);
  const enabled = options.enabled ?? true;
  const daysKey = queryKeyOf(daysList, input);
  const photosKey = queryKeyOf(photosList, input);
  const days = useQuery({
    queryKey: daysKey,
    queryFn: ({ signal }) => callAll(daysList, input, signal),
    placeholderData: (previous) => previous,
    select: (page) => page.items,
    enabled,
    gcTime: Duration.toMillis(MONTH_GC),
    staleTime: Duration.toMillis(MONTH_FRESH),
  });
  const photos = useQuery({
    queryKey: photosKey,
    queryFn: ({ signal }) => callAll(photosList, input, signal),
    placeholderData: (previous) => previous,
    select: (page) => page.items,
    enabled,
    gcTime: Duration.toMillis(MONTH_GC),
    staleTime: Duration.toMillis(MONTH_FRESH),
  });
  const emotions = useEmotionList();
  const writes = useWrites({ days: daysKey, photos: photosKey, emotions: EMOTIONS_KEY });
  const shown = useMemo(() => {
    if (days.data === undefined || photos.data === undefined)
      return { days: new Map<LocalDate, never>(), photoDays: new Set<LocalDate>() };
    const held = {
      emotions: emotions.data,
      days: days.data.map(dayOfSummary),
      photos: photos.data,
    };
    const inMonth = (day: LocalDate): boolean => day.startsWith(month);
    return {
      days: new Map(
        summariesAfter(held, writes)
          .filter((summary) => inMonth(summary.day))
          .map((summary) => [summary.day, summary]),
      ),
      photoDays: new Set(
        photosAfter(held, writes)
          .filter((photo) => inMonth(photo.day))
          .map((photo) => photo.day),
      ),
    };
  }, [days.data, photos.data, emotions.data, writes, month]);
  return { ...shown, ...combine(days, photos) };
};

export interface DayRecordRead extends ReadState {
  /** What the day holds that is left: `{ day }` when nothing is. */
  readonly record: DayState;
  /** The server has answered for the day, or refused to, since this page was opened: what is shown is not only what an earlier visit left on the device. */
  readonly heard: boolean;
}

/** The server is being asked for the day now. */
export const useDayAsked = (day: LocalDate): boolean =>
  useIsFetching({ queryKey: [daysGet.name, day], exact: true }) > 0;

/** One day whole, with its diary, and the writes waiting on the device applied. */
export const useDayRecord = (
  day: LocalDate,
  options: { readonly fresh?: boolean } = {},
): DayRecordRead => {
  const dayKey = [daysGet.name, day];
  const read = useQuery({
    queryKey: dayKey,
    queryFn: ({ signal }) => call(daysGet, { id: day }, signal),
    placeholderData: (previous) => (previous?.day === day ? previous : undefined),
    /* a screen that begins from the day (the look back) asks the server whatever was restored with the app a moment ago: a copy inside the stale time is not read again by itself, and `heard` would never come */
    refetchOnMount: options.fresh === true ? "always" : true,
  });
  const emotions = useEmotionList();
  const writes = useWrites({ days: dayKey, emotions: EMOTIONS_KEY });
  const record = useMemo(() => {
    const held = read.data === undefined ? [] : [read.data];
    return applyPending({ emotions: emotions.data, days: held }, writes).days.get(day) ?? { day };
  }, [read.data, emotions.data, writes, day]);
  /* what was restored with the app is older than this page: it is not an answer of the server for this visit (`heard`),
     which is one this page asked for (the order of the reads, not a clock: the device's can be put back) */
  const asked = useReadOrder([dayKey]);
  return {
    record,
    heard: asked > 0 || read.isError,
    ...combine(read),
  };
};

/** A photo on a day: its place, and whether its files are still on this device (the tile that draws it reads them). */
export interface DayPhoto extends PhotoState {
  readonly waiting?: true;
}

export interface DayPhotos extends ReadState {
  readonly photos: ReadonlyArray<DayPhoto>;
  /** This day's own read has answered: until then where a picked photo stands among the day's is not known. */
  readonly known: boolean;
}

/** The photos on one day in the order they were put there, the ones still waiting to go included. */
export const useDayPhotos = (day: LocalDate): DayPhotos => {
  const input = dayPhotosInput(day);
  const photosKey = queryKeyOf(photosList, input);
  const read = useQuery({
    queryKey: photosKey,
    queryFn: ({ signal }) => callAll(photosList, input, signal),
    placeholderData: (previous) => previous,
    select: (page) => page.items,
  });
  const writes = useWrites({ photos: photosKey });
  const waiting = usePendingPhotos(useViewer().data?.id);
  const photos = useMemo(() => {
    const files = new Set(waiting.map((photo) => photo.id));
    return photosAfter({ photos: read.data }, writes)
      .filter((photo) => photo.day === day)
      .map((photo): DayPhoto => {
        return files.has(photo.id) ? { ...photo, waiting: true } : photo;
      });
  }, [read.data, writes, waiting, day]);
  return { photos, known: read.data !== undefined && !read.isPlaceholderData, ...combine(read) };
};
