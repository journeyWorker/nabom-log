import { type Command, type ItemParent, overrideKey, parentOfKey } from "@nabom/domain";
import type { StoreFailed } from "@nabom/kernel";
import { Effect } from "effect";
import type { ScheduleReader } from "../ports/schedule-store.ts";

/** The rows a to-do's parent is decided on: its chain (or the repeat it is a day of) and what already hangs on it. */
const loadParent = (reader: ScheduleReader, parent: ItemParent): Effect.Effect<void, StoreFailed> =>
  Effect.gen(function* () {
    let key = parent.kind === "item" ? parent.id : `${parent.seriesId}/${parent.originalDate}`;
    if (parent.kind === "item") {
      yield* reader.item(parent.id);
      const given = reader.snapshot().items.get(parent.id);
      if (given === undefined) return;
      key = given.chainRoot;
      yield* reader.chain(key);
    }
    const root = parentOfKey(key);
    if (root.kind === "occurrence") yield* reader.series(root.seriesId);
    yield* reader.children(key);
  });

/**
 * Loads the rows a command decides on: the item or repeat it names, the ids it would make (so a reused id is seen), and
 * for a postponement chain every item of it. The chain's root is read from the item, so this is two steps for a revert.
 */
export const loadFor = (
  reader: ScheduleReader,
  command: Command,
): Effect.Effect<void, StoreFailed> =>
  Effect.gen(function* () {
    switch (command.kind) {
      case "add":
        yield* reader.item(command.id);
        return command.parent === undefined ? undefined : yield* loadParent(reader, command.parent);
      case "attach":
        yield* reader.item(command.id);
        return yield* loadParent(reader, command.parent);
      case "reopen":
      case "detach":
      case "record-time":
        return yield* reader.item(command.id);
      case "revise":
      case "discard": {
        yield* reader.item(command.id);
        const item = reader.snapshot().items.get(command.id);
        // what hangs on a plan is read when it is discarded (it is let go) or when its kind changes
        if (item === undefined || (command.kind === "revise" && command.category === undefined))
          return;
        return yield* reader.children(item.chainRoot);
      }
      case "complete":
        return yield* reader.item(command.id);
      case "move":
        yield* reader.item(command.id);
        return yield* reader.item(command.newId);
      case "revert-move": {
        yield* reader.item(command.id);
        const item = reader.snapshot().items.get(command.id);
        if (item === undefined) return;
        yield* reader.chain(item.chainRoot);
        const seriesId = item.chainRoot.includes("/") ? item.chainRoot.split("/")[0] : undefined;
        if (seriesId !== undefined) yield* reader.series(seriesId);
        return;
      }
      case "start-series":
        return yield* reader.series(command.id);
      case "revise-series":
      case "end-series":
        yield* reader.series(command.id);
        return yield* reader.seriesChildren(command.id);
      case "repeat-item": {
        yield* reader.item(command.id);
        yield* reader.series(command.seriesId);
        const item = reader.snapshot().items.get(command.id);
        return item === undefined ? undefined : yield* reader.children(item.chainRoot);
      }
      case "occurrence-revise":
        return yield* reader.series(command.seriesId);
      case "occurrence-complete":
      case "occurrence-reopen":
      case "occurrence-record-time":
        return yield* reader.series(command.seriesId);
      case "occurrence-exclude":
        yield* reader.series(command.seriesId);
        return yield* reader.children(overrideKey(command.seriesId, command.date));
      case "occurrence-move":
        yield* reader.series(command.seriesId);
        return yield* reader.item(command.newId);
      case "occurrence-revert-move":
        yield* reader.series(command.seriesId);
        return yield* reader.chain(overrideKey(command.seriesId, command.date));
      case "reorder-list":
        return yield* reader.order(command.list);
      default:
        command satisfies never;
    }
  });
