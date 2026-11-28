/**
 * What the page of a plan holds while it is typed (`page:schedule:<date>:<id>`): kept on the device, so going back, a reload or a closed app does not take it. The fields are
 * the screen's own (a time is `timed` with its `start` and `end`, `""` for none), and the rules that make them a write or
 * refuse them are here, so the screen only draws what these say.
 */
import { Category, PLACE_MAX, TITLE_MAX, type PlaceChange, type When } from "@nabom/domain";
import { Schema } from "effect";
import type { Entry } from "~/entities/plan-item/index.ts";
import { anHourAfter, makeTime } from "~/shared/lib/clock.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

export const ScheduleFields = Schema.Struct({
  title: Schema.String,
  category: Category,
  /** The day, or the first of several. */
  on: Schema.String,
  /** `시간 지정`: the plan has a time, which is `start` and, when there is one, `end`. */
  timed: Schema.Boolean,
  start: Schema.String,
  end: Schema.String,
  /** The last day of a plan over several days; `""` for a plan on one day. */
  endOn: Schema.String,
  memo: Schema.String,
  /** Where it is: text, 100 characters at most; `""` for no place. */
  place: Schema.String,
  /** The city, county or district the place is in when that is not where the person lives: a code of the region table; `""` for the person's own. */
  region: Schema.String,
  /** The plan is done outdoors: the weather is watched for it. */
  outdoor: Schema.Boolean,
});
export type ScheduleFields = typeof ScheduleFields.Type;

/** The time a plan gets when `시간 지정` is chosen. */
export const FIRST_START = makeTime(9, 0);

export { PLACE_MAX, TITLE_MAX };

/** The fields of a plan on `on` that has nothing: all day, the first category, no note. */
export const newFields = (on: LocalDate): ScheduleFields => ({
  title: "",
  category: "todo",
  on,
  timed: false,
  start: "",
  end: "",
  endOn: "",
  memo: "",
  place: "",
  region: "",
  outdoor: false,
});

/** The fields of a plan as it is now. */
export const fieldsOf = (entry: Entry): ScheduleFields => ({
  ...newFields(entry.on),
  title: entry.title,
  category: entry.category,
  timed: entry.when?.kind === "timed",
  start: entry.when?.kind === "timed" ? entry.when.start : "",
  end: entry.when?.kind === "timed" ? (entry.when.end ?? "") : "",
  endOn: entry.when?.kind === "span" ? entry.when.to : "",
  memo: entry.memo ?? "",
  place: entry.place?.text ?? "",
  region: entry.place?.region ?? "",
  outdoor: entry.outdoor === true,
});

/** The time the fields say. */
export const whenOf = (fields: ScheduleFields): When =>
  fields.timed
    ? { kind: "timed", start: fields.start, ...(fields.end === "" ? {} : { end: fields.end }) }
    : fields.endOn === ""
      ? { kind: "allDay" }
      : { kind: "span", to: fields.endOn };

/** `시간 지정` is chosen: a start, and an end that is not before it; the end an hour after the start is what turning it on gives. */
export const withTimed = (fields: ScheduleFields, timed: boolean): ScheduleFields =>
  timed
    ? { ...fields, timed: true, start: fields.start === "" ? FIRST_START : fields.start, endOn: "" }
    : { ...fields, timed: false, start: "", end: "" };

export const withEnd = (fields: ScheduleFields): ScheduleFields => ({
  ...fields,
  end: anHourAfter(fields.start),
});

export interface Problems {
  /** The end of a time is not after its start. */
  readonly end: boolean;
  /** The last day of several is not after the first. */
  readonly endOn: boolean;
  /** The title is empty (blanks are none) or too long. */
  readonly title: boolean;
}

/** What is wrong with the fields: what the rule would refuse, said before it is asked. */
export const problemsOf = (fields: ScheduleFields): Problems => ({
  end: fields.timed && fields.end !== "" && fields.end <= fields.start,
  endOn: !fields.timed && fields.endOn !== "" && fields.endOn <= fields.on,
  title: fields.title.trim() === "" || fields.title.trim().length > TITLE_MAX,
});

const same = (a: ScheduleFields, b: ScheduleFields): boolean =>
  a.title.trim() === b.title.trim() &&
  a.category === b.category &&
  a.on === b.on &&
  a.timed === b.timed &&
  a.start === b.start &&
  a.end === b.end &&
  a.endOn === b.endOn &&
  a.memo === b.memo &&
  a.place.trim() === b.place.trim() &&
  a.region === b.region &&
  a.outdoor === b.outdoor;

/** Whether the fields are not what they were when the page opened. */
export const isChanged = (now: ScheduleFields, first: ScheduleFields): boolean => !same(now, first);

/** The change of a plan the fields make against how it was: only what differs, so the write says only what was done. */
export const changeOf = (
  now: ScheduleFields,
  first: ScheduleFields,
): {
  title?: string;
  category?: ScheduleFields["category"];
  on?: LocalDate;
  when?: When;
  memo?: string;
  place?: PlaceChange;
  outdoor?: boolean;
} => ({
  ...(now.title.trim() === first.title.trim() ? {} : { title: now.title.trim() }),
  ...(now.category === first.category ? {} : { category: now.category }),
  ...(now.on === first.on ? {} : { on: now.on }),
  ...(now.timed === first.timed &&
  now.start === first.start &&
  now.end === first.end &&
  now.endOn === first.endOn
    ? {}
    : { when: whenOf(now) }),
  ...(now.memo === first.memo ? {} : { memo: now.memo }),
  ...(now.place.trim() === first.place.trim() && now.region === first.region
    ? {}
    : {
        place: {
          text: now.place.trim(),
          ...(now.place.trim() === "" || now.region === "" ? {} : { region: now.region }),
        },
      }),
  ...(now.outdoor === first.outdoor ? {} : { outdoor: now.outdoor }),
});
