import { LoginRenewalSink } from "@nabom/application";
import { Context } from "effect";

/**
 * `serve`, with what reading the request's login renewed put on its answer, whatever the answer is (a document, a file, a
 * failure): the first request after an hour renews the session, and any route can be that request (ADR 0009 decision 8).
 * Each string goes as its own `Set-Cookie`, never joined.
 */
export const withLoginRenewal =
  (serve: (request: Request, context: Context.Context<never>) => Promise<Response>) =>
  async (request: Request): Promise<Response> => {
    const renewed: Array<string> = [];
    const answer = await serve(
      request,
      Context.make(LoginRenewalSink, { record: (given) => void renewed.push(...given) }),
    );
    if (renewed.length === 0) return answer;
    const headers = new Headers(answer.headers);
    for (const cookie of renewed) headers.append("set-cookie", cookie);
    return new Response(answer.body, {
      status: answer.status,
      statusText: answer.statusText,
      headers,
    });
  };
