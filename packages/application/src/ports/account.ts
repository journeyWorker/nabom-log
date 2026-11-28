import type { AccountSpec } from "@nabom/contract";
import type { PortService } from "@nabom/kernel";
import { Context } from "effect";

/** The `account` plugin's published port. */
export class Account extends Context.Service<Account, PortService<typeof AccountSpec>>()(
  "@nabom/application/ports/account",
) {}
