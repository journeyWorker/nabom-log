import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { FeedbackKind } from "@nabom/domain";
import { DateTime, Effect, Option, Schema } from "effect";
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
  type RejectedRow,
} from "~/shared/outbox/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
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
  /** The small picture of a photo write that is not the line of a photo to add (`photo`). */
  readonly thumbnail: Blob | undefined;
  /** The line of a photo to add (`사진 붙이기`): which photo of which day it is, told and acted on as the day does. */
  readonly photo: { readonly id: string; readonly day: LocalDate } | undefined;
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
    readonly thumbnail?: Blob | undefined;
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
  const sentOn = todayOf(DateTime.toDateUtc(DateTime.makeUnsafe(row.createdAt)));
  const again = extra.rejected !== undefined && canSendAgain(extra.rejected);
  const id = row.operation === "photos.attach" ? inputIdOf(row) : undefined;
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
    thumbnail: extra.thumbnail,
    photo: id === undefined || day === undefined ? undefined : { id, day },
    resending: extra.resending === true,
  };
};

export interface Lines {
  readonly waiting: ReadonlyArray<RecordView>;
  readonly refused: ReadonlyArray<RecordView>;
}

/** What the person did with the photos of the lines since the list was opened. */
interface Acted {
  readonly erased: ReadonlySet<string>;
  /** The pictures another one took the place of: the device's answer may still have them for a moment. */
  readonly replaced: ReadonlySet<string>;
}

/** The list of one person, as it is held while it is open. */
interface Kept extends Acted {
  readonly owner: string | undefined;
  /** The device's answer `lines` were laid from; none once the person did something, so they are laid again. */
  readonly views: Lines | undefined;
  readonly lines: Lines | undefined;
}

/** What is held of a list that has just been opened. */
const NOTHING_KEPT: Kept = {
  owner: undefined,
  views: undefined,
  lines: undefined,
  erased: new Set(),
  replaced: new Set(),
};

/**
 * The lines as the list holds them, one for each photo: its line stays in the part and the place where the list first
 * showed it, whatever the sending does (it goes up, the server refuses it, another picture takes its place), until the
 * list is opened again or the person erases it. Every other record is where the device has it now. Laid over its own
 * answer it gives the same.
 */
const linesOver = (held: Lines | undefined, now: Lines, { erased, replaced }: Acted): Lines => {
  const photos = new Map(
    [...now.waiting, ...now.refused].flatMap((view) =>
      view.photo === undefined ? [] : [[view.photo.id, view] as const],
    ),
  );
  /* the photos that have their line */
  const drawn = new Set(
    held === undefined
      ? []
      : [...held.waiting, ...held.refused].flatMap((view) => view.photo?.id ?? []),
  );
  const part = (
    before: ReadonlyArray<RecordView>,
    after: ReadonlyArray<RecordView>,
    newestFirst: boolean,
  ): ReadonlyArray<RecordView> => {
    const rest = new Map(
      after.flatMap((view) => (view.photo === undefined ? [[view.key, view] as const] : [])),
    );
    const stayed = before.flatMap((view): ReadonlyArray<RecordView> => {
      if (view.photo === undefined) {
        const fresh = rest.get(view.key);
        rest.delete(view.key);
        return fresh === undefined ? [] : [fresh];
      }
      const fresh = photos.get(view.photo.id);
      if (fresh !== undefined) return [{ ...fresh, key: view.key }];
      return erased.has(view.photo.id) ? [] : [view];
    });
    const came = after.flatMap((view): ReadonlyArray<RecordView> => {
      if (view.photo === undefined) return rest.has(view.key) ? [view] : [];
      const { id } = view.photo;
      if (drawn.has(id) || replaced.has(id)) return [];
      drawn.add(id);
      return [{ ...view, key: `p:${id}` }];
    });
    return newestFirst ? [...came, ...stayed] : [...stayed, ...came];
  };
  return {
    waiting: part(held?.waiting ?? [], now.waiting, false),
    refused: part(held?.refused ?? [], now.refused, true),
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
  /* what the list holds of the photos' lines, and what the person did to them: all of one person's, and let go with them */
  const [kept, setKept] = useState(NOTHING_KEPT);
  /* a line is told what the person did with it: the lines are laid again */
  const edit = (change: (now: Kept) => Partial<Kept>): void => {
    setKept((now) => (now.owner === owner ? { ...now, ...change(now), views: undefined } : now));
  };

  const views = useMemo(() => {
    if (lists.status !== "ready") return undefined;
    const known = namesRead(client);
    /* for a moment after another account signs in the store's answer is still the last person's: none of it is theirs */
    const own = (row: OutboxRow | RejectedRow): boolean => row.owner === owner;
    return {
      waiting: lists.pending.filter(own).map((row) =>
        viewOf(row, known, today, {
          key: `w${row.seq}`,
          thumbnail: lists.thumbnails.get(inputIdOf(row) ?? ""),
        }),
      ),
      refused: lists.rejected.filter(own).map((row) =>
        viewOf(row, known, today, {
          key: `r${row.id}`,
          rejected: row,
          resending: row.id !== undefined && resending.has(row.id),
        }),
      ),
    };
  }, [lists, client, owner, today, resending]);
  const mine = kept.owner === owner ? kept : { ...NOTHING_KEPT, owner };
  const held =
    views === undefined || mine.views === views
      ? mine
      : { ...mine, views, lines: linesOver(mine.lines, views, mine) };
  if (held !== kept) setKept(held);
  const lines = views === undefined ? undefined : held.lines;

  return {
    status: lists.status,
    waiting: lines?.waiting ?? [],
    refused: lines?.refused ?? [],
    /** The person erases the photo `id`: its line folds once the device has let it go. */
    erasing: (id: string) => {
      edit(({ erased }) => ({ erased: new Set(erased).add(id) }));
    },
    /** `to` stands where the photo `from` stood: so does its line. */
    replaced: (from: string, to: string) => {
      const swap = (part: ReadonlyArray<RecordView>): ReadonlyArray<RecordView> =>
        part
          .filter((view) => view.photo?.id !== to)
          .map((view) =>
            view.photo?.id === from ? { ...view, photo: { ...view.photo, id: to } } : view,
          );
      edit(({ lines: drawn, replaced }) => ({
        replaced: new Set(replaced).add(from),
        lines:
          drawn === undefined
            ? undefined
            : { waiting: swap(drawn.waiting), refused: swap(drawn.refused) },
      }));
    },
    retry: () => setAttempt((count) => count + 1),
    resend: (id: number) => {
      if (owner === undefined) return;
      // held in the handler too: a second press can come before the first is drawn as waiting
      void once(`resend:${id}`, () =>
        runBrowser(
          Effect.gen(function* () {
            setResending((was) => new Set(was).add(id));
            yield* Effect.ensuring(
              Effect.gen(function* () {
                if (!(yield* tryPromise(() => resendRejected(owner, id)))) return;
                showToast({ message: m.rejected_resent() });
                sendNow();
              }),
              Effect.sync(() => {
                setResending((was) => {
                  const next = new Set(was);
                  next.delete(id);
                  return next;
                });
              }),
            );
          }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
        ),
      );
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
