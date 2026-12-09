import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

export type OperatorCheck = (
  email: string,
  verified: boolean,
) => Effect.Effect<boolean, StoreFailed>;

export class OperatorPolicy extends Context.Service<
  OperatorPolicy,
  { readonly isOperator: OperatorCheck }
>()("@nabom/application/ports/operator-emails/OperatorPolicy") {}
