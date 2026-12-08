import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { FeedbackKind } from "@nabom/domain";
import { Option, Schema } from "effect";
import { useMemo, useState } from "react";
import { DAILY_LIMIT_CODE } from "~/shared/api/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, type LocalDate, todayOf } from "~/shared/lib/dates.ts";
import { useToday } from "~/shared/lib/day/index.ts";
import { useSingleFlight } from "~/shared/lib/use-single-flight.ts";
import {
  canSendAgain,
  dateOfRecord,
  deleteRejected,
  fullReasonOf,
  inputIdOf,
  kindKeyOf,
  nameOfRecord,
  changeOfRecord,
  rememberedName,
  previewOf,
  resendRejected,
  subjectIdOf,
  useRecordLists,
  writtenTextOf,
  type OutboxRow,
  type PhotoRow,
  type RejectedRow,
} from "~/shared/outbox/index.ts";
import { useSync } from "~/shared/sync/index.ts";
import { showToast } from "~/shared/ui/index.ts";

/** A record as the list draws it: what it was, which day, what was written, and for a refused one why and what can be done. */
export interface RecordView {
  readonly key: string;
  /** The id of a refused one (the key of its actions); a waiting one has none, there is nothing to do with it. */
  readonly rejectedId: number | undefined;
  readonly kind: string;
  /** The day as it is said (`11/25 수`). */
  readonly date: string | undefined;
  /** The day itself, for opening it. */
  readonly day: string | undefined;
  /** What the person named (a title, a routine, an email), or the thing the write is about when it can be found. */
  readonly name: string | undefined;
  /** What the write was going to change in it, as the person says it (`시간 바꾸기`). */
  readonly change: string | undefined;
  /** The first line of the text (the diary's first two). */
  readonly preview: string | undefined;
  /** The whole text, for copying it before the record goes. */
  readonly text: string | undefined;
  readonly reason: string | undefined;
  /**
   * Whether `다시 보내기` is offered (decisions D28): `ready` to press, `tomorrow` for a report the day's limit turned
   * away that is still the day it was sent (the profile's day, which the server counts in): shown off, with what to wait for; none otherwise.
   */
  readonly sendAgain: "ready" | "tomorrow" | undefined;
  /** The small picture of a photo waiting to go. */
  readonly thumbnail: Blob | undefined;
  /** `다시 보내기` was pressed and the record has not gone back among the waiting ones yet. */
  readonly resending: boolean;
}

/** What the reads on the device know by id: the title of a plan item or a repeat, the name of a routine. */
const NAME_OF_READ: Readonly<Record<string, { readonly id: string; readonly name: string }>> = {
  "plan-items.list": { id: "id", name: "title" },
  "plan-series.expand": { id: "seriesId", name: "title" },
  "routines.list": { id: "id", name: "name" },
};

/** The string member `key` of a read's item; none when the item is not an object or the member is not a string. */
const stringAt = (item: unknown, key: string): string | undefined => {
  if (typeof item !== "object" || item === null) return undefined;
  const value: unknown = Object.entries(item).find(([name]) => name === key)?.[1];
  return typeof value === "string" ? value : undefined;
};

/** The `items` of a page a read holds. */
const itemsOf = (data: unknown): ReadonlyArray<unknown> =>
  typeof data === "object" && data !== null && "items" in data && Array.isArray(data.items)
    ? data.items
    : [];

/** What the reads know of a plan item or a routine by its id: its name, and the day a plan item stands on. */
interface Known {
  readonly names: ReadonlyMap<string, string>;
  readonly days: ReadonlyMap<string, string>;
}

/** The day of a plan item that is on one (`placement: { kind: "date", on }`); none for one in 언젠가. */
const dayOfItem = (item: unknown): string | undefined => {
  if (typeof item !== "object" || item === null) return undefined;
  const placement: unknown = Object.entries(item).find(([name]) => name === "placement")?.[1];
  return stringAt(placement, "kind") === "date" ? stringAt(placement, "on") : undefined;
};

const namesRead = (client: QueryClient): Known => {
  const names = new Map<string, string>();
  const days = new Map<string, string>();
  for (const query of client.getQueryCache().findAll()) {
    const operation = query.queryKey[0];
    const fields =
      typeof operation === "string" && Object.hasOwn(NAME_OF_READ, operation)
        ? NAME_OF_READ[operation]
        : undefined;
    if (fields === undefined) continue;
    for (const item of itemsOf(query.state.data)) {
      const id = stringAt(item, fields.id);
      const name = stringAt(item, fields.name);
      if (id !== undefined && name !== undefined) names.set(id, name);
      const day = operation === "plan-items.list" ? dayOfItem(item) : undefined;
      if (id !== undefined && day !== undefined) days.set(id, day);
    }
  }
  return { names, days };
};

