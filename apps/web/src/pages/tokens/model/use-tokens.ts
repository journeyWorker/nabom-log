import { useQuery, useQueryClient } from "@tanstack/react-query";
import posthog from "posthog-js";
import {
  ApiError,
  call,
  endsSession,
  NetworkError,
  queryKeyOf,
  send,
  tokensCreate,
  tokensDelete,
  tokensList,
  type IssuedToken,
  type TokenMode,
} from "~/shared/api/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { posthogEnabled } from "~/routes/__root.tsx";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";

/** Why a make or a revoke did not go, as the message that says it with what to do next. */
export class TokenFailure extends Error {
  constructor(readonly say: Say) {
    super(say());
  }
}

const reasonOf = (error: unknown, own: Readonly<Record<string, Say>>, fallback: Say): Say => {
  if (error instanceof NetworkError) return own["network"] ?? fallback;
  if (error instanceof ApiError) {
    if (endsSession(error.code)) return own["signedOut"] ?? fallback;
    return own[error.code] ?? fallback;
  }
  return fallback;
};

const CREATE_REASONS: Readonly<Record<string, Say>> = {
  network: m.tokens_error_offline,
  signedOut: m.tokens_error_signed_out,
  TOKEN_CONFLICT: m.tokens_error_limit,
  INPUT_INVALID: m.tokens_error_invalid,
};

const REVOKE_REASONS: Readonly<Record<string, Say>> = {
  network: m.tokens_error_revoke_offline,
  signedOut: m.tokens_error_revoke_signed_out,
  TOKEN_NOT_FOUND: m.tokens_error_revoke_gone,
};

/**
 * The person's access tokens, and the two things done to them. Neither is a write of the outbox: the value of a new
 * token is in the answer, once, so a make goes straight to the server and the value is handed to the one screen that
 * shows it (never to the query cache, which is saved on the device). A list read holds no value.
 */
export const useTokens = () => {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: queryKeyOf(tokensList),
    queryFn: ({ signal }) => call(tokensList, {}, signal),
  });
  const reread = (): Promise<void> => client.invalidateQueries({ queryKey: [tokensList.name] });

  return {
    tokens: query.data?.items,
    isError: query.isError,
    retry: () => void query.refetch(),
    /** Makes a token; the answer holds its value. It throws a {@link TokenFailure} that says why not. */
    create: async (name: string, mode: TokenMode): Promise<IssuedToken> => {
      try {
        const issued = (await send(
          tokensCreate,
          { id: newId("tok"), name, mode },
          uuidv7(),
        )) as IssuedToken;
        void reread();
        if (posthogEnabled) posthog.capture("access_token_created");
        return issued;
      } catch (error) {
        // a limit or a refused name is the list's truth too: read it again
        void reread();
        throw new TokenFailure(reasonOf(error, CREATE_REASONS, m.tokens_error_create));
      }
    },
    /** Revokes a token. Gone already is a TokenFailure too, and the list is read again either way. */
    revoke: async (id: string): Promise<void> => {
      try {
        await send(tokensDelete, { id }, uuidv7());
        if (posthogEnabled) posthog.capture("access_token_revoked");
      } catch (error) {
        throw new TokenFailure(reasonOf(error, REVOKE_REASONS, m.tokens_error_revoke));
      } finally {
        void reread();
      }
    },
  };
};
