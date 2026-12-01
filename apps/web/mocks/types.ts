/** The mock server's state: the rows the schedule's rules (`@nabom/domain`) decide on, and what the other plugins hold. */
import type { Invite } from "@nabom/contract";
import type { ListOrderState, OverrideState, PlanItemState, SeriesState } from "@nabom/domain";
import type { DataMock } from "./data/state.ts";
import type { FeedbackMockRow } from "./feedback/state.ts";
import type { AccountMock } from "./account/state.ts";
import type { RecordMock } from "./record/state.ts";
import type { RoutineMock } from "./routine/state.ts";
import type { WeatherMock } from "./weather/state.ts";

/** What a write answered, kept by its `Idempotency-Key`: the same key and the same input get the same answer. */
export interface Applied {
  readonly operation: string;
  readonly input: string;
  readonly data: unknown;
  readonly scopes: ReadonlyArray<string>;
}

export interface MockState {
  session: "none" | "user" | "operator";
  items: PlanItemState[];
  series: SeriesState[];
  overrides: OverrideState[];
  /** The orders of the lists (D100). */
  orders: ListOrderState[];
  invites: Invite[];
  routine: RoutineMock;
  record: RecordMock;
  data: DataMock;
  account: AccountMock;
  feedback: FeedbackMockRow[];
  weather: WeatherMock;
  /** The end of the journal: one for each event a write made. */
  head: number;
  applied: Record<string, Applied>;
}
