import { HolidaySource, HolidaySourceFailed } from "@nabom/application";
import { Duration, Effect, Layer } from "effect";

/** Google's public holiday calendar of South Korea (`ko.south_korea#holiday@group.v.calendar.google.com`): no account, no key. */
export const HOLIDAY_CALENDAR_URL =
  "https://calendar.google.com/calendar/ical/ko.south_korea%23holiday%40group.v.calendar.google.com/public/basic.ics";

/** What one day's fetch may cost: the real calendar is about 100 KB and answers in a second, so more is not the calendar. */
export interface FetchLimits {
  readonly timeout: Duration.Duration;
  readonly maxBytes: number;
}
export const FETCH_LIMITS: FetchLimits = { timeout: Duration.seconds(10), maxBytes: 512 * 1024 };

/** What takes the calendar: the Worker's `fetch`. `signal` ends the request, and the reading of its body, when the time is up. */
export type FetchCalendar = (
  url: string,
  init: { readonly signal: AbortSignal },
) => Promise<Response>;

const failed = (message: string) => new HolidaySourceFailed({ message });

const decoder = new TextDecoder();

/** The body as text, or nothing when it is larger than `maxBytes`: it is read piece by piece and given up at the limit. */
const readBounded = async (response: Response, maxBytes: number): Promise<string | undefined> => {
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > maxBytes) {
    await response.body?.cancel();
    return undefined;
  }
  const reader = response.body?.getReader();
  if (reader === undefined) return "";
  const pieces: Array<Uint8Array> = [];
  let size = 0;
  for (;;) {
    const piece = await reader.read();
    if (piece.done) break;
    size += piece.value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return undefined;
    }
    pieces.push(piece.value);
  }
  return pieces.map((each) => decoder.decode(each, { stream: true })).join("") + decoder.decode();
};

/** The text of the public calendar. `fetchText` is the Worker's `fetch`; a test passes a calendar of its own. */
export const HolidaySourceGoogle = (
  fetchText: FetchCalendar,
  limits: FetchLimits = FETCH_LIMITS,
): Layer.Layer<HolidaySource> =>
  Layer.succeed(HolidaySource, {
    calendar: Effect.tryPromise({
      try: async (): Promise<string | undefined> => {
        const signal = AbortSignal.timeout(Duration.toMillis(limits.timeout));
        const response = await fetchText(HOLIDAY_CALENDAR_URL, { signal });
        if (!response.ok) throw new Error(`the holiday calendar answered ${response.status}`);
        return readBounded(response, limits.maxBytes);
      },
      catch: (error) =>
        failed(
          error instanceof Error && error.name === "TimeoutError"
            ? `the holiday calendar did not answer in ${Duration.toMillis(limits.timeout)} ms`
            : `the holiday calendar could not be taken: ${error instanceof Error ? error.message : String(error)}`,
        ),
    }).pipe(
      Effect.filterOrFail(
        (text): text is string => text !== undefined,
        () => failed(`the holiday calendar is larger than ${limits.maxBytes} bytes`),
      ),
      Effect.filterOrFail(
        (text) => text.startsWith("BEGIN:VCALENDAR"),
        () => failed("the holiday calendar is not a calendar"),
      ),
    ),
  });
