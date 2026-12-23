/**
 * The `record` plugin as the mock server runs it: the server's own rules. A write is a `RecordCommand` that
 * `@nabom/domain`'s `decideRecord` accepts or refuses, its events are folded by `evolveRecord` and name the ranges of
 * the calendar they touch (`recordEventScopes`); the answers are the rows the contract's Schemas describe.
 */
import {
  EmotionConflict,
  EmotionNotFound,
  failureParts,
  ORDER_REFUSAL_MESSAGES,
  parseQuery,
  PhotoConflict,
  PhotoNotFound,
  RecordSpec,
  type FailureParts,
  type QueryRequest,
} from "@nabom/contract";
import {
  decideRecord,
  evolveRecord,
  PHOTO_ORDER_AHEAD_MS,
  recordEventScopes,
  spanDays,
  summaryOfDay,
  todayIn,
  type RecordCommand,
  type RecordRefusal,
  type RecordWorld,
} from "@nabom/domain";
import { Result } from "effect";
import type { Implementation, Outcome } from "../outcome.ts";
import { listOf } from "../query.ts";
import { Failed } from "../schedule.ts";
import type { MockState } from "../types.ts";

const dayRegistry = RecordSpec.collections.days.query;
const emotionRegistry = RecordSpec.collections.emotions.query;
const photoRegistry = RecordSpec.collections.photos.query;

const parsed = (registry: Parameters<typeof parseQuery>[0], input: QueryRequest) => {
  const result = parseQuery(registry, input);
  if (Result.isFailure(result)) throw new Failed(failureParts(result.failure));
  return result.success;
};

/** Why a command is refused, as the failure the server answers (`packages/application/src/record/refusals.ts`). */
const refusalParts = (reason: RecordRefusal, subject: string, field: string): FailureParts => {
  switch (reason) {
    case "future-day":
      return {
        code: "INPUT_INVALID",
        message: "that day has not come: only a day that is here or gone has a record",
        field,
      };
    case "emotion-missing":
      return failureParts(new EmotionNotFound({ message: `you have no emotion ${subject}` }));
    case "emotion-hidden":
      return failureParts(
        new EmotionConflict({ message: "the emotion is hidden: show it again to choose it" }),
      );
    case "emotion-exists":
      return failureParts(
        new EmotionConflict({ message: `an emotion ${subject} is already written` }),
      );
    case "emotion-builtin":
      return failureParts(
        new EmotionConflict({
          message: "an emotion the app gives is not deleted: hide it to take it out of the choice",
        }),
      );
    case "blank-name":
      return {
        code: "INPUT_INVALID",
        message: "the name is blank: write one to eight characters",
        field: "/name",
      };
    case "nothing-to-change":
      return { code: "INPUT_INVALID", message: "give a new name or a new emoji", field: "/name" };
    case "order-repeats":
    case "order-too-long":
      return { code: "INPUT_INVALID", message: ORDER_REFUSAL_MESSAGES[reason], field: "/order" };
    case "photo-missing":
      return failureParts(new PhotoNotFound({ message: `you have uploaded no photo ${subject}` }));
    case "photo-elsewhere":
      return failureParts(
        new PhotoConflict({ message: "the photo is on another day: take it off that day first" }),
      );
  }
};

const worldOf = (state: MockState): RecordWorld => ({
  emotions: new Map(state.record.emotions.map((emotion) => [emotion.id, emotion])),
  days: new Map(state.record.days.map((day) => [day.day, day])),
  photos: new Map(state.record.photos.map((photo) => [photo.id, photo])),
  uploads: new Set(state.record.uploads),
});

/** The zones of the world span UTC-12 to UTC+14: a clock more than a day from the server's is wrong (ADR 0005). */
const checkToday = (today: string): void => {
  if (Math.abs(spanDays(todayIn("UTC", Date.now()), today)) > 1)
    throw new Failed({
      code: "INPUT_INVALID",
      message: "today is more than a day from the server's day: check the clock of the device",
      field: "/today",
      hint: "set the date and time of the device to automatic and send again",
    });
};

interface Written {
  readonly world: RecordWorld;
  readonly scopes: ReadonlyArray<string>;
}

/** One command: the rule decides, the events are folded over the rows, the rows are kept; the ranges they touch. */
const run = (state: MockState, command: RecordCommand, subject: string, field: string): Written => {
  checkToday(command.today);
  const before = worldOf(state);
  const decision = decideRecord(before, command);
  if (decision.refused) throw new Failed(refusalParts(decision.refusal, subject, field));
  let world = before;
  const scopes = new Set<string>();
  for (const event of decision.events) {
    world = evolveRecord(world, event);
    for (const scope of recordEventScopes(event)) scopes.add(scope);
  }
  state.record.emotions = [...world.emotions.values()];
  state.record.days = [...world.days.values()];
  state.record.photos = [...world.photos.values()];
  state.head += decision.events.length;
  return { world, scopes: [...scopes].sort() };
};

const impl =
  <Input>(fn: (state: MockState, input: Input) => Outcome): Implementation =>
  (state, input) =>
    fn(state, input);

const dayAnswer = ({ world, scopes }: Written, day: string): Outcome => ({
  data: world.days.get(day) ?? { day },
  scopes,
});

const emotionAnswer = ({ world, scopes }: Written, id: string): Outcome => {
  const emotion = world.emotions.get(id);
  if (emotion === undefined) throw new Error(`the write left no emotion ${id}`);
  return { data: emotion, scopes };
};

