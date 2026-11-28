import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

/** What a person's notice is: sent (a notification went) or dismissed (they said to leave the plan where it is). */
export type NoticeState = "sent" | "dismissed";

export interface NoticeStoreShape {
  /** The states kept for a person, by `<plan key>|<at>`, where `at` is the day and time the plan was at (a new day or time is a new notice). */
  readonly states: (owner: string) => Effect.Effect<ReadonlyMap<string, NoticeState>, StoreFailed>;
  readonly mark: (
    owner: string,
    keys: ReadonlyArray<string>,
    state: NoticeState,
    now: number,
  ) => Effect.Effect<void, StoreFailed>;
}

/** Needed by `weather`: which notices were sent and which were left. */
export class NoticeStore extends Context.Service<NoticeStore, NoticeStoreShape>()(
  "@nabom/application/ports/notice-store/NoticeStore",
) {}
