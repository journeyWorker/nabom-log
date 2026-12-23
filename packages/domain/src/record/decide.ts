import { compareDays } from "../calendar.ts";
import { arrange, orderRefusal } from "../list-order.ts";
import type { RecordEvent } from "./events.ts";
import {
  DEFAULT_EMOTION_MAP,
  isReplacedBuiltin,
  type EmotionState,
  type RecordWorld,
} from "./state.ts";

/** Why a command is refused. The use case turns each into the failure of its operation. */
export const RECORD_REFUSALS = [
  "future-day",
  "emotion-missing",
  "emotion-hidden",
  "emotion-exists",
  "emotion-builtin",
  "blank-name",
  "nothing-to-change",
  "order-repeats",
  "order-too-long",
  "photo-missing",
  "photo-elsewhere",
] as const;
export type RecordRefusal = (typeof RECORD_REFUSALS)[number];

export type RecordDecision =
  | { readonly refused: false; readonly events: ReadonlyArray<RecordEvent> }
  | { readonly refused: true; readonly refusal: RecordRefusal };

export type RecordCommand =
  | {
      readonly kind: "set-mood";
      readonly day: string;
      readonly emotionId: string;
      readonly today: string;
    }
  | { readonly kind: "clear-mood"; readonly day: string; readonly today: string }
  | {
      readonly kind: "set-line";
      readonly day: string;
      readonly text: string;
      readonly today: string;
    }
  | {
      readonly kind: "save-diary";
      readonly day: string;
      readonly text: string;
      readonly today: string;
    }
  | {
      readonly kind: "save-memo";
      readonly day: string;
      readonly text: string;
      readonly today: string;
    }
  | {
      readonly kind: "add-emotion";
      readonly id: string;
      readonly name: string;
      readonly emoji: string;
      readonly today: string;
    }
  | {
      readonly kind: "revise-emotion";
      readonly id: string;
      readonly name?: string;
      readonly emoji?: string;
      readonly today: string;
    }
  | { readonly kind: "hide-emotion"; readonly id: string; readonly today: string }
  | { readonly kind: "show-emotion"; readonly id: string; readonly today: string }
  | { readonly kind: "delete-emotion"; readonly id: string; readonly today: string }
  | {
      readonly kind: "reorder-emotions";
      readonly order: ReadonlyArray<string>;
      readonly today: string;
    }
  | {
      readonly kind: "attach-photo";
      readonly id: string;
      readonly day: string;
      readonly today: string;
      /** Where the device that picked it puts it on the day; none: after what is there. */
      readonly order?: number;
    }
  | { readonly kind: "detach-photo"; readonly id: string; readonly today: string };

const refuse = (refusal: RecordRefusal): RecordDecision => ({ refused: true, refusal });
const done = (...events: ReadonlyArray<RecordEvent>): RecordDecision => ({
  refused: false,
  events,
});

/** A day that has not come has no record: what is felt, written and photographed is of a day that is here or gone. Its memo is no record of it: it may be written ahead. */
const isFuture = (day: string, today: string): boolean => compareDays(day, today) > 0;

/** An emotion that is still on the list: a deleted one is no more named, hidden or shown. */
const liveEmotion = (world: RecordWorld, id: string): EmotionState | undefined => {
  const emotion = world.emotions.get(id);
  return emotion?.deleted === true ||
    (emotion !== undefined && isReplacedBuiltin(emotion, world.emotions.values()))
    ? undefined
    : emotion;
};

/**
 * `decideRecord(world, command)`: the events a command makes, or the reason it is refused. A command that changes
 * nothing makes no events and is not refused: asking again for what is already so ends as it is. The world holds what
 * the command loaded; the clock is the `today` the command carries.
 */
