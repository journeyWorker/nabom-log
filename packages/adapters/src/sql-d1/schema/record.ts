import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** What a day holds that is left, as the journal folds it (ADR 0004 decision 7): a projection. A day with nothing left has no row. */
export const dayEntries = sqliteTable(
  "day_entries",
  {
    owner: text("owner").notNull(),
    day: text("day").notNull(),
    mood: text("mood"),
    line: text("line"),
    diary: text("diary"),
  },
  (table) => [primaryKey({ columns: [table.owner, table.day] })],
);

/**
 * The emotions that were changed, added, hidden or put in another order. The fourteen everyone starts with are the
 * domain's starting point, not rows: a row is written when an emotion first differs from its start, and one with no row
 * is placed by `emotionsOf`.
 */
export const moods = sqliteTable(
  "moods",
  {
    owner: text("owner").notNull(),
    id: text("id").notNull(),
    name: text("name").notNull(),
    emoji: text("emoji").notNull(),
    position: integer("position").notNull(),
    hidden: integer("hidden").notNull(),
    face: text("face").notNull(),
  },
  (table) => [primaryKey({ columns: [table.owner, table.id] })],
);

/** A photo that is on a day, in the order it was put there. A detached photo has no row; its upload stays. */
export const photos = sqliteTable(
  "photos",
  {
    owner: text("owner").notNull(),
    id: text("id").notNull(),
    day: text("day").notNull(),
    position: integer("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.id] }),
    index("photos_owner_day").on(table.owner, table.day, table.id),
  ],
);

/**
 * The files a person uploaded, whether or not they are on a day: an operational fact, not a journal event. The bytes are
 * in the private store under `u/<owner>/p/<id>/`; this row is how the owner is known and what the files hold (SHA-256).
 */
export const uploads = sqliteTable(
  "uploads",
  {
    owner: text("owner").notNull(),
    id: text("id").notNull(),
    size: integer("size").notNull(),
    thumbnailSize: integer("thumbnail_size").notNull(),
    imageSha256: text("image_sha256").notNull(),
    thumbnailSha256: text("thumbnail_sha256").notNull(),
    /** When it was uploaded, epoch milliseconds. 0 for a row written before the column: old enough to be swept if it was never attached. */
    uploadedAt: integer("uploaded_at").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.owner, table.id] })],
);
