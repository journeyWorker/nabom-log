import {
  PlanItemConflict,
  PlanItemNotFound,
  PlanSeriesConflict,
  PlanSeriesNotFound,
} from "@nabom/contract";
import type { Refusal } from "@nabom/domain";
import { InputInvalid } from "@nabom/kernel";
import { orderFailureOf } from "../order-failure.ts";

/** The failure of an operation for the reason its rule refused. One table: the words are the same for items and repeats. */
export const failureOf = (
  reason: Refusal,
  id: string,
): InputInvalid | PlanItemNotFound | PlanItemConflict | PlanSeriesNotFound | PlanSeriesConflict => {
  switch (reason) {
    case "exists":
      return new PlanItemConflict({
        message: `a plan item ${id} is already written`,
        reason: "exists",
      });
    case "missing":
      return new PlanItemNotFound({ message: `you have no plan item ${id}` });
    case "series-exists":
      return new PlanSeriesConflict({ message: `a repeat ${id} is already written` });
    case "series-missing":
      return new PlanSeriesNotFound({
        message: `you have no repeat ${id} that makes this day`,
      });
    case "blank-title":
      return new InputInvalid({
        message: "the title is blank: write one to a hundred characters",
        field: "/title",
      });
    case "nothing-to-change":
      return new InputInvalid({
        message: "a change names a title, a category, a day, a time or a memo",
        field: "/title",
      });
    case "same-day":
      return new InputInvalid({ message: "the same day is not a postponement", field: "/to" });
    case "past-day":
      return new InputInvalid({ message: "a past day cannot be chosen", field: "/to" });
    case "bad-target":
      return new InputInvalid({
        message: "a someday plan goes to a day, not to someday again",
        field: "/to",
      });
    case "someday-kind":
      return new InputInvalid({
        message:
          "only a to-do has no day: an appointment, an important or fixed plan, or an event has a day first",
        field: "/category",
      });
    case "bad-actual":
      return new InputInvalid({
        message: "the time it really took ends after it starts, on the same day",
        field: "/end",
      });
    case "no-actual-time":
      return new InputInvalid({
        message:
          "only a plan at a time has a time it really took: an all-day plan, one over several days and a to-do with no day have none",
        field: "/id",
      });
    case "not-done":
      return new InputInvalid({
        message: "the time it really took is written for what is done: check it first",
        field: "/id",
      });
    case "bad-parent":
      return new InputInvalid({
        message:
          "a to-do hangs on a plan or an event, one level down, and never on itself: a plan or an event cannot hang on anything",
        field: "/parent",
      });
    case "parent-missing":
      return new InputInvalid({
        message:
          "the plan it should hang on is not there: it was discarded, or the repeat does not make that day",
        field: "/parent",
      });
    case "too-many-children":
      return new InputInvalid({
        message: "a plan has at most fifty to-dos hanging on it",
        field: "/parent",
      });
    case "has-children":
      return new InputInvalid({
        message: "a plan with to-dos hanging on it cannot become a to-do: let them go first",
        field: "/category",
      });
    case "moved":
      return new PlanItemConflict({
        message: "this was already moved on: its end is where it goes on",
        reason: "moved",
      });
    case "done":
      return new PlanItemConflict({ message: "this is already done", reason: "done" });
    case "not-moved":
      return new PlanItemConflict({ message: "this was not postponed", reason: "not-moved" });
    case "chain-done":
      return new PlanItemConflict({
        message: "the end of the chain is already done, so the postponement stays",
        reason: "chain-done",
      });
    case "bad-time":
      return new InputInvalid({
        message: "a time that ends ends after it starts",
        field: "/when/end",
      });
    case "bad-span":
      return new InputInvalid({
        message: "a plan over several days ends after the day it is on",
        field: "/when/to",
      });
    case "someday-when":
      return new InputInvalid({
        message: "a plan on the someday list has no day or time: put it on a day first",
        field: "/when",
      });
    case "date-locked":
      return new PlanItemConflict({
        message: "a plan that is not done and whose day is past keeps its day: postpone it",
        reason: "date-locked",
      });
    case "no-today":
      return new InputInvalid({
        message: "a change of the day names today, the day it was pressed",
        field: "/today",
      });
    case "bad-rule":
      return new InputInvalid({
        message: "the repeat rule is not one the app reads",
        field: "/rrule",
      });
    case "bad-until":
      return new InputInvalid({
        message: "a repeat that ends by a day ends on or after the day it starts",
        field: "/rrule",
      });
    case "bad-scope":
      return new InputInvalid({
        message: "a change from an occurrence on names the occurrence: from",
        field: "/from",
      });
    case "repeat-span":
      return new InputInvalid({
        message: "a plan over several days does not repeat",
        field: "/id",
      });
    case "chain-ended":
      return new PlanItemConflict({
        message: "the repeat no longer makes that day, so the postponement cannot be given back",
        reason: "chain-ended",
      });
    case "order-repeats":
    case "order-too-long":
      return orderFailureOf(reason);
  }
};
