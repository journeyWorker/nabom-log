import { type RainNoticeLine, maySendAt, rainNoticeText } from "@nabom/domain";
import { Clock, Effect } from "effect";
import { NoticeStore } from "../ports/notice-store.ts";
import { PushSender } from "../ports/push-sender.ts";
import { PushStore } from "../ports/push-store.ts";
import { noticesOf } from "./notices.ts";

/** Where a notification opens the app: today's day. */
export const NOTICE_URL = "/day";

/**
 * The Cron's work for notifications: for each person with a device that takes them, the notices that have not been sent
 * and were not left where they are are said in one notification, between 08:00 and 21:00 Korean time. What is found at night
 * waits for the 08:15 run, and a notice that was sent is not sent again for the same day and time of the plan. It is marked
 * sent once a device took it; a device the push service says is gone is forgotten. A push that fails is tried at the next run.
 */
export const sendRainNotices = Effect.fn("Weather.sendRainNotices")(
  function* () {
    const sender = yield* PushSender;
    const pushes = yield* PushStore;
    const noticeStore = yield* NoticeStore;
    const now = yield* Clock.currentTimeMillis;
    if (!sender.configured || !maySendAt(now)) return 0;
    let sent = 0;
    for (const owner of yield* pushes.owners) {
      const rows = (yield* noticesOf(owner)).filter((row) => row.state === undefined);
      if (rows.length === 0) continue;
      const lines: ReadonlyArray<RainNoticeLine> = rows.map((row) => ({
        title: row.plan.title,
        on: row.notice.on,
        ...(row.plan.start === undefined ? {} : { start: row.plan.start }),
        kind: row.notice.kind,
      }));
      const text = rainNoticeText(lines);
      if (text === undefined) continue;
      let taken = false;
      for (const device of yield* pushes.list(owner)) {
        // failure-policy: a push that does not go is logged, the notice stays pending, and the next run sends it
        const outcome = yield* sender
          .send(device, { ...text, url: NOTICE_URL })
          .pipe(Effect.result);
        if (outcome._tag === "Failure") {
          yield* Effect.logWarning(`a notification was not sent: ${outcome.failure.message}`);
          continue;
        }
        if (outcome.success === "gone") yield* pushes.drop(owner, device.id);
        else taken = true;
      }
      if (!taken) continue;
      yield* noticeStore.mark(
        owner,
        rows.map((row) => row.stateKey),
        "sent",
        now,
      );
      sent += 1;
    }
    yield* Effect.logInfo(`weather: ${sent} notifications sent`);
    return sent;
  },
  Effect.catchTag("StoreFailed", (failure) =>
    Effect.logError(`weather: notifications were not sent: ${failure.message}`).pipe(Effect.as(0)),
  ),
);
