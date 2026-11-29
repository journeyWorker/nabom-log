import { Schema } from "effect";

/** The fields of the page that changes a to-do with no day (`page:someday:<id>`): its title and note. */
export const SomedayEditFields = Schema.Struct({
  title: Schema.String,
  memo: Schema.String,
});

/** The title of a plan that is being written with a day (`page:write-schedule`, `page:write-event`). */
export const WriteFields = Schema.Struct({ title: Schema.String });

/** The fields of `이벤트 적기` (`page:write-event`): the title, the days (`from`, and `to` for several; none until one is pressed), how it repeats and the times (none: all day). */
export const WriteEventFields = Schema.Struct({
  title: Schema.String,
  from: Schema.String,
  to: Schema.String,
  repeat: Schema.String,
  start: Schema.String,
  end: Schema.String,
});
