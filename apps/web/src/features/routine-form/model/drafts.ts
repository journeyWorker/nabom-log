import { RoutineColor } from "@nabom/domain";
import { Schema } from "effect";

/**
 * The fields of the form of a routine (`page:routine-new` for the page that adds one, `page:routine:<id>` for the page
 * that changes one): the name as it is typed, the color and the weekdays (`0` Sunday to `6`). `anyday` is `요일 없이`
 * chosen (D68): no weekday and not just not chosen yet, which the weekdays alone cannot say.
 */
export const RoutineFields = Schema.Struct({
  name: Schema.String,
  color: RoutineColor,
  days: Schema.Array(Schema.Finite),
  anyday: Schema.Boolean,
});