interface DayWrite {
  readonly id: string;
  readonly today: string;
}

export const recordImplementations: Readonly<Record<string, Implementation>> = {
  "days.list": impl((state, input: QueryRequest) => {
    const page = listOf(
      state.record.days,
      (day) => ({ id: day.day, day: day.day }),
      parsed(dayRegistry, input),
    );
    return { data: { ...page, items: page.items.map(summaryOfDay) } };
  }),
  "days.get": impl((state, input: { readonly id: string }) => ({
    data: state.record.days.find((day) => day.day === input.id) ?? { day: input.id },
  })),
  "days.mood": impl((state, input: DayWrite & { readonly emotionId: string }) =>
    dayAnswer(
      run(
        state,
        { kind: "set-mood", day: input.id, emotionId: input.emotionId, today: input.today },
        input.emotionId,
        "/id",
      ),
      input.id,
    ),
  ),
  "days.clear-mood": impl((state, input: DayWrite) =>
    dayAnswer(
      run(state, { kind: "clear-mood", day: input.id, today: input.today }, input.id, "/id"),
      input.id,
    ),
  ),
  "days.line": impl((state, input: DayWrite & { readonly text: string }) =>
    dayAnswer(
      run(
        state,
        { kind: "set-line", day: input.id, text: input.text, today: input.today },
        input.id,
        "/id",
      ),
      input.id,
    ),
  ),
  "days.diary": impl((state, input: DayWrite & { readonly text: string }) =>
    dayAnswer(
      run(
        state,
        { kind: "save-diary", day: input.id, text: input.text, today: input.today },
        input.id,
        "/id",
      ),
      input.id,
    ),
  ),
  "days.memo": impl((state, input: DayWrite & { readonly text: string }) =>
    dayAnswer(
      run(
        state,
        { kind: "save-memo", day: input.id, text: input.text, today: input.today },
        input.id,
        "/id",
      ),
      input.id,
    ),
  ),

  "emotions.list": impl((state, input: QueryRequest) => ({
    data: listOf(
      state.record.emotions,
      (emotion) => ({ id: emotion.id, order: emotion.order }),
      parsed(emotionRegistry, input),
    ),
  })),
  "emotions.create": impl(
    (
      state,
      input: {
        readonly id: string;
        readonly name: string;
        readonly emoji: string;
        readonly today: string;
      },
    ) =>
      emotionAnswer(
        run(
          state,
          {
            kind: "add-emotion",
            id: input.id,
            name: input.name,
            emoji: input.emoji,
            today: input.today,
          },
          input.id,
          "/id",
        ),
        input.id,
      ),
  ),
  "emotions.update": impl(
    (
      state,
      input: {
        readonly id: string;
        readonly name?: string;
        readonly emoji?: string;
        readonly today: string;
      },
    ) =>
      emotionAnswer(
        run(
          state,
          {
            kind: "revise-emotion",
            id: input.id,
            ...(input.name === undefined ? {} : { name: input.name }),
            ...(input.emoji === undefined ? {} : { emoji: input.emoji }),
            today: input.today,
          },
          input.id,
          "/id",
        ),
        input.id,
      ),
  ),
  "emotions.hide": impl((state, input: DayWrite) =>
    emotionAnswer(
      run(state, { kind: "hide-emotion", id: input.id, today: input.today }, input.id, "/id"),
      input.id,
    ),
  ),
  "emotions.show": impl((state, input: DayWrite) =>
    emotionAnswer(
      run(state, { kind: "show-emotion", id: input.id, today: input.today }, input.id, "/id"),
      input.id,
    ),
  ),
  "emotions.delete": impl((state, input: DayWrite) =>
    emotionAnswer(
      run(state, { kind: "delete-emotion", id: input.id, today: input.today }, input.id, "/id"),
      input.id,
    ),
  ),
  "emotions.reorder": impl(
    (state, input: { readonly order: ReadonlyArray<string>; readonly today: string }) => {
      const written = run(
        state,
        { kind: "reorder-emotions", order: input.order, today: input.today },
        "order",
        "/order",
      );
      const order = [...written.world.emotions.values()]
        .toSorted((a, b) => a.order - b.order)
        .map((each) => each.id);
      return { data: { order }, scopes: written.scopes };
    },
  ),

  "photos.list": impl((state, input: QueryRequest) => ({
    data: listOf(
      state.record.photos,
      (photo) => ({ id: photo.id, day: photo.day }),
      parsed(photoRegistry, input),
    ),
  })),
  "photos.attach": impl(
    (state, input: DayWrite & { readonly day: string; readonly order?: number }) => {
      const placed = input.order !== undefined && input.order <= Date.now() + PHOTO_ORDER_AHEAD_MS;
      const written = run(
        state,
        {
          kind: "attach-photo",
          id: input.id,
          day: input.day,
          today: input.today,
          ...(placed ? { order: input.order } : {}),
        },
        input.id,
        "/day",
      );
      const photo = written.world.photos.get(input.id);
      if (photo === undefined) throw new Error(`the write left no photo ${input.id}`);
      return { data: photo, scopes: written.scopes };
    },
  ),
  "photos.detach": impl((state, input: DayWrite) => ({
    data: { id: input.id },
    scopes: run(state, { kind: "detach-photo", id: input.id, today: input.today }, input.id, "/id")
      .scopes,
  })),
};
