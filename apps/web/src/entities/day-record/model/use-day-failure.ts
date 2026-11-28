import { useDayPhotos, useDayRecord, useEmotions } from "./use-reads.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";

/**
 * Whether the reads the sections of a day (감정, 한 줄, 사진, 일기) stand on cannot be answered, and the one thing to do
 * about it. The sections leave their places empty then: the page says it once, below them (the same reads are the ones
 * the sections make, so asking here costs no request). Offline, a read that never began is a read that cannot be answered.
 */
export const useDayRecordFailure = (
  date: LocalDate,
  online: boolean,
): { readonly failed: boolean; readonly retry: () => void } => {
  const reads = [useEmotions(), useDayRecord(date), useDayPhotos(date)];
  return {
    failed: reads.some((read) => read.status === "error" || (read.status === "pending" && !online)),
    retry: () => {
      for (const read of reads) if (read.status !== "success") read.refetch();
    },
  };
};
