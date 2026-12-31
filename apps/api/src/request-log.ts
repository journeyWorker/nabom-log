/**
 * The line the Worker logs for every request it serves (Workers Logs, docs/agents/telemetry.md): what asked and what it got,
 * so "does it only fail for the installed app on an iPhone" is a query and not a guess. It holds no person: no address, no
 * email, no cookie, no user agent text, no query string. A `401` also says its code and whether a session cookie came,
 * never the cookie. The app says which build it is in `X-Nabom-Client` (`<build>;<contract>;<standalone|browser>`); the
 * browser and the system are the kinds the user agent names.
 */
import { CLIENT_HEADER, REQUEST_ID_HEADER, SESSION_HEADER } from "@nabom/contract";

export type Browser = "edge" | "opera" | "samsung" | "firefox" | "chrome" | "safari" | "other";
export type System = "ios" | "android" | "windows" | "macos" | "chromeos" | "linux" | "other";

/** The first kind the user agent names. Order matters: Chrome's and Safari's own tokens are in most of the others'. */
export const browserOf = (userAgent: string): Browser => {
  if (/\bEdg(?:e|A|iOS)?\//.test(userAgent)) return "edge";
  if (/\bOPR\/|\bOPiOS\//.test(userAgent)) return "opera";
  if (userAgent.includes("SamsungBrowser/")) return "samsung";
  if (/\bFirefox\/|\bFxiOS\//.test(userAgent)) return "firefox";
  if (/\bChrome\/|\bCriOS\//.test(userAgent)) return "chrome";
  if (userAgent.includes("Safari/")) return "safari";
  return "other";
};

export const systemOf = (userAgent: string): System => {
  if (/iPhone|iPad|iPod/.test(userAgent)) return "ios";
  if (userAgent.includes("Android")) return "android";
  if (userAgent.includes("Windows")) return "windows";
  if (userAgent.includes("CrOS")) return "chromeos";
  if (userAgent.includes("Mac OS X")) return "macos";
  if (userAgent.includes("Linux")) return "linux";
  return "other";
};

export interface ClientTag {
  readonly build: string;
  readonly contract: number;
  readonly mode: "standalone" | "browser";
}

/** The tag a request carries, or `undefined` for one that has none or whose value is not one the web app sends. */
export const clientTagOf = (value: string | null): ClientTag | undefined => {
  const [build, contract, mode, ...rest] = (value ?? "").split(";");
  if (
    rest.length > 0 ||
    build === undefined ||
    !/^[0-9a-z][0-9a-z.-]{0,31}$/.test(build) ||
    contract === undefined ||
    !/^\d{1,4}$/.test(contract) ||
    (mode !== "standalone" && mode !== "browser")
  )
    return undefined;
  return { build, contract: Number(contract), mode };
};

/** An id the app made for a request or a session: letters, digits, `-` and `_`, so a line cannot hold anything else. */
const idOf = (value: string | null): string | undefined =>
  value !== null && /^[0-9A-Za-z_-]{8,64}$/.test(value) ? value : undefined;

/**
 * Fields of the log line that name nobody. Names are `snake_case` (docs/agents/tracking-plan.md): `client_*` are the
 * app's own account of itself, `request_id` is the app's id for the request and `server_request_id` the one the answer
 * carries as `meta.requestId`, `session_id` the PostHog session the visit is in.
 */
export const requestLineOf = (request: Request, response: Response, durationMs: number) => {
  const userAgent = request.headers.get("user-agent") ?? "";
  const client = clientTagOf(request.headers.get(CLIENT_HEADER));
  const ids = {
    request_id: idOf(request.headers.get(REQUEST_ID_HEADER)),
    server_request_id: idOf(response.headers.get("x-request-id")),
    session_id: idOf(request.headers.get(SESSION_HEADER)),
  };
  return {
    message: "request",
    method: request.method,
    path: new URL(request.url).pathname,
    status: response.status,
    duration_ms: durationMs,
    client_kind: client === undefined ? "none" : "app",
    ...(client === undefined
      ? {}
      : {
          client_build: client.build,
          client_contract: client.contract,
          client_mode: client.mode,
        }),
    browser: browserOf(userAgent),
    os: systemOf(userAgent),
    ...Object.fromEntries(Object.entries(ids).filter(([, id]) => id !== undefined)),
  };
};

/** The code of a failure answer. The answer goes out as it is, whatever this read comes to. */
const failureCodeOf = async (response: Response): Promise<string | undefined> => {
  try {
    const body = await response.clone().json<{ readonly error?: { readonly code?: string } }>();
    return body?.error?.code;
  } catch (error) {
    // an answer that is no JSON is not one of ours and has no code; any other failure to read it is worth a line
    if (!(error instanceof Error && error.name === "SyntaxError"))
      console.warn({ message: "the code of a refusal was not read", error: String(error) });
    return undefined;
  }
};

/**
 * What the line of a `401` adds, so a login that was lost is told apart from one that ended: the code of the answer, and
 * whether the request came with a session cookie. Nothing of the cookie itself.
 */
const refusedLoginOf = async (request: Request, response: Response) => {
  if (response.status !== 401) return {};
  const code = await failureCodeOf(response);
  return {
    session_cookie: (request.headers.get("cookie") ?? "").includes("session_token="),
    ...(code === undefined ? {} : { failure_code: code }),
  };
};

/** The Worker's `fetch` with its line logged after it: the answer is the app's own, whatever the log does. */
export const logged = async (
  request: Request,
  serve: (request: Request) => Promise<Response>,
  now: () => number,
): Promise<Response> => {
  const started = now();
  const response = await serve(request);
  const durationMs = Math.round(now() - started);
  console.log({
    ...requestLineOf(request, response, durationMs),
    ...(await refusedLoginOf(request, response)),
  });
  return response;
};
