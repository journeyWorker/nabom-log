import { Duration } from "effect";
import { isCalendarDate, nextDay } from "./calendar.ts";

/** One red day of the public holiday calendar: the day and the name the app shows beside it. */
export interface HolidayDay {
  readonly on: string;
  readonly name: string;
}

/** The description the calendar's own holidays carry; what is only remembered (식목일, 어버이날, 크리스마스 이브) says `기념일`. */
const PUBLIC_HOLIDAY = "공휴일";

/**
 * The name a person reads. The calendar spells a substitute day many ways (`쉬는 날 개천절`, `추석 (대체공휴일)`, `석가탄신일
 * 대체공휴일`) and `새해첫날` without a space; those two are tidied here, once, so every screen shows the same word. Any
 * other name is the calendar's own.
 */
export const holidayName = (raw: string): string => {
  const name = raw.trim();
  if (name.startsWith("쉬는 날 ") || name.includes("대체공휴일")) return "대체공휴일";
  return name.replaceAll("새해첫날", "새해 첫날");
};

/** The lines of an iCalendar text with the folded ones joined (RFC 5545 §3.1: a line that starts with a space or a tab goes on the one before). */
const unfold = (text: string): ReadonlyArray<string> => {
  const lines: Array<string> = [];
  for (const line of text.split(/\r?\n/)) {
    const last = lines.length - 1;
    if ((line.startsWith(" ") || line.startsWith("\t")) && last >= 0)
      lines[last] = `${lines[last] ?? ""}${line.slice(1)}`;
    else lines.push(line);
  }
  return lines;
};

/** A text value with its escapes read (RFC 5545 §3.3.11). */
const unescapeText = (value: string): string =>
  value.replace(/\\([nN,;\\])/g, (_all, mark: string) =>
    mark === "n" || mark === "N" ? "\n" : mark,
  );

/** `20260505` as `2026-05-05`, or nothing if it is not a day. */
const dayOf = (compact: string): string | undefined => {
  if (!/^\d{8}$/.test(compact)) return undefined;
  const day = `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
  return isCalendarDate(day) ? day : undefined;
};

const FIELD = /^([A-Za-z-]+)((?:;[^:]*)*):(.*)$/;

interface Event {
  start?: string;
  end?: string;
  summary?: string;
  description?: string;
}

/** The most days one event may cover: the longest real holiday is a few days, so a longer event is a mistake of the calendar and is not red. */
export const MAX_EVENT_SPAN = Duration.days(14);

/** The red days an event covers: its start day to the day before its exclusive end, a one-day event being the common one. */
const daysOf = (event: Event): ReadonlyArray<HolidayDay> => {
  if (
    event.start === undefined ||
    event.summary === undefined ||
    event.description?.split("\n")[0]?.trim() !== PUBLIC_HOLIDAY
  )
    return [];
  const name = holidayName(event.summary);
  if (name === "") return [];
  const days: Array<HolidayDay> = [];
  let on = event.start;
  do {
    days.push({ on, name });
    on = nextDay(on);
    if (days.length > Duration.toDays(MAX_EVENT_SPAN)) return [];
  } while (event.end !== undefined && on < event.end);
  return days;
};

/**
 * The red days of a public holiday calendar (`.ics`): the events whose description is `공휴일`, one entry for each day
 * and name, first day to last. `기념일` are not red days and are dropped. A text that is not a calendar has none; the
 * caller decides what none means.
 */
export const holidaysOfCalendar = (text: string): ReadonlyArray<HolidayDay> => {
  const seen = new Set<string>();
  const holidays: Array<HolidayDay> = [];
  let event: Event | undefined;
  for (const line of unfold(text)) {
    if (line === "BEGIN:VEVENT") event = {};
    else if (line === "END:VEVENT") {
      for (const holiday of event === undefined ? [] : daysOf(event)) {
        const key = `${holiday.on}/${holiday.name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        holidays.push(holiday);
      }
      event = undefined;
    } else if (event !== undefined) {
      const field = FIELD.exec(line);
      const [, property, params = "", value = ""] = field ?? [];
      // an all-day event is `;VALUE=DATE`; a holiday that names a time is not one this calendar makes
      if (property === "DTSTART" && params.includes("VALUE=DATE")) {
        const start = dayOf(value);
        if (start !== undefined) event.start = start;
      } else if (property === "DTEND" && params.includes("VALUE=DATE")) {
        const end = dayOf(value);
        if (end !== undefined) event.end = end;
      } else if (property === "SUMMARY") event.summary = unescapeText(value);
      else if (property === "DESCRIPTION") event.description = unescapeText(value);
    }
  }
  return holidays.toSorted(
    (a, b) => a.on.localeCompare(b.on) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
  );
};
