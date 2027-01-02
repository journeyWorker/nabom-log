/**
 * The operations of the `account` plugin's access tokens and logins the web sends: a list, a make and a revoke of the
 * tokens, and a list and an end of the logins. The inputs are the contract's own types (`import type`); the paths follow
 * its routes (ADR 0003), and `test/token-operations.test.ts` holds each to them.
 *
 * Neither `tokens.create` nor `tokens.delete` is a write of the outbox (`WRITE_OPERATIONS` has neither). The value of a
 * token is in the answer of the make, once: a person who sees it is there when it is asked for, it is not kept to be
 * sent later (the outbox would hold its input, and an answer nobody saw would be a token nobody can use). With no
 * connection neither can begin, and the screen says so. They are sent with `send`, which carries the `Idempotency-Key`.
 * Nor is `logins.delete`: a lost phone must not look logged out while the server has not heard it.
 */
import {
  AccessToken,
  type IssuedToken,
  Login,
  type LoginRef,
  type NewToken,
  type TokenMode,
  type TokenRef,
} from "@nabom/contract";
import { asText, pageOf, read, write, type ListInput, type Page } from "./operation.ts";

export type { AccessToken, IssuedToken, Login, LoginRef, NewToken, TokenMode, TokenRef };

export const tokensList = read<ListInput, Page<AccessToken>>(
  "tokens.list",
  "GET",
  () => "/v1/tokens",
  pageOf(AccessToken),
);

export const tokensCreate = write<NewToken>(
  "tokens.create",
  "POST",
  () => "/v1/tokens",
  (input) => input,
);

export const tokensDelete = write<TokenRef>(
  "tokens.delete",
  "DELETE",
  (input) => `/v1/tokens/${asText(input.id)}`,
);

export const loginsList = read<ListInput, Page<Login>>(
  "logins.list",
  "GET",
  () => "/v1/logins",
  pageOf(Login),
);

export const loginsDelete = write<LoginRef>(
  "logins.delete",
  "DELETE",
  (input) => `/v1/logins/${asText(input.id)}`,
);
