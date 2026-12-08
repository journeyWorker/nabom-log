/**
 * The writes a person makes on a day and on their emotion list, each a named operation put on the device and sent by
 * the outbox. The screen already shows the result (the overlay applies the waiting write), so none of these waits for
 * the server. Every write carries `today`, the profile's day, as the contract asks.
 */
import { useMemo } from "react";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { newId } from "~/shared/lib/ids.ts";
import type { ReducedPhoto } from "~/shared/lib/image/index.ts";
import { useSync } from "~/shared/sync/index.ts";

export interface RecordActions {
  readonly chooseMood: (day: LocalDate, emotionId: string) => Promise<boolean>;
  /** Takes the mood off the day: no question, and the journal keeps that it was chosen and taken off. */
  readonly clearMood: (day: LocalDate) => Promise<boolean>;
  /** An empty text takes the line away. */
  readonly writeLine: (day: LocalDate, text: string) => Promise<boolean>;
  /** The whole diary of the day; a text of blanks takes it away. */
  readonly writeDiary: (day: LocalDate, text: string) => Promise<boolean>;
  readonly addEmotion: (input: { name: string; emoji: string }) => Promise<boolean>;
  readonly reviseEmotion: (
    id: string,
    patch: { name?: string; emoji?: string },
  ) => Promise<boolean>;
  readonly hideEmotion: (id: string) => Promise<boolean>;
  readonly showEmotion: (id: string) => Promise<boolean>;
  /** Deletes an emotion the person added: it leaves the list for good, and the days given it keep it. */
  readonly deleteEmotion: (id: string) => Promise<boolean>;
  /** All the emotions of the list, hidden ones too, in the new order. */
  readonly reorderEmotions: (order: ReadonlyArray<string>) => Promise<boolean>;
  /** Keeps the batch of JPEGs and attach rows together before sending any of them. */
  readonly addPhotos: (
    day: LocalDate,
    files: ReadonlyArray<ReducedPhoto>,
  ) => Promise<ReadonlyArray<string> | undefined>;
  readonly detachPhoto: (photoId: string) => Promise<boolean>;
  /** Puts a photo that was taken off back on its day, as the toast's 되돌리기 does. */
  readonly attachPhoto: (photoId: string, day: LocalDate) => Promise<boolean>;
}

export const useRecordActions = (): RecordActions => {
  const { write, writePhotos } = useSync();
  return useMemo(
    () => ({
      chooseMood: (day, emotionId) => write("days.mood", { id: day, emotionId, today: todayOf() }),
      clearMood: (day) => write("days.clear-mood", { id: day, today: todayOf() }),
      writeLine: (day, text) => write("days.line", { id: day, text, today: todayOf() }),
      writeDiary: (day, text) => write("days.diary", { id: day, text, today: todayOf() }),
      addEmotion: ({ name, emoji }) =>
        write("emotions.create", { id: newId("emo"), name, emoji, today: todayOf() }),
      reviseEmotion: (id, patch) => write("emotions.update", { id, ...patch, today: todayOf() }),
      hideEmotion: (id) => write("emotions.hide", { id, today: todayOf() }),
      showEmotion: (id) => write("emotions.show", { id, today: todayOf() }),
      deleteEmotion: (id) => write("emotions.delete", { id, today: todayOf() }),
      reorderEmotions: (order) => write("emotions.reorder", { order, today: todayOf() }),
      addPhotos: async (day, photos) => {
        const today = todayOf();
        const batch = photos.map((files) => ({ input: { id: newId("pho"), day, today }, files }));
        return (await writePhotos(batch)) ? batch.map(({ input }) => input.id) : undefined;
      },
      detachPhoto: (photoId) => write("photos.detach", { id: photoId, today: todayOf() }),
      attachPhoto: (photoId, day) => write("photos.attach", { id: photoId, day, today: todayOf() }),
    }),
    [write, writePhotos],
  );
};
