import { Link, useRouterState } from "@tanstack/react-router";
import { Duration } from "effect";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { settleLogout, useLogoutWaiting, useViewer } from "~/shared/auth/index.ts";
import {
  photoIdOf,
  recordsOf,
  usePendingPhotos,
  usePendingRows,
  usePhotoFailures,
  useRejectedRows,
  type OutboxRow,
} from "~/shared/outbox/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  Button,
  Item,
  StaleMarkProvider,
  StatusProvider,
  useStaleSeen,
  type StatusSummary,
  type StatusView,
} from "~/shared/ui/index.ts";
import { useOnline } from "~/shared/lib/window/index.ts";
import { usePrefs } from "~/shared/prefs/index.ts";
import { openAnew } from "~/shared/pwa/index.ts";
import { afterDelay, nowMillis } from "~/shared/runtime/index.ts";
import { useSync } from "~/shared/sync/index.ts";
import { useFailureRound, usePhotoDoor } from "../model/use-photo-door.ts";

/** How long a write may wait on the device, with a connection, before the slot says it is not up. */
const WAITED_LONG = Duration.seconds(2);

/**
 * When a write could last go: the app was opened, or the connection came back. A write that waited for that moment (it
 * was written with no connection, or the app was closed) goes up in it, and a few moments later it is gone: that is no
 * wait to say, and a status that came and went in them would blink.
 */
let couldGoAt = nowMillis();

/**
 * True once the oldest of the writes has waited on the device for more than two seconds with a connection, counted
 * from the moment it could go (`couldGoAt`). A write that goes up as it is pressed is on the device for a moment only:
 * the status is for the ones that do not. It stays while any write that has waited is still there, and a write after it
 * starts its own two seconds.
 */
