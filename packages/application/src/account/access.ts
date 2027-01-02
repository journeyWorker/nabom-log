import { AccessDenied } from "@nabom/contract";
import type { Call, OperationEffect } from "@nabom/kernel";
import { Effect } from "effect";
import type { Authenticated } from "../ports/authenticator.ts";

/** What an operation says of itself that decides who may run it. */
export interface Admission {
  readonly effect: OperationEffect;
  readonly audience: ReadonlyArray<"anyone" | "member" | "operator">;
}

/**
 * Whether the person the request names may run the operation, and as whom. One rule for every surface that carries a
 * token (HTTP, MCP): an operation of operators is theirs only, and a token is never an operator's; a token of `read`
 * mode runs reads only. The person is the token's owner and no one else.
 */
export const admit = Effect.fn("Access.admit")(function* (
  operation: Admission,
  who: Authenticated,
): Effect.fn.Return<Call["principal"], AccessDenied> {
  if (!operation.audience.includes("member") && !who.operator)
    return yield* new AccessDenied({ message: "only an operator may do this" });
  if (who.token !== undefined && who.token.mode === "read" && operation.effect !== "read")
    return yield* new AccessDenied({
      message:
        "this token only reads: make a token that reads and writes in the settings of the app to change anything",
    });
  if (who.token !== undefined) return { id: who.id, token: who.token.id };
  return who.login === undefined ? { id: who.id } : { id: who.id, login: who.login };
});
