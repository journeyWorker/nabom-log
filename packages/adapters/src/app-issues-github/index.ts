import { IssueTracker, IssueTrackerFailed } from "@nabom/application";
import { Clock, Duration, Effect, Layer, Ref, Schema } from "effect";
import { signAppJwt } from "./app-jwt.ts";

/** What this adapter needs to talk to GitHub as an App. `fetch` is the Worker's; a test passes a fake GitHub. */
export interface GithubConfig {
  readonly appId: string;
  readonly installationId: string;
  /** The App's private key as a PKCS#8 PEM. */
  readonly privateKey: string;
  /** `owner/name` of the one repository the App is installed on. */
  readonly repository: string;
  readonly fetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const API = "https://api.github.com";
const PAGE = 100;
/** Pages of issues one search for a marker reads at most: more than a thousand issues since the report is not a day of this app. */
const MAX_PAGES = 10;
/** An installation token is replaced when it has less than this left. */
const TOKEN_MARGIN = Duration.minutes(5);

const InstallationToken = Schema.Struct({ token: Schema.String, expires_at: Schema.String });
const IssueRef = Schema.Struct({
  number: Schema.Int,
  body: Schema.NullOr(Schema.String),
  pull_request: Schema.optionalKey(Schema.Unknown),
});
const IssueList = Schema.Array(IssueRef);
const Created = Schema.Struct({ number: Schema.Int });
const IssueState = Schema.Struct({ state: Schema.Literals(["open", "closed"]) });

const failed = (reason: "unreachable" | "refused", message: string) =>
  new IssueTrackerFailed({ message, reason });

/** GitHub's answer to a request that was not a success: a wait (rate limit, server trouble) is `unreachable`, a no is `refused`. */
const failureOf = (response: Response): IssueTrackerFailed => {
  const waits =
    response.status === 429 ||
    response.status >= 500 ||
    (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0");
  return waits
    ? failed("unreachable", `GitHub answered ${response.status}: wait and ask again`)
    : failed("refused", `GitHub answered ${response.status}`);
};

/**
 * Reports as issues of one GitHub repository, through a GitHub App (ADR 0013): an RS256 JWT asks for an installation token,
 * and the token (an hour long, kept in memory until the last minutes) does the work. Nothing of a report is in an error.
 */
export const IssueTrackerGithub = (config: GithubConfig): Layer.Layer<IssueTracker> =>
  Layer.effect(
    IssueTracker,
    Effect.gen(function* () {
      const cached = yield* Ref.make<
        { readonly token: string; readonly expiresAt: number } | undefined
      >(undefined);

      const send = Effect.fn("IssueTrackerGithub.send")(function* (
        method: "GET" | "POST",
        path: string,
        authorization: string,
        body?: unknown,
      ) {
        const response = yield* Effect.tryPromise({
          try: () =>
            config.fetch(`${API}${path}`, {
              method,
              headers: {
                accept: "application/vnd.github+json",
                authorization: `Bearer ${authorization}`,
                "x-github-api-version": "2022-11-28",
                "user-agent": "nabom-log",
                ...(body === undefined ? {} : { "content-type": "application/json" }),
              },
              ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            }),
          catch: () => failed("unreachable", "GitHub did not answer"),
        });
        if (!response.ok) return yield* failureOf(response);
        return yield* Effect.tryPromise({
          try: () => response.json(),
          catch: () => failed("unreachable", "GitHub's answer did not read"),
        });
      });

      const decode =
        <S extends Schema.Decoder<unknown>>(schema: S) =>
        (json: unknown) =>
          Schema.decodeUnknownEffect(schema)(json).pipe(
            Effect.mapError(() => failed("unreachable", "GitHub's answer is not what was asked")),
          );

      const tokenOf = Effect.fn("IssueTrackerGithub.token")(function* () {
        const now = yield* Clock.currentTimeMillis;
        const held = yield* Ref.get(cached);
        if (held !== undefined && held.expiresAt - now > Duration.toMillis(TOKEN_MARGIN))
          return held.token;
        const jwt = yield* signAppJwt(config.appId, config.privateKey, Math.floor(now / 1000));
        const minted = yield* send(
          "POST",
          `/app/installations/${config.installationId}/access_tokens`,
          jwt,
        ).pipe(Effect.flatMap(decode(InstallationToken)));
        const expiresAt = Date.parse(minted.expires_at);
        yield* Ref.set(cached, { token: minted.token, expiresAt });
        return minted.token;
      });

      const api = Effect.fn("IssueTrackerGithub.api")(function* (
        method: "GET" | "POST",
        path: string,
        body?: unknown,
      ) {
        return yield* send(method, path, yield* tokenOf(), body);
      });

      return IssueTracker.of({
        configured: true,
        authorize: tokenOf().pipe(Effect.asVoid),
        find: Effect.fn("IssueTrackerGithub.find")(function* (marker, since) {
          const from = new Date(since).toISOString();
          for (let page = 1; page <= MAX_PAGES; page += 1) {
            const issues = yield* api(
              "GET",
              `/repos/${config.repository}/issues?labels=from-app&state=all&since=${encodeURIComponent(from)}&sort=created&direction=desc&per_page=${PAGE}&page=${page}`,
            ).pipe(Effect.flatMap(decode(IssueList)));
            const found = issues.find(
              (issue) => issue.pull_request === undefined && issue.body?.includes(marker) === true,
            );
            if (found !== undefined) return found.number;
            if (issues.length < PAGE) return undefined;
          }
          return yield* failed("unreachable", "more issues since the report than one search reads");
        }),
        create: Effect.fn("IssueTrackerGithub.create")(function* (issue) {
          const created = yield* api("POST", `/repos/${config.repository}/issues`, {
            title: issue.title,
            body: issue.body,
            labels: issue.labels,
          }).pipe(Effect.flatMap(decode(Created)));
          return created.number;
        }),
        stateOf: Effect.fn("IssueTrackerGithub.stateOf")(function* (number) {
          const issue = yield* api("GET", `/repos/${config.repository}/issues/${number}`).pipe(
            Effect.flatMap(decode(IssueState)),
          );
          return issue.state;
        }),
      });
    }),
  );

/** The tracker of a deployment that has no credentials for one: it says so, and every call is refused. */
export const IssueTrackerUnset: Layer.Layer<IssueTracker> = Layer.succeed(
  IssueTracker,
  IssueTracker.of({
    configured: false,
    authorize: Effect.fail(failed("refused", "no GitHub App is set up on this server")),
    find: Effect.fn("IssueTrackerUnset.find")(() =>
      Effect.fail(failed("refused", "no GitHub App is set up on this server")),
    ),
    create: Effect.fn("IssueTrackerUnset.create")(() =>
      Effect.fail(failed("refused", "no GitHub App is set up on this server")),
    ),
    stateOf: Effect.fn("IssueTrackerUnset.stateOf")(() =>
      Effect.fail(failed("refused", "no GitHub App is set up on this server")),
    ),
  }),
);