export const decideRecord = (world: RecordWorld, command: RecordCommand): RecordDecision => {
  switch (command.kind) {
    case "set-mood": {
      if (isFuture(command.day, command.today)) return refuse("future-day");
      const emotion = world.emotions.get(command.emotionId);
      if (emotion === undefined) return refuse("emotion-missing");
      const held = world.days.get(command.day)?.mood;
      if (held === command.emotionId) return done();
      // a deleted emotion stays on the days that had it and is chosen for none more: to a copy that still lists it, it is gone
      if (emotion.deleted === true) return refuse("emotion-missing");
      if (isReplacedBuiltin(emotion, world.emotions.values())) return refuse("emotion-hidden");
      if (emotion.hidden) return refuse("emotion-hidden");
      return done({
        type: "record/MoodSet",
        subject: { kind: "day", id: command.day },
        occurredAt: command.day,
        data: { day: command.day, emotionId: command.emotionId },
      });
    }
    case "clear-mood": {
      if (isFuture(command.day, command.today)) return refuse("future-day");
      const held = world.days.get(command.day)?.mood;
      if (held === undefined) return done();
      return done({
        type: "record/MoodCleared",
        subject: { kind: "day", id: command.day },
        occurredAt: command.day,
        cause: "correction",
        data: { day: command.day, emotionId: held },
      });
    }
    case "set-line": {
      if (isFuture(command.day, command.today)) return refuse("future-day");
      const text = command.text.trim();
      const held = world.days.get(command.day)?.line;
      const subject = { kind: "day" as const, id: command.day };
      if (text === "")
        return held === undefined
          ? done()
          : done({
              type: "record/LineCleared",
              subject,
              occurredAt: command.day,
              data: { day: command.day },
            });
      if (held === text) return done();
      return done({
        type: "record/LineSet",
        subject,
        occurredAt: command.day,
        data: { day: command.day, text },
      });
    }
    case "save-diary": {
      if (isFuture(command.day, command.today)) return refuse("future-day");
      const held = world.days.get(command.day)?.diary;
      const subject = { kind: "day" as const, id: command.day };
      if (command.text.trim() === "")
        return held === undefined
          ? done()
          : done({
              type: "record/DiaryCleared",
              subject,
              occurredAt: command.day,
              data: { day: command.day },
            });
      if (held === command.text) return done();
      return done({
        type: "record/DiarySaved",
        subject,
        occurredAt: command.day,
        data: { day: command.day, text: command.text },
      });
    }
    case "save-memo": {
      const held = world.days.get(command.day)?.memo;
      const subject = { kind: "day" as const, id: command.day };
      if (command.text.trim() === "")
        return held === undefined
          ? done()
          : done({
              type: "record/MemoCleared",
              subject,
              occurredAt: command.day,
              data: { day: command.day },
            });
      if (held === command.text) return done();
      return done({
        type: "record/MemoSaved",
        subject,
        occurredAt: command.day,
        data: { day: command.day, text: command.text },
      });
    }
    case "add-emotion": {
      if (world.emotions.has(command.id)) return refuse("emotion-exists");
      const name = command.name.trim();
      if (name === "") return refuse("blank-name");
      const order = Math.max(0, ...[...world.emotions.values()].map((each) => each.order)) + 1;
      return done({
        type: "record/EmotionAdded",
        subject: { kind: "emotion", id: command.id },
        occurredAt: command.today,
        data: { name, emoji: command.emoji, order },
      });
    }
    case "revise-emotion": {
      const emotion = liveEmotion(world, command.id);
      if (emotion === undefined) return refuse("emotion-missing");
      const name = command.name?.trim();
      if (name === "") return refuse("blank-name");
      if (name === undefined && command.emoji === undefined) return refuse("nothing-to-change");
      const newName = name !== undefined && name !== emotion.name ? name : undefined;
      const newEmoji =
        command.emoji !== undefined && command.emoji !== emotion.emoji ? command.emoji : undefined;
      if (newName === undefined && newEmoji === undefined) return done();
      return done({
        type: "record/EmotionRevised",
        subject: { kind: "emotion", id: command.id },
        occurredAt: command.today,
        cause: "change",
        data: {
          ...(newName === undefined ? {} : { name: newName }),
          ...(newEmoji === undefined ? {} : { emoji: newEmoji }),
        },
      });
    }
    case "hide-emotion":
    case "show-emotion": {
      const emotion = liveEmotion(world, command.id);
      if (emotion === undefined) return refuse("emotion-missing");
      const hide = command.kind === "hide-emotion";
      if (emotion.hidden === hide) return done();
      return done({
        type: hide ? "record/EmotionHidden" : "record/EmotionShown",
        subject: { kind: "emotion", id: command.id },
        occurredAt: command.today,
        data: {},
      });
    }
    case "delete-emotion": {
      const emotion = world.emotions.get(command.id);
      if (emotion === undefined) return refuse("emotion-missing");
      if (DEFAULT_EMOTION_MAP.has(command.id)) return refuse("emotion-builtin");
      if (emotion.deleted === true) return done();
      return done({
        type: "record/EmotionDeleted",
        subject: { kind: "emotion", id: command.id },
        occurredAt: command.today,
        data: {},
      });
    }
    case "reorder-emotions": {
      const refusal = orderRefusal(command.order);
      if (refusal !== undefined) return refuse(refusal);
      const held = [...world.emotions.values()]
        .toSorted((a, b) => a.order - b.order)
        .map((each) => each.id);
      // an emotion the order does not name (a hidden one too) stands after the ones it does; a name of none is passed over
      const order = arrange(held, command.order, (id) => id);
      if (order.every((id, index) => id === held[index])) return done();
      return done({
        type: "record/EmotionsReordered",
        subject: { kind: "emotion-order", id: "emotions" },
        occurredAt: command.today,
        data: { order },
      });
    }
    case "attach-photo": {
      if (isFuture(command.day, command.today)) return refuse("future-day");
      if (!world.uploads.has(command.id)) return refuse("photo-missing");
      const on = world.photos.get(command.id);
      if (on !== undefined) return on.day === command.day ? done() : refuse("photo-elsewhere");
      const order =
        command.order ??
        Math.max(
          0,
          ...[...world.photos.values()]
            .filter((each) => each.day === command.day)
            .map((each) => each.order),
        ) + 1;
      return done({
        type: "record/PhotoAttached",
        subject: { kind: "photo", id: command.id },
        occurredAt: command.day,
        data: { day: command.day, order },
      });
    }
    case "detach-photo": {
      if (!world.uploads.has(command.id)) return refuse("photo-missing");
      const on = world.photos.get(command.id);
      if (on === undefined) return done();
      return done({
        type: "record/PhotoRemoved",
        subject: { kind: "photo", id: command.id },
        occurredAt: on.day,
        cause: "correction",
        data: { day: on.day },
      });
    }
  }
};
