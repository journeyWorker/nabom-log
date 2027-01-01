import { FeedbackKind } from "@nabom/domain";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { DateTime, Effect, Option, Schema } from "effect";
import { useEffect, useRef, useState } from "react";
import { DAILY_LIMIT_CODE, feedbackReportsList } from "~/shared/api/index.ts";
import type { FeedbackContext, NewFeedbackReport } from "~/shared/api/index.ts";
import { type LocalDate, todayOf } from "~/shared/lib/dates.ts";
import { useViewer, viewerStays } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { useToday } from "~/shared/lib/day/index.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";
import { useSingleFlight } from "~/shared/lib/use-single-flight.ts";
import {
  deleteRejected,
  refusedRows,
  sendDirect,
  usePageDraft,
  usePendingRows,
  useRejectedRows,
  writtenTextOf,
} from "~/shared/outbox/index.ts";
import {
  encodeJsonSync,
  forkBrowser,
  logWarn,
  runBrowser,
  tryPromise,
} from "~/shared/runtime/index.ts";
import { useSync } from "~/shared/sync/index.ts";
import { showToast } from "~/shared/ui/index.ts";
import { buildContext } from "./context.ts";
import { BLANK_REPORT, FeedbackFields } from "./drafts.ts";
import { screenBeforeMenu } from "./screen.ts";
import { Event, telemetry } from "~/shared/telemetry/index.ts";

/** A report the server refused for the day's limit, with the words kept so nothing the person wrote is lost. */
export interface KeptReport {
  readonly id: number;
  readonly kind: FeedbackKind | undefined;
  readonly text: string;
}

const decodeKept = Schema.decodeUnknownOption(Schema.Struct({ kind: FeedbackKind }));

const usePersisted = (): boolean => {
  const [persisted, setPersisted] = useState(false);
  useEffect(() => {
    const storage = navigator.storage;
    if (storage?.persisted === undefined) return;
    return forkBrowser(
      tryPromise(() => storage.persisted()).pipe(
        Effect.tap((value) => Effect.sync(() => setPersisted(value))),
        Effect.catchTag("BrowserOperationError", ({ cause }) =>
          Effect.sync(() => {
            logWarn("storage.persisted check failed", cause);
          }),
        ),
      ),
    );
  }, []);
  return persisted;
};

/** One report as it was sent: the same id and key on every try of the same words, so the server holds one report. */
interface Attempt {
  readonly signature: string;
  readonly id: string;
  readonly key: string;
}

export interface FeedbackForm {
  /** The device has been asked for the draft: only now are `kind` and `text` the page's fields. */
  readonly ready: boolean;
  /** The form opened on words kept from an earlier visit, and nothing was typed since. */
  readonly restored: boolean;
  /** Puts the form back to blank and lets go of the kept words. */
  readonly revert: () => void;
  /** `""` until one is chosen. */
  readonly kind: FeedbackFields["kind"];
  readonly text: string;
  readonly setKind: (kind: FeedbackKind) => void;
  readonly setText: (text: string) => void;
  /** Why the words cannot go, once the send was pressed with none. */
  readonly textError: string | undefined;
  /** The send is not allowed until a kind is chosen. */
  readonly needKind: boolean;
  /**
   * The day's limit has turned a report away today (the profile's day, which is the server's) and its sentence is up: the send is off
   * until the day is over, whatever is changed in the form, for the server would say the same.
   */
  readonly limited: boolean;
  /** Everything that goes with the report: shown as it is, sent as it is. */
  readonly context: FeedbackContext;
  /** The server has been asked and has not answered: the send shows it is waiting. */
  readonly sending: boolean;
  /** Why the report was not taken though the connection is there, to be said above the send; none otherwise. */
  readonly refusal: "limit" | "other" | undefined;
  readonly send: () => void;
  readonly kept: ReadonlyArray<KeptReport>;
  /** Puts a kept report's words back in the form and clears it from the device's refused list. */
  readonly restore: (report: KeptReport) => void;
  readonly dismiss: (report: KeptReport) => void;
}

/**
 * The page that writes a report. What is typed is the device's draft (`usePageDraft`) until the report has been taken;
 * only then is the draft let go and the page left. With a connection the report goes straight to the server and its
 * answer is waited for (decisions D34): taken, the page leaves with `보냈어요`; refused for the day's limit, the page
 * stays with what was typed, says so above the send and keeps the words as a record that was not taken too. With no
 * connection (or a server that cannot answer now) it is put on the device as a write that goes up later, with the key
 * it was already sent with. A write the device could not keep (its storage is full) leaves the page and the draft where
 * they are.
 */
