import type { RecordCommand } from "@nabom/domain";
import type { StoreFailed } from "@nabom/kernel";
import { Effect } from "effect";
import type { RecordReader } from "../ports/record-store.ts";

/** Loads the rows a command decides on: the day it names, the emotion list, the photo and its day. */
export const loadRecordFor = (
  reader: RecordReader,
  command: RecordCommand,
): Effect.Effect<void, StoreFailed> =>
  Effect.gen(function* () {
    switch (command.kind) {
      case "set-mood":
        yield* reader.emotions;
        return yield* reader.day(command.day);
      case "clear-mood":
      case "set-line":
      case "save-diary":
      case "save-memo":
        return yield* reader.day(command.day);
      case "add-emotion":
      case "revise-emotion":
      case "hide-emotion":
      case "show-emotion":
      case "delete-emotion":
      case "reorder-emotions":
        return yield* reader.emotions;
      case "attach-photo":
        yield* reader.upload(command.id);
        yield* reader.photo(command.id);
        return yield* reader.photosOn(command.day);
      case "detach-photo":
        yield* reader.upload(command.id);
        return yield* reader.photo(command.id);
      default:
        command satisfies never;
    }
  });
