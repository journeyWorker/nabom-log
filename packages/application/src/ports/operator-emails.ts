import { Context } from "effect";

/** The emails of the operators (`OPERATOR_EMAILS`), lower-cased. The composition root gives it from the deploy's variable. */
export class OperatorEmails extends Context.Service<OperatorEmails, ReadonlyArray<string>>()(
  "@nabom/application/ports/operator-emails/OperatorEmails",
) {}