export const useFeedbackForm = (onSent: () => void, online: boolean): FeedbackForm => {
  const owner = useViewer().data?.id;
  const pending = usePendingRows(owner);
  const rejected = useRejectedRows(owner);
  const persisted = usePersisted();
  const { write } = useSync();
  const client = useQueryClient();
  const navigate = useNavigate();
  const draft = usePageDraft({ page: "feedback", schema: FeedbackFields, initial: BLANK_REPORT });
  const [sending, setSending] = useState(false);
  const once = useSingleFlight();
  const [textError, setTextError] = useState<string | undefined>(undefined);
  const [refusal, setRefusal] = useState<FeedbackForm["refusal"]>(undefined);
  /* the day the limit was met in this form, so it is held off at once, before the device's list of records says it */
  const [limitDay, setLimitDay] = useState<LocalDate | undefined>(undefined);
  const today = useToday();
  const attempt = useRef<Attempt | undefined>(undefined);

  const context = buildContext({
    screen: screenBeforeMenu(),
    unsent: pending.length,
    persisted,
  });
  const { kind, text } = draft.value;
  const words = text.trim();

  /** The records of this person that were not taken and hold `what`, as the device has them now: a try that is taken makes them needless. */
  const refusedWith = (person: string, what: string) =>
    Effect.gen(function* () {
      const rows = yield* tryPromise(() => refusedRows(person));
      return rows.flatMap((row) =>
        row.operation === "feedback-reports.create" &&
        row.id !== undefined &&
        writtenTextOf(row) === what
          ? [row.id]
          : [],
      );
    });

  const left = (message: string): void => {
    draft.discard();
    showToast({
      message,
      action: {
        label: m.feedback_see_sent(),
        onClick: () => void navigate({ to: "/feedback-sent" }),
      },
    });
    onSent();
  };

  const deliver = (input: NewFeedbackReport, key: string) =>
    Effect.gen(function* () {
      if (owner === undefined) return;
      const earlier = yield* refusedWith(owner, input.text);
      const dropEarlier = () =>
        Effect.all(
          earlier.map((id) => tryPromise(() => deleteRejected(owner, id))),
          { concurrency: "unbounded" },
        );
      let unreachable = !online;
      // a window whose person the mark no longer names keeps the report, as it keeps its other writes
      if (online && viewerStays(owner)) {
        const sent = yield* tryPromise(() =>
          sendDirect(owner, "feedback-reports.create", input, key),
        );
        if (sent.status === "refused") {
          yield* dropEarlier();
          setRefusal(sent.error.code === DAILY_LIMIT_CODE ? "limit" : "other");
          if (sent.error.code === DAILY_LIMIT_CODE) setLimitDay(todayOf());
          return;
        }
        if (sent.status === "taken") {
          telemetry.track(Event.FeedbackSent, { feedback_kind: input.kind });
          yield* dropEarlier();
          void client.invalidateQueries({ queryKey: [feedbackReportsList.name] });
          left(m.feedback_sent_toast());
          return;
        }
        unreachable = sent.unreachable;
      }
      // no connection, or a server that cannot answer now: the report waits on the device, under the same key
      if (!(yield* tryPromise(() => write("feedback-reports.create", input, key)))) return;
      yield* dropEarlier();
      left((unreachable ? m.feedback_offline_toast : m.feedback_waiting_toast)());
    });

  /* met today: here a moment ago, or kept on the device from an earlier try of today (the page was left and opened again) */
  const limited =
    limitDay === today ||
    rejected.some(
      (row) =>
        row.operation === "feedback-reports.create" &&
        row.code === DAILY_LIMIT_CODE &&
        todayOf(DateTime.toDateUtc(DateTime.makeUnsafe(row.createdAt))) === today,
    );

  const send = (): void => {
    if (sending || kind === "" || limited) return;
    if (words === "") {
      setTextError(m.feedback_need_text());
      return;
    }
    const body = { kind, text: words, context };
    const signature = encodeJsonSync(body);
    // the same words and the same context are the same report on every try; anything changed is another one
    if (attempt.current?.signature !== signature)
      attempt.current = { signature, id: newId("fbk"), key: uuidv7() };
    const { id, key } = attempt.current;
    // the press is held in the handler too, not only in `sending`: a second press can come before the first is drawn
    void once("send", () =>
      runBrowser(
        Effect.gen(function* () {
          setSending(true);
          setRefusal(undefined);
          yield* deliver({ id, ...body }, key);
        }).pipe(
          Effect.ensuring(Effect.sync(() => setSending(false))),
          Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
        ),
      ),
    );
  };

  const kept = rejected.flatMap((row): ReadonlyArray<KeptReport> => {
    const written = writtenTextOf(row);
    if (row.operation !== "feedback-reports.create" || row.code !== DAILY_LIMIT_CODE) return [];
    if (row.id === undefined || written === undefined) return [];
    // the words that are in the form already (a refused try of them stays there) are not offered back
    if (written.trim() === text.trim()) return [];
    return [
      { id: row.id, kind: Option.getOrUndefined(decodeKept(row.input))?.kind, text: written },
    ];
  });

  return {
    ready: draft.ready,
    restored: draft.restored,
    revert: draft.revert,
    kind,
    text,
    setKind: (next) => draft.patch({ kind: next }),
    setText: (next) => {
      draft.patch({ text: next });
      setTextError(undefined);
    },
    textError,
    needKind: kind === "",
    limited,
    context,
    sending,
    // the limit is said while it holds: a sentence of yesterday's limit is not left up once the day is over
    refusal: limited ? "limit" : refusal === "limit" ? undefined : refusal,
    send,
    kept,
    restore: (report) => {
      draft.patch({
        ...(report.kind === undefined ? {} : { kind: report.kind }),
        text: text.trim() === "" ? report.text : `${text}\n\n${report.text}`,
      });
      if (owner !== undefined) void deleteRejected(owner, report.id);
    },
    dismiss: (report) => {
      if (owner !== undefined) void deleteRejected(owner, report.id);
    },
  };
};
