/** The read of the `holiday` plugin the web sends (`QUERY /v1/holidays`): the red days of South Korea. It has no writes. */
import { Holiday } from "@nabom/contract";
import { pageOf, read, type ListInput, type Page } from "./operation.ts";

export type { Holiday };

export const holidaysList = read<ListInput, Page<Holiday>>(
  "holidays.list",
  "QUERY",
  () => "/v1/holidays",
  pageOf(Holiday),
);
