import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Data, Schema } from "effect";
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
  type TokenMode,
} from "~/shared/api/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";

/**
 * What is read of a make's answer: the value, which is all the page shows. It is in this answer alone, so nothing else
 * of the answer can turn it away.
 */
const MadeToken = Schema.Struct({ secret: Schema.String });
export type MadeToken = typeof MadeToken.Type;
const decodeMade = Schema.decodeUnknownSync(MadeToken);

/** Why a make or a revoke did not go, as the message that says it with what to do next. */
export class TokenFailure extends Data.TaggedError("TokenFailure")<{
  readonly message: string;
  readonly say: Say;
}> {
  constructor(say: Say) {
    super({ message: say(), say });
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
    create: async (name: string, mode: TokenMode): Promise<MadeToken> => {
      try {
        const issued = decodeMade(
          await send(tokensCreate, { id: newId("tok"), name, mode }, uuidv7()),
        );
        void reread();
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
      } catch (error) {
        throw new TokenFailure(reasonOf(error, REVOKE_REASONS, m.tokens_error_revoke));
      } finally {
        void reread();
      }
    },
  };
};
