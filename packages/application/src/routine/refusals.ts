import {
  RestPeriodConflict,
  RestPeriodNotFound,
  RoutineConflict,
  RoutineNotFound,
  StickerConflict,
  StickerNotFound,
} from "@nabom/contract";
import type { RoutineRefusal } from "@nabom/domain";
import { InputInvalid } from "@nabom/kernel";
import { orderFailureOf } from "../order-failure.ts";

/** The failure of an operation for the reason its rule refused. One table. */
export const routineFailureOf = (
  reason: RoutineRefusal,
  id: string,
):
  | InputInvalid
  | RoutineNotFound
  | RoutineConflict
  | StickerNotFound
  | StickerConflict
  | RestPeriodNotFound
  | RestPeriodConflict => {
  switch (reason) {
    case "routine-exists":
      return new RoutineConflict({ message: `a routine ${id} is already written` });
    case "routine-missing":
      return new RoutineNotFound({ message: `you have no routine ${id}` });
    case "archived":
      return new RoutineConflict({
        message: "the routine is archived there: archiving is not undone, make a new routine",
      });
    case "blank-name":
      return new InputInvalid({
        message: "the name is blank: write one to eight characters",
        field: "/name",
      });
    case "future-day":
      return new InputInvalid({ message: "a sticker is for a day that has come", field: "/on" });
    case "before-created":
      return new InputInvalid({
        message: "the routine did not exist yet on that day",
        field: "/on",
      });
    case "not-planned":
      return new InputInvalid({
        message:
          "the routine is not planned on that day: change its weekdays, or make it a routine with no weekday",
        field: "/on",
      });
    case "sticker-exists":
      return new StickerConflict({ message: "the routine already has a sticker on that day" });
    case "sticker-missing":
      return new StickerNotFound({ message: `you have no sticker ${id}` });
    case "boundary":
      return new RoutineConflict({
        message:
          "a sticker is on the day this would begin: take it off first, or check the clock of the device",
      });
    case "order-repeats":
    case "order-too-long":
      return orderFailureOf(reason);
    case "rest-exists":
      return new RestPeriodConflict({ message: `a rest period ${id} is already written` });
    case "rest-missing":
      return new RestPeriodNotFound({ message: `you have no rest period ${id}` });
    case "rest-closed":
      return new RestPeriodConflict({
        message: "this rest has an end: there is no day to ask again",
      });
    case "rest-past":
      return new InputInvalid({ message: "days off are chosen from today on", field: "/from" });
    case "rest-range":
      return new InputInvalid({ message: "the days off end before they begin", field: "/to" });
    case "rest-open-end":
      return new InputInvalid({
        message: "a rest with no last day needs a day to ask again",
        field: "/reviewOn",
      });
    case "rest-sticker":
      return new RestPeriodConflict({
        message: "a day in it already has a sticker: take the sticker off first, then rest",
      });
    case "rest-anyday":
      return new InputInvalid({
        message: "a routine with no weekday has no days to rest: choose a routine with weekdays",
        field: "/routines",
      });
  }
};
