/** The reads of the `insight` plugin the web sends (`QUERY /v1/insights`). It has no writes. */
import type { Insight } from "@nabom/contract";
import { read, type ListInput, type Page } from "./operation.ts";

export type { Insight };

export const insightsList = read<ListInput, Page<Insight>>(
  "insights.list",
  "QUERY",
  () => "/v1/insights",
);
