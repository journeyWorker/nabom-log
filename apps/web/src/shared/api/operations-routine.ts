/** The operations of the `routine` plugin the web sends (routines, stickers, rest periods) and the reads of them. */
import { RestPeriod, Routine, Sticker } from "@nabom/contract";
import type {
  ArchiveRoutine,
  EndRestPeriod,
  ExtendRestPeriod,
  NewRestPeriod,
  NewRoutine,
  NewSticker,
  ReorderRoutines,
  RoutineChange,
  StickerRef,
} from "@nabom/contract";
import { asText, pageOf, read, write, type ListInput, type Page } from "./operation.ts";

export const routinesList = read<ListInput, Page<Routine>>(
  "routines.list",
  "QUERY",
  () => "/v1/routines",
  pageOf(Routine),
);
export const stickersList = read<ListInput, Page<Sticker>>(
  "stickers.list",
  "QUERY",
  () => "/v1/stickers",
  pageOf(Sticker),
);
export const restPeriodsList = read<ListInput, Page<RestPeriod>>(
  "rest-periods.list",
  "QUERY",
  () => "/v1/rest-periods",
  pageOf(RestPeriod),
);

const routinesCreate = write<NewRoutine>(
  "routines.create",
  "POST",
  () => "/v1/routines",
  (i) => i,
);
const routinesUpdate = write<RoutineChange>(
  "routines.update",
  "PATCH",
  (i) => `/v1/routines/${asText(i.id)}`,
  ({ name, color, days, today }) => ({ name, color, days, today }),
);
const routinesArchive = write<ArchiveRoutine>(
  "routines.archive",
  "POST",
  (i) => `/v1/routines/${asText(i.id)}/archive`,
  ({ today }) => ({ today }),
);
const routinesReorder = write<ReorderRoutines>(
  "routines.reorder",
  "POST",
  () => "/v1/routines/reorder",
  (i) => i,
);

const stickersCreate = write<NewSticker>(
  "stickers.create",
  "POST",
  () => "/v1/stickers",
  (i) => i,
);
const stickersDelete = write<StickerRef>(
  "stickers.delete",
  "DELETE",
  (i) => `/v1/stickers/${asText(i.id)}`,
);

const restPeriodsCreate = write<NewRestPeriod>(
  "rest-periods.create",
  "POST",
  () => "/v1/rest-periods",
  (i) => i,
);
const restPeriodsEnd = write<EndRestPeriod>(
  "rest-periods.end",
  "POST",
  (i) => `/v1/rest-periods/${asText(i.id)}/end`,
  ({ today }) => ({ today }),
);
const restPeriodsExtend = write<ExtendRestPeriod>(
  "rest-periods.extend",
  "POST",
  (i) => `/v1/rest-periods/${asText(i.id)}/extend`,
  ({ reviewOn, today }) => ({ reviewOn, today }),
);

export const ROUTINE_WRITES = {
  "routines.create": routinesCreate,
  "routines.update": routinesUpdate,
  "routines.archive": routinesArchive,
  "routines.reorder": routinesReorder,
  "stickers.create": stickersCreate,
  "stickers.delete": stickersDelete,
  "rest-periods.create": restPeriodsCreate,
  "rest-periods.end": restPeriodsEnd,
  "rest-periods.extend": restPeriodsExtend,
} as const;
