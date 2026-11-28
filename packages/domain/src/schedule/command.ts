import type { SeriesCommand } from "./decide-series.ts";
import type { ItemParent, PlaceChange, Placement, Timed, Category, When } from "./values.ts";

/** What the schedule's rules are asked to decide: each names the plan, repeat or occurrence it is about. */
export type Command =
  | {
      readonly kind: "add";
      readonly id: string;
      readonly title: string;
      readonly category: Category;
      readonly placement: Placement;
      readonly when?: When;
      readonly memo?: string;
      /** The plan or event this to-do hangs on. */
      readonly parent?: ItemParent;
      readonly place?: PlaceChange;
      readonly outdoor?: boolean;
    }
  | { readonly kind: "attach"; readonly id: string; readonly parent: ItemParent }
  | { readonly kind: "detach"; readonly id: string }
  | {
      readonly kind: "revise";
      readonly id: string;
      readonly title?: string;
      readonly category?: Category;
      /** The day it is on now: a plan changed in place, which leaves no trace (a postponement does). */
      readonly placement?: Placement;
      readonly when?: When;
      /** `""` takes the note off. */
      readonly memo?: string;
      /** Text of no characters takes the place off. */
      readonly place?: PlaceChange;
      readonly outdoor?: boolean;
      /** The day it was pressed: a plan that is open and whose day is past keeps its day. */
      readonly today?: string;
    }
  | {
      readonly kind: "complete";
      readonly id: string;
      readonly today: string;
      /** For a plan on the someday list: the id of the plan that is made on today, done (the device makes it). */
      readonly newId?: string;
    }
  | { readonly kind: "reopen"; readonly id: string }
  | {
      readonly kind: "record-time";
      readonly id: string;
      readonly start: string;
      readonly end: string;
    }
  | { readonly kind: "discard"; readonly id: string }
  | {
      readonly kind: "move";
      readonly id: string;
      readonly newId: string;
      readonly to: Placement;
      /** The time on the new day: a to-do put on a day gets it, a postponed plan changes to it. */
      readonly when?: typeof Timed.Type;
      readonly today: string;
    }
  | { readonly kind: "revert-move"; readonly id: string; readonly correction: boolean }
  | SeriesCommand
  | {
      readonly kind: "occurrence-complete";
      readonly seriesId: string;
      readonly date: string;
      readonly today: string;
    }
  | { readonly kind: "occurrence-reopen"; readonly seriesId: string; readonly date: string }
  | {
      readonly kind: "occurrence-record-time";
      readonly seriesId: string;
      readonly date: string;
      readonly start: string;
      readonly end: string;
    }
  | { readonly kind: "occurrence-exclude"; readonly seriesId: string; readonly date: string }
  | {
      readonly kind: "occurrence-move";
      readonly seriesId: string;
      readonly date: string;
      readonly newId: string;
      readonly to: Placement;
      readonly today: string;
    }
  | {
      readonly kind: "occurrence-revert-move";
      readonly seriesId: string;
      readonly date: string;
      readonly correction: boolean;
    };
