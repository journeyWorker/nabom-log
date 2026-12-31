/** The reads of the `insight` plugin the web sends (`QUERY /v1/insights`). It has no writes. */
import { Insight } from "@nabom/contract";
import { pageOf, read, type ListInput, type Page } from "./operation.ts";

export type { Insight };

export const insightsList = read<ListInput, Page<Insight>>(
  "insights.list",
  "QUERY",
  () => "/v1/insights",
  pageOf(Insight),
);
