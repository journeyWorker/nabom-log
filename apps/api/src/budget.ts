/**
 * The outgoing requests of one Cron run. A Worker on the free plan may make 50 subrequests in one invocation, and one
 * run takes forecasts (a short-term forecast is up to three pages), the zone list, the public holidays and sends a notice
 * to each device: counted as calls of the weather service they would pass 50 with three or four devices. Every outgoing
 * `fetch` of the run is counted here, whoever makes it, and the weather and the rest may not take the last
 * {@link PUSH_RESERVE} of them: the notices are what a person is waiting for.
 *
 * A request that is not part of a run (a person's) is not counted: its own invocation has its own 50.
 */
export type FetchKind = "weather" | "other" | "push";

/** The subrequests of one invocation on the free plan. */
export const SUBREQUEST_LIMIT = 50;
/** What only the notices may use. */
export const PUSH_RESERVE = 12;

export interface Budget {
  /** A Cron run begins: the count starts again, and requests are counted until `end`. */
  readonly begin: () => void;
  readonly end: () => void;
  /** Whether a request of this kind may go; if it may, it is counted. */
  readonly take: (kind: FetchKind) => boolean;
  readonly used: () => number;
}

export const makeBudget = (limit = SUBREQUEST_LIMIT, reserve = PUSH_RESERVE): Budget => {
  let running = false;
  let used = 0;
  return {
    begin: () => {
      running = true;
      used = 0;
    },
    end: () => {
      running = false;
    },
    take: (kind) => {
      if (!running) return true;
      const ceiling = kind === "push" ? limit : limit - reserve;
      if (used >= ceiling) return false;
      used += 1;
      return true;
    },
    used: () => used,
  };
};

/** The same `fetch`, counted: past the budget the request is not made and fails as a request that did not get through. */
export const counted =
  <Args extends ReadonlyArray<unknown>, Answer>(
    budget: Budget,
    kind: FetchKind,
    run: (...args: Args) => Promise<Answer>,
  ) =>
  (...args: Args): Promise<Answer> =>
    budget.take(kind)
      ? run(...args)
      : Promise.reject(new Error("the outgoing requests of this run are used up"));
