import type { RecordEvent } from "./events.ts";
import type { DayState, EmotionState, RecordWorld } from "./state.ts";

const setIn = <V>(map: ReadonlyMap<string, V>, key: string, value: V): ReadonlyMap<string, V> =>
  new Map([...map, [key, value]]);

const without = <V>(map: ReadonlyMap<string, V>, key: string): ReadonlyMap<string, V> =>
  new Map([...map].filter(([each]) => each !== key));

type DayField = "mood" | "line" | "diary" | "memo";

/** A day with one field set or taken away; a day with nothing left is no state. */
const withField = (
  world: RecordWorld,
  day: string,
  field: DayField,
  value: string | undefined,
): RecordWorld => {
  const old = world.days.get(day);
  const { [field]: _gone, ...rest } = old ?? { day };
  const next: DayState = { ...rest, day, ...(value === undefined ? {} : { [field]: value }) };
  const empty =
    next.mood === undefined &&
    next.line === undefined &&
    next.diary === undefined &&
    next.memo === undefined;
  return { ...world, days: empty ? without(world.days, day) : setIn(world.days, day, next) };
};

const withEmotion = (world: RecordWorld, emotion: EmotionState): RecordWorld => ({
  ...world,
  emotions: setIn(world.emotions, emotion.id, emotion),
});

/**
 * `evolveRecord(world, event)`: the rows after an event. An event on a row the world does not hold changes nothing: a
 * command loads every row it decides on.
 */
export const evolveRecord = (world: RecordWorld, event: RecordEvent): RecordWorld => {
  const id = event.subject.id;
  const emotion = world.emotions.get(id);
  switch (event.type) {
    case "record/MoodSet":
      return withField(world, event.data.day, "mood", event.data.emotionId);
    case "record/MoodCleared":
      return withField(world, event.data.day, "mood", undefined);
    case "record/LineSet":
      return withField(world, event.data.day, "line", event.data.text);
    case "record/LineCleared":
      return withField(world, event.data.day, "line", undefined);
    case "record/DiarySaved":
      return withField(world, event.data.day, "diary", event.data.text);
    case "record/DiaryCleared":
      return withField(world, event.data.day, "diary", undefined);
    case "record/MemoSaved":
      return withField(world, event.data.day, "memo", event.data.text);
    case "record/MemoCleared":
      return withField(world, event.data.day, "memo", undefined);
    case "record/EmotionAdded": {
      const { order } = event.data;
      // a person adds an emotion at the place after the last; one that lands on a taken place is a record from before
      // the emotions of #79 or #81 came, folded where they already stand: the one there and every one after it move one
      // place back, as `emotionsOf` places them after it
      const taken = [...world.emotions.values()].some((each) => each.order === order);
      const emotions = taken
        ? new Map(
            [...world.emotions].map(([key, each]) => [
              key,
              each.order >= order ? { ...each, order: each.order + 1 } : each,
            ]),
          )
        : world.emotions;
      return withEmotion(
        { ...world, emotions },
        { id, name: event.data.name, emoji: event.data.emoji, order, hidden: false, face: "emoji" },
      );
    }
    case "record/EmotionRevised":
      if (emotion === undefined) return world;
      return withEmotion(world, {
        ...emotion,
        ...(event.data.name === undefined ? {} : { name: event.data.name }),
        ...(event.data.emoji === undefined ? {} : { emoji: event.data.emoji, face: "emoji" }),
      });
    case "record/EmotionHidden":
      return emotion === undefined ? world : withEmotion(world, { ...emotion, hidden: true });
    case "record/EmotionShown":
      return emotion === undefined ? world : withEmotion(world, { ...emotion, hidden: false });
    case "record/EmotionDeleted":
      return emotion === undefined ? world : withEmotion(world, { ...emotion, deleted: true });
    case "record/EmotionsReordered": {
      let next = world;
      event.data.order.forEach((each, index) => {
        const held = next.emotions.get(each);
        if (held !== undefined) next = withEmotion(next, { ...held, order: index + 1 });
      });
      return next;
    }
    case "record/PhotoAttached":
      return {
        ...world,
        photos: setIn(world.photos, id, { id, day: event.data.day, order: event.data.order }),
      };
    case "record/PhotoRemoved":
      return { ...world, photos: without(world.photos, id) };
  }
};
