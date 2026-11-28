/**
 * What a test account lives through, as a list of the app's own operations, each at the moment it happened. The seed
 * (`seed.ts`) sends them in order, naming each moment in `x-qa-now`, so the server answers every one as if it were then:
 * a routine can be made on the day it begins, a sticker stuck on a day that has come. Nothing here knows a URL or a cookie.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const SEOUL = 9 * HOUR;

export interface Step {
  /** The moment, epoch ms. */
  readonly at: number;
  readonly method: "POST" | "PATCH" | "DELETE";
  readonly path: string;
  /** The body, with `today` where the operation takes one (`life.d(at)`: the Seoul day of the moment). */
  readonly body: Readonly<Record<string, unknown>>;
  readonly label: string;
}

export interface Script {
  readonly steps: ReadonlyArray<Step>;
}

/** The calendar day in Seoul at an instant: the day the person's own clock says. */
export const seoulDay = (at: number): string => new Date(at + SEOUL).toISOString().slice(0, 10);

export const uuid7 = (at: number): string => {
  const time = at.toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};

/** A number from 0 to 1 that is the same for the same inputs: a seed's choices must not change between two runs. */
const roll = (...parts: ReadonlyArray<number>): number => {
  let h = 2166136261;
  for (const part of parts) h = Math.imul(h ^ part, 16777619) >>> 0;
  return (h % 10_000) / 10_000;
};

/** `YYYY-MM-DD`'s weekday: 0 is Sunday. */
const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay();

export class Life {
  readonly steps: Array<Step> = [];
  /** Today in Seoul, and the real moment the seed runs at: nothing is written for a moment that has not come. */
  readonly today: string;
  constructor(readonly now: number) {
    this.today = seoulDay(now);
  }

  /** The Seoul day `offset` days from today. */
  day(offset: number): string {
    return seoulDay(this.now + offset * DAY);
  }

  /** The moment on the day `offset` from today at `hh:mm` in Seoul (today's later times are a minute ago). */
  at(offset: number, hhmm: string): number {
    const [h = "0", m = "0"] = hhmm.split(":");
    const midnight = Date.parse(`${this.day(offset)}T00:00:00Z`) - SEOUL;
    const moment = midnight + Number(h) * HOUR + Number(m) * 60_000;
    // a time of today that has not come yet is a minute ago: what a person does today is on the page when she opens it
    return offset === 0 && moment > this.now ? this.now - 60_000 : moment;
  }

  /** The Seoul day of a moment: the `today` a device sends. */
  d(at: number): string {
    return seoulDay(at);
  }

  id(prefix: string, at: number): string {
    return `${prefix}_${uuid7(at)}`;
  }

  /** The key of the command that happened at `at`: made then, as the device that wrote it would have made it. */
  key(at: number): string {
    return uuid7(at);
  }

  weekday(offset: number): number {
    return weekdayOf(this.day(offset));
  }

  roll(...parts: ReadonlyArray<number>): number {
    return roll(...parts);
  }

  /** One operation at one moment; a moment that has not come yet is left out. */
  do(
    at: number,
    method: Step["method"],
    path: string,
    label: string,
    body: Record<string, unknown> = {},
  ): void {
    if (at > this.now) return;
    this.steps.push({ at, method, path, body, label });
  }

  /** In the order they happened (the sort is stable, so two at one moment keep their order). */
  script(): Script {
    return { steps: [...this.steps].sort((a, b) => a.at - b.at) };
  }
}
