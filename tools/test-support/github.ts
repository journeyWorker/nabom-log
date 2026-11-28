/**
 * A GitHub for tests: the four calls the issue tracker adapter makes, in memory. It checks what GitHub would check: the
 * App's JWT is signed with the App's key (RS256, ten minutes at most) and an installation token is needed for the rest.
 * Tests only. `down` makes every call fail the way a network does; `lose` makes the next issue be made and its answer lost.
 */
import { Buffer } from "node:buffer";
import { createVerify, generateKeyPairSync } from "node:crypto";

export interface FakeIssue {
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly labels: ReadonlyArray<string>;
  state: "open" | "closed";
  readonly createdAt: number;
}

export interface FakeGithub {
  readonly appId: string;
  readonly installationId: string;
  readonly repository: string;
  /** The App's private key as a PKCS#8 PEM. */
  readonly privateKey: string;
  readonly issues: Array<FakeIssue>;
  /** `<METHOD> <path>` of every call that reached it. */
  readonly calls: Array<string>;
  /** Every call fails as a network does. */
  down: boolean;
  /** Every call is answered with this status (a refusal, a rate limit). */
  answer: number | undefined;
  /** The next issue is made and the answer to it is lost. */
  lose: boolean;
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const text = (value: ArrayBuffer | Uint8Array): string => Buffer.from(value).toString("utf8");

const jwtIsValid = (
  jwt: string,
  publicKeyPem: string,
  appId: string,
  nowSeconds: number,
): boolean => {
  const [header, payload, signature] = jwt.split(".");
  if (header === undefined || payload === undefined || signature === undefined) return false;
  const verified = createVerify("RSA-SHA256")
    .update(`${header}.${payload}`)
    .verify(publicKeyPem, Buffer.from(signature, "base64url"));
  const claims: unknown = JSON.parse(text(Buffer.from(payload, "base64url")));
  if (typeof claims !== "object" || claims === null) return false;
  const { iss, iat, exp } = claims as Record<string, unknown>;
  return (
    verified &&
    iss === appId &&
    typeof iat === "number" &&
    typeof exp === "number" &&
    exp > nowSeconds &&
    exp - iat <= 600
  );
};

export const startFakeGithub = (now: () => number): FakeGithub => {
  const pair = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  const github: FakeGithub = {
    appId: "123456",
    installationId: "7654321",
    repository: "owner/private-repo",
    privateKey: pair.privateKey,
    issues: [],
    calls: [],
    down: false,
    answer: undefined,
    lose: false,
    fetch: async (input, init) => {
      const url = new URL(input);
      const method = init?.method ?? "GET";
      github.calls.push(`${method} ${url.pathname}`);
      if (github.down) throw new TypeError("fetch failed");
      if (github.answer !== undefined) return new Response("{}", { status: github.answer });
      const headers = new Headers(init?.headers);
      const bearer = headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
      if (url.pathname === `/app/installations/${github.installationId}/access_tokens`) {
        if (method !== "POST" || !jwtIsValid(bearer, pair.publicKey, github.appId, now() / 1000))
          return new Response("{}", { status: 401 });
        return Response.json(
          { token: "ghs_test_token", expires_at: new Date(now() + 3_600_000).toISOString() },
          { status: 201 },
        );
      }
      if (bearer !== "ghs_test_token") return new Response("{}", { status: 401 });
      const prefix = `/repos/${github.repository}/issues`;
      if (url.pathname === prefix && method === "GET") {
        const label = url.searchParams.get("labels");
        const since = Date.parse(url.searchParams.get("since") ?? "1970-01-01T00:00:00Z");
        const per = Number(url.searchParams.get("per_page") ?? "30");
        const page = Number(url.searchParams.get("page") ?? "1");
        const matching = github.issues
          .filter(
            (issue) => (label === null || issue.labels.includes(label)) && issue.createdAt >= since,
          )
          .toReversed();
        return Response.json(matching.slice((page - 1) * per, page * per));
      }
      if (url.pathname === prefix && method === "POST") {
        const sent: unknown = JSON.parse(typeof init?.body === "string" ? init.body : "{}");
        if (typeof sent !== "object" || sent === null) return new Response("{}", { status: 422 });
        const { title, body, labels } = sent as Record<string, unknown>;
        if (typeof title !== "string" || typeof body !== "string" || !Array.isArray(labels))
          return new Response("{}", { status: 422 });
        const issue: FakeIssue = {
          number: github.issues.length + 1,
          title,
          body,
          labels: labels.map(String),
          state: "open",
          createdAt: now(),
        };
        github.issues.push(issue);
        if (github.lose) {
          github.lose = false;
          throw new TypeError("fetch failed");
        }
        return Response.json(issue, { status: 201 });
      }
      const one = new RegExp(`^${prefix}/(\\d+)$`).exec(url.pathname);
      if (one !== null && method === "GET") {
        const issue = github.issues.find((each) => each.number === Number(one[1]));
        return issue === undefined ? new Response("{}", { status: 404 }) : Response.json(issue);
      }
      return new Response("{}", { status: 404 });
    },
  };
  return github;
};
