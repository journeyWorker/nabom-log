import { EmotionConflict, EmotionNotFound, PhotoConflict, PhotoNotFound } from "@nabom/contract";
import type { RecordRefusal } from "@nabom/domain";
import { InputInvalid } from "@nabom/kernel";
import { orderFailureOf } from "../order-failure.ts";

const future = (field: string) =>
  new InputInvalid({
    message: "that day has not come: only a day that is here or gone has a record",
    field,
  });

/** A reason an operation cannot reach is still refused, as a request that is not right: the rule and the table agree, so it is a bug if it shows. */
const unexpected = (reason: RecordRefusal) =>
  new InputInvalid({ message: `the request was refused: ${reason}` });

/** The failure of a day's operation (`id` is the day, and the emotion that was chosen). One table for each family of operations. */
export const dayFailureOf = (
  reason: RecordRefusal,
  emotionId: string,
): InputInvalid | EmotionNotFound | EmotionConflict => {
  switch (reason) {
    case "future-day":
      return future("/id");
    case "emotion-missing":
      return new EmotionNotFound({ message: `you have no emotion ${emotionId}` });
    case "emotion-hidden":
      return new EmotionConflict({ message: "the emotion is hidden: show it again to choose it" });
    case "emotion-exists":
    case "emotion-builtin":
    case "blank-name":
    case "nothing-to-change":
    case "order-repeats":
    case "order-too-long":
    case "photo-missing":
    case "photo-elsewhere":
      return unexpected(reason);
  }
};

export const emotionFailureOf = (
  reason: RecordRefusal,
  id: string,
): InputInvalid | EmotionNotFound | EmotionConflict => {
  switch (reason) {
    case "emotion-missing":
      return new EmotionNotFound({ message: `you have no emotion ${id}` });
    case "emotion-exists":
      return new EmotionConflict({ message: `an emotion ${id} is already written` });
    case "emotion-builtin":
      return new EmotionConflict({
        message: "an emotion the app gives is not deleted: hide it to take it out of the choice",
      });
    case "blank-name":
      return new InputInvalid({
        message: "the name is blank: write one to eight characters",
        field: "/name",
      });
    case "nothing-to-change":
      return new InputInvalid({ message: "give a new name or a new emoji", field: "/name" });
    case "order-repeats":
    case "order-too-long":
      return orderFailureOf(reason);
    case "future-day":
    case "emotion-hidden":
    case "photo-missing":
    case "photo-elsewhere":
      return unexpected(reason);
  }
};

export const photoFailureOf = (
  reason: RecordRefusal,
  id: string,
): InputInvalid | PhotoNotFound | PhotoConflict => {
  switch (reason) {
    case "future-day":
      return future("/day");
    case "photo-missing":
      return new PhotoNotFound({ message: `you have uploaded no photo ${id}` });
    case "photo-elsewhere":
      return new PhotoConflict({
        message: "the photo is on another day: take it off that day first",
      });
    case "emotion-missing":
    case "emotion-hidden":
    case "emotion-exists":
    case "emotion-builtin":
    case "blank-name":
    case "nothing-to-change":
    case "order-repeats":
    case "order-too-long":
      return unexpected(reason);
  }
};
