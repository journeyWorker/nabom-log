import { useQuery } from "@tanstack/react-query";
import { FeedbackKind, firstLineOf } from "@nabom/domain";
import { Option, Schema } from "effect";
import { useMemo } from "react";
import { call, feedbackReportsList, queryKeyOf, type FeedbackReport } from "~/shared/api/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { usePendingRows, useSettlingRows, type OutboxRow } from "~/shared/outbox/index.ts";

const Written = Schema.Struct({ id: Schema.String, kind: FeedbackKind, text: Schema.String });
const decodeWritten = Schema.decodeUnknownOption(Written);

/**
 * A report of the list: `waiting` when it is still on the device, not yet up on the server. `text` is all that was
 * written, known only while the device holds the write: the server's list gives the first line and no more.
 */
export type ShownReport = FeedbackReport & { readonly waiting?: true; readonly text?: string };

/** A report the device holds as a write: on the list at once, `sent` once the server has it. */
const writtenReport = (row: OutboxRow, waiting: boolean): ShownReport | undefined => {
  if (row.operation !== "feedback-reports.create") return undefined;
  const written = decodeWritten(row.input);
  return Option.isNone(written)
    ? undefined
    : {
        id: written.value.id,
        kind: written.value.kind,
        firstLine: firstLineOf(written.value.text),
        text: written.value.text.trim(),
        createdAt: row.createdAt,
        state: "sent",
        ...(waiting ? { waiting: true as const } : {}),
      };
};

/**
 * The reports this person sent, the latest first in the order the server gave them, with those still on the device
 * (waiting for a connection or for the server) on top, `올리는 중` until the server has them: a report written with no
 * connection is on the list the moment it is written, and is not `보냄` before the server took it.
 */
export const useSentReports = () => {
  const owner = useViewer().data?.id;
  const queryKey = queryKeyOf(feedbackReportsList);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => call(feedbackReportsList, {}, signal),
    /* the server reads the issues' state when the list is asked for: opening the list asks, however recent the last answer is */
    staleTime: 0,
    refetchOnMount: "always",
  });
  const pending = usePendingRows(owner);
  const settling = useSettlingRows(owner, [queryKey]);
  const waiting = useMemo(
    () =>
      [
        ...settling.flatMap((row) => writtenReport(row, false) ?? []),
        ...pending.flatMap((row) => writtenReport(row, true) ?? []),
      ].toReversed(),
    [pending, settling],
  );
  const served = query.data?.items;
  const reports = useMemo((): ReadonlyArray<ShownReport> | undefined => {
    if (served === undefined) return waiting.length > 0 ? waiting : undefined;
    const known = new Set(served.map((report) => report.id));
    return [...waiting.filter((report) => !known.has(report.id)), ...served];
  }, [served, waiting]);
  return {
    reports,
    /** A state could not be read this time (for whatever cause: nothing a person can do): the states shown are the last ones known. */
    unread: served?.some((report) => report.unread !== undefined) === true,
    isError: query.isError,
    /** The list is being read now (the first time or again). */
    reading: query.isFetching,
    isPending: reports === undefined && !query.isError,
    /* a press while the read is under way joins it: it is not asked again */
    retry: () => void query.refetch({ cancelRefetch: false }),
  };
};
