/**
 * The mock of the `holiday` plugin: `QUERY /v1/holidays`, the public holidays of South Korea. They are the same for
 * everyone, so the table is not part of the mock's memory: it is written here once, as the server keeps it (names
 * tidied as the contract says: `새해 첫날`, `대체공휴일`, the calendar's own names for the rest).
 */
import { failureParts, HolidaySpec, parseQuery, type Holiday } from "@nabom/contract";
import { Result } from "effect";
import { implement, type Implementation } from "../outcome.ts";
import { listOf } from "../query.ts";
import { Failed } from "../schedule.ts";

const day = (on: string, name: string): Holiday => ({ id: `${on}/${name}`, on, name });

export const HOLIDAYS: ReadonlyArray<Holiday> = [
  day("2026-01-01", "새해 첫날"),
  day("2026-02-16", "설날 연휴"),
  day("2026-02-17", "설날"),
  day("2026-02-18", "설날 연휴"),
  day("2026-03-01", "삼일절"),
  day("2026-03-02", "대체공휴일"),
  day("2026-05-01", "노동절"),
  day("2026-05-05", "어린이날"),
  day("2026-05-24", "부처님오신날"),
  day("2026-05-25", "대체공휴일"),
  day("2026-06-03", "지방선거일"),
  day("2026-06-06", "현충일"),
  day("2026-07-17", "제헌절"),
  day("2026-08-15", "광복절"),
  day("2026-08-17", "대체공휴일"),
  day("2026-09-24", "추석 연휴"),
  day("2026-09-25", "추석"),
  day("2026-09-26", "추석 연휴"),
  day("2026-10-03", "개천절"),
  day("2026-10-05", "대체공휴일"),
  day("2026-10-09", "한글날"),
  day("2026-12-25", "크리스마스"),
  day("2027-01-01", "새해 첫날"),
  day("2027-02-06", "설날 연휴"),
  day("2027-02-07", "설날"),
  day("2027-02-08", "설날 연휴"),
  day("2027-02-09", "대체공휴일"),
  day("2027-03-01", "삼일절"),
  day("2027-05-05", "어린이날"),
  day("2027-05-13", "부처님오신날"),
  day("2027-06-06", "현충일"),
  day("2027-08-15", "광복절"),
  day("2027-08-16", "대체공휴일"),
  day("2027-09-14", "추석 연휴"),
  day("2027-09-15", "추석"),
  day("2027-09-16", "추석 연휴"),
  day("2027-10-03", "개천절"),
  day("2027-10-04", "대체공휴일"),
  day("2027-10-09", "한글날"),
  day("2027-10-11", "대체공휴일"),
  day("2027-12-25", "크리스마스"),
];

const { query: registry, operations } = HolidaySpec.collections.holidays;

export const holidayImplementations: Readonly<Record<string, Implementation>> = {
  "holidays.list": implement(operations.list, (_state, input) => {
    const parsed = parseQuery(registry, input);
    if (Result.isFailure(parsed)) throw new Failed(failureParts(parsed.failure));
    return {
      data: listOf(HOLIDAYS, (holiday) => ({ id: holiday.id, on: holiday.on }), parsed.success),
    };
  }),
};
