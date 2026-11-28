/**
 * What a test of a screen has: the page rendered to HTML with the reads it would hold already in the query cache (a
 * server render runs no effect and asks no one), so what a person would read on it is what the test reads. A read that
 * failed is put in the cache as failed.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

export interface Held {
  readonly key: ReadonlyArray<unknown>;
  readonly data?: unknown;
  /** The read ended with this failure. */
  readonly failed?: Error;
}

export const clientHolding = (held: ReadonlyArray<Held>): QueryClient => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false } },
  });
  for (const each of held) {
    if (each.failed === undefined) client.setQueryData(each.key, each.data);
    else
      client.getQueryCache().build(client, { queryKey: each.key }).setState({
        status: "error",
        error: each.failed,
        fetchStatus: "idle",
        errorUpdateCount: 1,
        fetchFailureCount: 1,
      });
  }
  return client;
};

/** The page as the person reads it: its HTML. */
export const screenOf = (element: ReactElement, held: ReadonlyArray<Held> = []): string =>
  renderToStaticMarkup(
    createElement(QueryClientProvider, { client: clientHolding(held) }, element),
  );

/** The words of a page: its HTML without the tags. */
export const wordsOf = (html: string): string =>
  html
    .replaceAll(/<[^>]*>/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
