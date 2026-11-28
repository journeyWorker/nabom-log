import { Category } from "@nabom/domain";
import { Schema } from "effect";

/** The fields of the page that changes a plan waiting in 언젠가 (`page:someday:<id>`): its title, category and note. */
export const SomedayEditFields = Schema.Struct({
  title: Schema.String,
  category: Category,
  memo: Schema.String,
});

/** The field of the line that adds one to the list (`page:someday-add`). */
export const SomedayAddFields = Schema.Struct({ title: Schema.String });
