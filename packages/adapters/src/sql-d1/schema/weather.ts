import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * What the server keeps of the weather. The forecasts are the same for everyone, so they have no owner: they are kept
 * by the grid, the area or the zone they were taken for, one row each, replaced as a new issue is taken. What a row holds
 * is the forecast as JSON, in the shape of `packages/domain/src/weather/model.ts`; `base` and `tm_fc` are the issue it is
 * of, kept apart so that what is stale can be told without reading the JSON.
 */
export const forecastShort = sqliteTable(
  "forecast_short",
  {
    nx: integer("nx").notNull(),
    ny: integer("ny").notNull(),
    base: text("base").notNull(),
    body: text("body").notNull(),
    takenAt: integer("taken_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.nx, table.ny] })],
);

/** The ultra-short-term services of a grid: the observation (`now`) and the next six hours (`fcst`), one row each, replaced every hour. */
export const forecastUltra = sqliteTable(
  "forecast_ultra",
  {
    nx: integer("nx").notNull(),
    ny: integer("ny").notNull(),
    kind: text("kind").notNull(),
    base: text("base").notNull(),
    body: text("body").notNull(),
    takenAt: integer("taken_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.nx, table.ny, table.kind] })],
);

export const forecastUv = sqliteTable("forecast_uv", {
  areaNo: text("area_no").primaryKey(),
  base: text("base").notNull(),
  body: text("body").notNull(),
  takenAt: integer("taken_at").notNull(),
});

/** The mid-term forecast of a zone: `land` (rain) or `ta` (temperatures). */
export const forecastMid = sqliteTable(
  "forecast_mid",
  {
    regId: text("reg_id").notNull(),
    kind: text("kind").notNull(),
    tmFc: text("tm_fc").notNull(),
    body: text("body").notNull(),
    takenAt: integer("taken_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.regId, table.kind] })],
);

/** The zones of each city, county or district of the region table: made from the forecast zone list (예보구역) when it is taken, once a day. */
export const regionZones = sqliteTable("region_zones", {
  code: text("code").primaryKey(),
  taRegId: text("ta_reg_id").notNull(),
  landRegId: text("land_reg_id"),
});

/** A person's profile, as far as the weather goes: the city, county or district they live in. */
export const weatherSettings = sqliteTable("weather_settings", {
  owner: text("owner").primaryKey(),
  homeRegion: text("home_region").notNull(),
});

/** A device that takes notifications. An endpoint is one browser's, so it is one row in the whole table. */
export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    owner: text("owner").notNull(),
    id: text("id").notNull(),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: integer("created_at").notNull(),
    /** The id of the login (`auth_session`) that last gave this address; empty for one given before it was written. */
    login: text("login"),
  },
  (table) => [primaryKey({ columns: [table.owner, table.id] })],
);

/** The notices that were sent or left where they are, by `<plan key>|<day>|<start>|<end>`: a notice that has no row is pending. */
export const rainNotices = sqliteTable(
  "rain_notices",
  {
    owner: text("owner").notNull(),
    key: text("key").notNull(),
    state: text("state").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.owner, table.key] }),
    index("rain_notices_by_time").on(table.updatedAt),
  ],
);

/** The hour a person's day begins at (D65). A person who never chose has no row and the day begins at the default hour. */
export const dayStarts = sqliteTable("day_starts", {
  owner: text("owner").primaryKey(),
  hour: integer("hour").notNull(),
});
