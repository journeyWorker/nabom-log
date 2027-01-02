/**
 * The mock's state as `localStorage` keeps it. The plugins added after the first states were kept may be missing
 * (`store.ts` gives them their empty rows), and JSON has no key for a value that was `undefined`.
 */
import { FeedbackReport, Import, Invite, TokenMode } from "@nabom/contract";
import {
  DayState,
  EmotionState,
  FeedbackContext,
  ListOrderState,
  OverrideState,
  PhotoState,
  PlanItemState,
  RestRow,
  RoutineState,
  SeriesState,
  StickerState,
} from "@nabom/domain";
import { Result, Schema } from "effect";

const rows = <Row extends Schema.Top>(row: Row) => Schema.mutable(Schema.Array(row));

const counts = rows(Schema.Struct({ reason: Schema.String, count: Schema.Finite }));

const ExportRow = Schema.Struct({
  id: Schema.String,
  state: Schema.Literals(["pending", "ready", "failed"]),
  createdAt: Schema.Finite,
  readyAt: Schema.Finite,
  reason: Schema.optionalKey(Schema.String),
});

const ImportRow = Schema.Struct({
  id: Schema.String,
  state: Import.fields.state,
  planDigest: Schema.String,
  bundleOwner: Schema.String,
  exportedAt: Schema.String,
  range: Schema.optionalKey(Schema.Struct({ from: Schema.String, to: Schema.String })),
  adds: Import.fields.adds,
  alreadyThere: Schema.Finite,
  notEntered: counts,
  chunks: Schema.Finite,
  expiresAt: Schema.Finite,
  startedAt: Schema.optionalKey(Schema.Finite),
  today: Schema.optionalKey(Schema.String),
  applied: Schema.optionalKey(
    Schema.Struct({ added: Schema.Finite, alreadyThere: Schema.Finite, notEntered: counts }),
  ),
  reason: Schema.optionalKey(Schema.String),
});

const TokenRow = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  mode: TokenMode,
  prefix: Schema.String,
  createdAt: Schema.Finite,
  expiresAt: Schema.Finite,
  lastUsedOn: Schema.optionalKey(Schema.String),
});

const LoginRow = Schema.Struct({
  id: Schema.String,
  userAgent: Schema.String,
  createdAt: Schema.Finite,
  lastUsedAt: Schema.Finite,
});

const FeedbackRow = Schema.Struct({
  owner: Schema.String,
  report: FeedbackReport,
  text: Schema.String,
  context: FeedbackContext,
  issue: Schema.optionalKey(Schema.Literals(["open", "closed"])),
});

const Weather = Schema.Struct({
  homeRegion: Schema.optionalKey(Schema.String),
  dayStart: Schema.optionalKey(Schema.Finite),
  devices: rows(
    Schema.Struct({
      id: Schema.String,
      endpoint: Schema.String,
      login: Schema.optionalKey(Schema.String),
    }),
  ),
  dismissed: rows(Schema.String),
});

const Applied = Schema.Struct({
  operation: Schema.String,
  input: Schema.String,
  data: Schema.Unknown,
  scopes: Schema.Array(Schema.String),
});

const KeptState = Schema.Struct({
  session: Schema.Literals(["none", "user", "operator"]),
  items: rows(PlanItemState),
  series: rows(SeriesState),
  overrides: rows(OverrideState),
  orders: Schema.optionalKey(rows(ListOrderState)),
  invites: rows(Invite),
  routine: Schema.Struct({
    routines: rows(RoutineState),
    rests: rows(RestRow),
    stickers: rows(StickerState),
  }),
  record: Schema.Struct({
    emotions: rows(EmotionState),
    days: rows(DayState),
    photos: rows(PhotoState),
    uploads: rows(Schema.String),
  }),
  data: Schema.optionalKey(Schema.Struct({ exports: rows(ExportRow), imports: rows(ImportRow) })),
  account: Schema.optionalKey(
    Schema.Struct({ tokens: rows(TokenRow), logins: Schema.optionalKey(rows(LoginRow)) }),
  ),
  feedback: rows(FeedbackRow),
  weather: Schema.optionalKey(Weather),
  head: Schema.Finite,
  applied: Schema.Record(Schema.String, Applied),
});

const parseJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown));
/* the shape only: what the rows may say was checked when they were written */
const shapeOf = Schema.decodeUnknownResult(KeptState, { disableChecks: true });
const isKeptState = (value: unknown): value is typeof KeptState.Type =>
  Result.isSuccess(shapeOf(value));

/**
 * The kept text as a state: what was parsed and not a decoded copy, since decoding keeps no order of keys and the id of
 * an event is a hash of its text.
 */
export const readKeptState = (text: string): typeof KeptState.Type => {
  const value = parseJson(text);
  if (!isKeptState(value))
    throw new Error("the state the mock kept has another shape: clear the data of this site");
  return value;
};
