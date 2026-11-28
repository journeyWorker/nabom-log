import { LocalDate } from "@nabom/kernel";
import { Schema } from "effect";
import { isCalendarDate } from "./calendar.ts";

/** A calendar date that exists. */
export const Day = LocalDate.check(
  Schema.makeFilter((text: string) => isCalendarDate(text) || "a calendar date YYYY-MM-DD"),
);

/** A month that exists, written `YYYY-MM`. */
export const Month = Schema.String.check(Schema.isPattern(/^\d{4}-(0[1-9]|1[0-2])$/));
