import type {
  DayState,
  MoodCount,
  OccurrenceFact,
  OverrideState,
  PhotoState,
  PlanItemState,
  RestRow,
  RoutineState,
  StickerState,
} from "@nabom/domain";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

/** The facts of one month the plan's numbers are made from, as the stores of the plugins hold them. */
export interface PlanFacts {
  readonly items: ReadonlyArray<PlanItemState>;
  readonly occurrences: ReadonlyArray<OccurrenceFact>;
  readonly overrides: ReadonlyArray<OverrideState>;
  readonly stickers: ReadonlyArray<StickerState>;
}

export interface RoutineFacts {
  readonly routines: ReadonlyArray<RoutineState>;
  readonly rests: ReadonlyArray<RestRow>;
}

/** The blocks of a month `insight` reads besides the plan's facts, which are always read. */
export interface Wants {
  readonly routines: boolean;
  readonly moods: boolean;
  readonly photos: boolean;
  readonly moments: boolean;
}

/** What one month holds: the plan's facts always, and a block only when it was wanted. */
export interface MonthFacts {
  readonly month: string;
  readonly plan: PlanFacts;
  /** For each emotion the days of the month it was the day's mood, counted by the store. */
  readonly moodCounts: ReadonlyArray<MoodCount>;
  /** The latest photos of the month, at most `CARD_PHOTOS`. */
  readonly latestPhotos: ReadonlyArray<PhotoState>;
  /** What a day holds and the photos on days, for the days of the month. */
  readonly moments: {
    readonly days: ReadonlyArray<DayState>;
    readonly photos: ReadonlyArray<PhotoState>;
  };
}

/** The facts of the months asked for, in the order asked, and the facts of the person the blocks share. */
export interface InsightFacts {
  readonly months: ReadonlyArray<MonthFacts>;
  /** Every routine of the person (the archived ones too) and every day off. */
  readonly routines: RoutineFacts;
  /** The ids of the person's emotions, first to last. */
  readonly emotionOrder: ReadonlyArray<string>;
}

export interface InsightReaderShape {
  /**
   * The facts of `months` for the blocks in `wants`, read in one round trip to the store however many months and blocks
   * there are. What a block was not wanted for is empty.
   */
  readonly read: (
    owner: string,
    months: ReadonlyArray<string>,
    wants: Wants,
  ) => Effect.Effect<InsightFacts, StoreFailed>;
  /** The months (`YYYY-MM`, bounds included) that have a day with a photo or a diary that is not blanks, the latest first. */
  readonly monthsWithMoments: (
    owner: string,
    bounds: { readonly from?: string; readonly to?: string },
  ) => Effect.Effect<ReadonlyArray<string>, StoreFailed>;
}

/** Needed by `insight`: the stores of the plugins it counts, read and never written. */
export class InsightReader extends Context.Service<InsightReader, InsightReaderShape>()(
  "@nabom/application/ports/insight-reader/InsightReader",
) {}
