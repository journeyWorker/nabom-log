import {
  InputInvalid,
  OperationExpired,
  OperationReused,
  StoreFailed,
  StoreUnavailable,
} from "@nabom/kernel";
import { AuthExpired, AuthRequired, MemberDenied } from "./errors.ts";

/** What every operation of a signed-in person may end in before it runs: no login, a login that ended, no invite. */
export const AUTH_ERRORS = [AuthRequired, AuthExpired, MemberDenied] as const;

/** What the idempotency key of a write may end in (ADR 0003 decision 16). */
export const KEY_ERRORS = [
  InputInvalid,
  OperationReused,
  OperationExpired,
  StoreUnavailable,
] as const;

/** What a read or write may end in when the store does not answer. */
export const STORE_ERRORS = [StoreFailed] as const;
