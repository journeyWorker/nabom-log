/** What a month reads: the plans, the routine stickers and the day records. One of them failing is a month that could not be read. */
export type ReadStatus = "pending" | "error" | "success";

export const monthReadFailed = (...statuses: ReadonlyArray<ReadStatus>): boolean =>
  statuses.includes("error");

/** The reads that failed, in the order given: the ones to read again. */
export const failedIndexes = (...statuses: ReadonlyArray<ReadStatus>): ReadonlyArray<number> =>
  statuses.flatMap((status, index) => (status === "error" ? [index] : []));