const useWaitedLong = (rows: ReadonlyArray<OutboxRow>): boolean => {
  const oldest =
    rows.length === 0
      ? undefined
      : Math.max(couldGoAt, Math.min(...rows.map((row) => row.createdAt)));
  /* the write (by its time) that was seen waiting too long: it and every write before it count */
  const [seen, setSeen] = useState<number | undefined>(undefined);
  useEffect(() => {
    const back = (): void => {
      couldGoAt = nowMillis();
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);
  useEffect(() => {
    if (oldest === undefined) return undefined;
    return afterDelay(
      Duration.millis(Math.max(0, oldest + Duration.toMillis(WAITED_LONG) - nowMillis())),
      () => setSeen(oldest),
    );
  }, [oldest]);
  return oldest !== undefined && seen !== undefined && oldest <= seen;
};

/** One status of the device, with its place in the order of importance (the order of `LINES`). */
type LineId = "photos" | "rejected" | "offline" | "unread" | "pending" | "logout" | "unsupported";

interface Line {
  readonly id: LineId;
  readonly tone: StatusSummary["tone"];
  readonly mark: StatusSummary["mark"];
  readonly count?: number;
  /** The status in one sentence: a part of the slot's name. */
  readonly label: string;
}

/** What the sheet says of a status beyond its sentence: a second line and what can be done. */
function Say({
  line,
  stale,
  close,
  toPhotos,
}: {
  readonly line: Line;
  readonly stale: boolean;
  readonly close: () => void;
  readonly toPhotos: () => void;
}): ReactElement {
  switch (line.id) {
    case "photos":
      return (
        <Item
          title={line.label}
          actions={m.sync_photo_show()}
          onClick={() => {
            close();
            toPhotos();
          }}
          className="px-0"
        />
      );
    case "rejected":
    case "pending":
      return (
        <Item
          render={<Link to="/rejected" role="link" onClick={close} />}
          title={line.label}
          actions={m.sync_open_list()}
          className="px-0"
        />
      );
    case "offline":
      return <p className="min-h-row py-3 text-body">{stale ? m.sync_last_seen() : line.label}</p>;
    case "unread":
      return <p className="min-h-row py-3 text-body">{m.sync_unread_last_seen()}</p>;
    case "logout":
      return (
        <div className="flex min-h-row items-center justify-between gap-3 py-2">
          <div className="min-w-0">
            <p className="text-body">{line.label}</p>
            <p className="text-caption text-muted-foreground">{m.sync_logout_waiting_detail()}</p>
          </div>
          <Button variant="outline" size="touch" onClick={() => void settleLogout()}>
            {m.common_retry()}
          </Button>
        </div>
      );
    case "unsupported":
      return (
        <div className="flex min-h-row items-center justify-between gap-3 py-2">
          <div className="min-w-0">
            <p className="text-body">{line.label}</p>
            <p className="text-caption text-muted-foreground">{m.errors_unsupported_detail()}</p>
          </div>
          <Button variant="outline" size="touch" onClick={openAnew}>
            {m.errors_reload()}
          </Button>
        </div>
      );
  }
}

/**
 * What is true about the device's writes, in the status slot of every head and nowhere else (`StatusSlot`: it moves
 * nothing, and says it to a reader once when it changes). The statuses in the order of their importance:
 * the photos of every day that did not get on (`error`: refused ones are counted here and not among the refused writes),
 * the writes the server refused (`error`), no connection (`warning`, the mark of no connection: the browser says there is
 * none, or a screen draws what was last seen because no answer came to its read; with such a screen it says so in the
 * sheet), a screen that draws what was last seen because the server answered its read with a failure (a 5xx:
 * `warning`, `불러오지 못했어요`, no mark of a connection), the writes not yet sent (`info`), a
 * sign-out the server has not heard (`info`), an app out
 * of date (`warning`). The slot shows the colour and the mark of the first of them, and the number of records of the
 * first of them that has one (the refused ones, the ones not yet sent: so no connection with 3 writes waiting is the
 * mark of no connection with a 3), and a small dot when there is more than one status; the sheet it opens has a line for each.
 * The count of the writes not yet sent and of the refused ones leads to the list of them (`pages/rejected`), which says
 * what each was and why; the list itself shows neither. With a connection the count of the writes not yet sent is
 * drawn only once a write has waited more than two seconds, so a write that goes up as it is pressed does not show a
 * status for an instant; with no connection it is drawn at once. A photo that is going up with a connection is not
 * counted: its day says how far it is, and the head has nothing to add until its upload fails. Pressed with nothing to
 * say but photos, the slot goes to them with no sheet between (`usePhotoDoor`).
 */
export function DeviceStatus({ children }: { readonly children: ReactNode }) {
  return (
    <StaleMarkProvider>
      <Serving>{children}</Serving>
    </StaleMarkProvider>
  );
}

function Serving({ children }: { readonly children: ReactNode }) {
  const viewer = useViewer();
  const owner = viewer.data?.id;
  const online = useOnline();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const queued = usePendingRows(owner);
  const refused = useRejectedRows(owner);
  /* a refused photo is one of the photos that did not get on, and is counted there alone */
  const rejected = refused.filter((row) => photoIdOf(row) === undefined);
  const photos = usePhotoFailures();
  const round = useFailureRound(photos);
  const toPhotos = usePhotoDoor(photos);
  /* with a connection a photo that is on its way is no record that waits: its day says how far it is, and that it failed */
  const picked = usePendingPhotos(owner);
  const pending = online
    ? queued.filter((row) => {
        const photo = photoIdOf(row);
        return photo === undefined || !picked.some((each) => each.id === photo);
      })
    : queued;
  const records = recordsOf(pending);
  const waitedLong = useWaitedLong(pending);
  const logoutWaiting = useLogoutWaiting();
  const stale = useStaleSeen();
  const { unsupported } = useSync();
  const onList = pathname === "/rejected";
  /* the red of a refused record is for the first time it is told: once its list was opened the head keeps the mark, quietly, until something newer is refused */
  const seen = usePrefs((state) => state.rejectedSeen);
  const markSeen = usePrefs((state) => state.markRejectedSeen);
  const newest = refused.reduce((most, row) => Math.max(most, row.id ?? 0), 0);
  useEffect(() => {
    if (onList && newest > 0) markSeen(newest);
  }, [onList, newest, markSeen]);

  const lines: Array<Line> = [];
  if (photos.length > 0)
    lines.push({
      id: "photos",
      tone: "error",
      mark: "alert",
      count: photos.length,
      label: m.sync_photo_failed({ count: photos.length }),
    });
  if (!onList && rejected.length > 0)
    lines.push({
      id: "rejected",
      tone: rejected.some((row) => (row.id ?? 0) > seen) ? "error" : "info",
      mark: "alert",
      count: rejected.length,
      label: m.sync_rejected({ count: rejected.length }),
    });
  /* a screen that draws what was last seen says why: no answer came is no connection (whatever the browser says of one), an answer that was a failure is a read that could not be made */
  if (!online || stale === "unreachable")
    lines.push({ id: "offline", tone: "warning", mark: "offline", label: m.sync_offline() });
  else if (stale === "refused")
    lines.push({ id: "unread", tone: "warning", mark: "info", label: m.sync_unread() });
  if (!onList && records > 0 && (!online || waitedLong))
    lines.push({
      id: "pending",
      tone: "info",
      mark: "info",
      count: records,
      label: m.sync_pending({ count: records }),
    });
  if (logoutWaiting)
    lines.push({ id: "logout", tone: "info", mark: "info", label: m.sync_logout_waiting() });
  if (unsupported)
    lines.push({
      id: "unsupported",
      tone: "warning",
      mark: "info",
      label: m.errors_unsupported_title(),
    });

  const [top] = lines;
  /* the number is the count of the first status that has one: no connection with writes waiting says how many wait */
  const counted = lines.find((line) => line.count !== undefined);
  const summary: StatusSummary | undefined =
    top === undefined
      ? undefined
      : {
          tone: top.tone,
          mark: top.mark,
          ...(counted?.count === undefined ? {} : { count: counted.count }),
          more: lines.length > 1,
          label: lines.map((line) => line.label).join(" · "),
          key: lines.map((line) => (line.id === "photos" ? `photos ${round}` : line.id)).join("|"),
          /* the writes that wait with a connection are going up: the pill pulses; with none they wait, and it stands still */
          ...(top.id === "pending" && online ? { pulse: true } : {}),
        };
  const view: StatusView = {
    summary,
    ...(lines.length === 1 && top?.id === "photos" ? { go: toPhotos } : {}),
    // an app out of date asks for one press: it is said in the head, beside the name, and not only in the sheet
    ...(unsupported
      ? {
          prompt: {
            say: m.errors_unsupported_title(),
            press: m.errors_reload(),
            run: openAnew,
          },
        }
      : {}),
    detail: (close) => (
      <ul className="flex flex-col">
        {lines.map((line) => (
          <li key={line.id} className="border-b border-border last:border-b-0">
            <Say line={line} stale={stale !== undefined} close={close} toPhotos={toPhotos} />
          </li>
        ))}
      </ul>
    ),
  };
  return <StatusProvider view={view}>{children}</StatusProvider>;
}
