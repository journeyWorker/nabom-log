/**
 * A day for a test's write that no other write of the test names. The writes of one text of one day are put together
 * on the device (`enqueue` keeps the last of them), so a test that needs many waiting writes gives each its own day. The
 * same `seed` is the same day; the days are all in the past of any date a test runs on (2000 to 2024).
 */
export const distinctDay = (seed: string): string => {
  let hash = 2166136261;
  for (let at = 0; at < seed.length; at += 1) {
    hash = Math.imul(hash ^ seed.charCodeAt(at), 16777619) >>> 0;
  }
  const day = new Date(Date.UTC(2000, 0, 1) + (hash % 9000) * 86_400_000);
  return day.toISOString().slice(0, 10);
};
