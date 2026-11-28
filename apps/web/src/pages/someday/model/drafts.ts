import { Schema } from "effect";

/** The fields of the page that changes a to-do with no day (`page:someday:<id>`): its title and note. */
export const SomedayEditFields = Schema.Struct({
  title: Schema.String,
  memo: Schema.String,
});

/** The title of a plan that is being written with a day (`page:write-schedule`, `page:write-event`). */
export const WriteFields = Schema.Struct({ title: Schema.String });
