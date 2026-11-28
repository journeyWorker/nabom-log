import { defineConfig } from "drizzle-kit";

// The tables and indexes of the SQL adapter. `drizzle-kit generate` writes `migrations/`; the triggers of the journal
// are the one custom migration (`generate --custom`). `push` is never used, and a migration that was applied is never edited.
export default defineConfig({
  dialect: "sqlite",
  schema: [
    "./src/sql-d1/schema/journal.ts",
    "./src/sql-d1/schema/trial.ts",
    "./src/sql-d1/schema/schedule.ts",
    "./src/sql-d1/schema/routine.ts",
    "./src/sql-d1/schema/record.ts",
    "./src/sql-d1/schema/data.ts",
    "./src/sql-d1/schema/holiday.ts",
    "./src/sql-d1/schema/weather.ts",
    "./src/sql-d1/schema/account.ts",
    "./src/sql-d1/schema/app.ts",
    "./src/account-better-auth/schema.ts",
  ],
  out: "./migrations",
});