const decodeReported = Schema.decodeUnknownOption(Schema.Struct({ kind: FeedbackKind }));

const viewOf = (
  row: OutboxRow | RejectedRow,
  known: Known,
  today: LocalDate,
  extra: {
    readonly key: string;
    readonly rejected?: RejectedRow;
    readonly photo?: PhotoRow | undefined;
    readonly resending?: boolean;
  },
): RecordView => {
  const written = writtenTextOf(row);
  const subject = subjectIdOf(row);
  /* a write that only says "done" names no day: the item it is about does */
  const day = dateOfRecord(row) ?? (subject === undefined ? undefined : known.days.get(subject));
  /* a report is named by what the person chose and the day it was sent, not by the menu row that sent it */
  const reported =
    row.operation === "feedback-reports.create" ? decodeReported(row.input) : Option.none();
  const sentOn = todayOf(new Date(row.createdAt));
  const again = extra.rejected !== undefined && canSendAgain(extra.rejected);
  return {
    key: extra.key,
    rejectedId: extra.rejected?.id,
    kind: Option.isSome(reported)
      ? (reported.value.kind === "idea" ? m.feedback_kind_idea : m.feedback_kind_bug)()
      : kindKeyOf(row.operation)(),
    date:
      day !== undefined
        ? formatShortWeekday(day)
        : Option.isSome(reported)
          ? formatShortWeekday(sentOn)
          : undefined,
    day,
    name:
      nameOfRecord(row) ??
      (subject === undefined ? undefined : (known.names.get(subject) ?? rememberedName(subject))),
    change: changeOfRecord(row),
    preview: written === undefined ? undefined : previewOf(row.operation, written),
    text: written,
    reason: extra.rejected === undefined ? undefined : fullReasonOf(extra.rejected),
    sendAgain: !again
      ? undefined
      : extra.rejected?.code === DAILY_LIMIT_CODE && sentOn === today
        ? "tomorrow"
        : "ready",
    thumbnail: extra.photo?.thumbnail,
    resending: extra.resending === true,
  };
};

/**
 * The list of records of the signed-in person: what waits to go (in the order it goes) and what the server refused
 * (the latest first), and what can be done with a refused one. Another account's rows are never read here, so they
 * can be neither seen nor deleted from this one.
 */
export const useRecords = () => {
  const owner = useViewer().data?.id;
  const client = useQueryClient();
  const { sendNow } = useSync();
  const [attempt, setAttempt] = useState(0);
  /* the records whose `다시 보내기` is under way */
  const [resending, setResending] = useState<ReadonlySet<number>>(new Set());
  const once = useSingleFlight();
  const lists = useRecordLists(owner, attempt);
  const today = useToday();

  const views = useMemo(() => {
    if (lists.status !== "ready") return undefined;
    const known = namesRead(client);
    return {
      waiting: lists.pending.map((row) =>
        viewOf(row, known, today, {
          key: `w${row.seq}`,
          photo: lists.photos.get(inputIdOf(row) ?? ""),
        }),
      ),
      refused: lists.rejected.map((row) =>
        viewOf(row, known, today, {
          key: `r${row.id}`,
          rejected: row,
          resending: row.id !== undefined && resending.has(row.id),
        }),
      ),
    };
  }, [lists, client, today, resending]);

  return {
    status: lists.status,
    waiting: views?.waiting ?? [],
    refused: views?.refused ?? [],
    retry: () => setAttempt((count) => count + 1),
    resend: (id: number) => {
      if (owner === undefined) return;
      // held in the handler too: a second press can come before the first is drawn as waiting
      void once(`resend:${id}`, async () => {
        setResending((was) => new Set(was).add(id));
        try {
          if (!(await resendRejected(owner, id))) return;
          showToast({ message: m.rejected_resent() });
          sendNow();
        } finally {
          setResending((was) => {
            const next = new Set(was);
            next.delete(id);
            return next;
          });
        }
      });
    },
    remove: (id: number) => {
      if (owner !== undefined) void deleteRejected(owner, id);
    },
    copy: (text: string) => {
      void navigator.clipboard.writeText(text).then(
        () => showToast({ message: m.rejected_copied() }),
        () => showToast({ message: m.rejected_copy_failed() }),
      );
    },
  };
};
