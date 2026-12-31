import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { Option } from "effect";

/**
 * Puts a write's answer where its read looks, so the screen has it at once. An answer that does not decode is not put
 * there: the read asks the server for it.
 */
export const putAnswer = <A>(
  client: QueryClient,
  key: QueryKey,
  answer: Option.Option<A>,
): void => {
  if (Option.isSome(answer)) client.setQueryData(key, answer.value);
  else void client.invalidateQueries({ queryKey: key });
};
