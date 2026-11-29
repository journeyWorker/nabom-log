/**
 * A UUIDv7 the seed makes: the time is the one given and the rest is made from it, so every load of the seed has the same
 * ids. (The reads a closed app keeps name the seed's routines by id: a seed with ids of its own at every load would turn
 * what a tab kept into rows of routines that are not there.)
 */
export const seededUuid = (at: number): string => {
  const time = at.toString(16).padStart(12, "0").slice(-12);
  let state = (at ^ 0x9e3779b9) >>> 0;
  const next = (): string => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state.toString(16).padStart(8, "0");
  };
  const a = next();
  const b = next();
  const c = next();
  return `${time.slice(0, 8)}-${time.slice(8)}-7${a.slice(0, 3)}-${(8 + (parseInt(a[3] ?? "0", 16) % 4)).toString(16)}${b.slice(0, 3)}-${b.slice(3)}${c.slice(0, 7)}`;
};
