import { compareDays } from "../calendar.ts";
import type { RoutineEvent } from "./events.ts";
import { type RoutineWorld, restKey, type DayRule } from "./state.ts";
import { normalizeDays, sameDays } from "./values.ts";

const setIn = <V>(map: ReadonlyMap<string, V>, key: string, value: V): ReadonlyMap<string, V> =>
  new Map([...map, [key, value]]);

const without = <V>(map: ReadonlyMap<string, V>, ...keys: ReadonlyArray<string>) =>
  new Map([...map].filter(([key]) => !keys.includes(key)));

/**
 * The rules after weekdays are set from a day: the rules before it stay, those from it on are replaced by the new one,
 * and a new rule that says what the last rule before it already said is not added.
 */
export const rulesAfter = (
  rules: ReadonlyArray<DayRule>,
  days: ReadonlyArray<number>,
  from: string,
): ReadonlyArray<DayRule> => {
  const kept = rules.filter((rule) => compareDays(rule.from, from) < 0);
  const last = kept.at(-1);
  const wanted = normalizeDays(days);
  return last !== undefined && sameDays(last.days, wanted)
    ? kept
    : [...kept, { from, days: wanted }];
};

/**
 * `evolveRoutines(world, event)`: the rows after an event. An event on a row the world does not hold changes nothing: a command
 * loads every row it decides on, so a missing row is one that is not there.
 */
export const evolveRoutines = (world: RoutineWorld, event: RoutineEvent): RoutineWorld => {
  const id = event.subject.id;
  const routine = world.routines.get(id);
  switch (event.type) {
    case "routine/RoutineAdded":
      return {
        ...world,
        routines: setIn(world.routines, id, {
          id,
          name: event.data.name,
          color: event.data.color,
          order: event.data.order,
          createdOn: event.data.createdOn,
          dayRules: [{ from: event.data.createdOn, days: normalizeDays(event.data.days) }],
        }),
      };
    case "routine/RoutineRevised": {
      if (routine === undefined) return world;
      const { days, effectiveFrom } = event.data;
      return {
        ...world,
        routines: setIn(world.routines, id, {
          ...routine,
          ...(event.data.name === undefined ? {} : { name: event.data.name }),
          ...(event.data.color === undefined ? {} : { color: event.data.color }),
          ...(days === undefined || effectiveFrom === undefined
            ? {}
            : { dayRules: rulesAfter(routine.dayRules, days, effectiveFrom) }),
        }),
      };
    }
    case "routine/RoutineArchived":
      return routine === undefined
        ? world
        : {
            ...world,
            routines: setIn(world.routines, id, {
              ...routine,
              archivedFrom: event.data.effectiveFrom,
            }),
          };
    case "routine/RoutinesReordered": {
      let routines = world.routines;
      for (const [index, routineId] of event.data.order.entries()) {
        const each = routines.get(routineId);
        if (each !== undefined)
          routines = setIn(routines, routineId, { ...each, order: index + 1 });
      }
      return { ...world, routines };
    }
    case "routine/StickerPlaced":
      return {
        ...world,
        stickers: setIn(world.stickers, id, {
          id,
          routineId: event.data.routineId,
          on: event.data.on,
          kind: event.data.kind,
        }),
      };
    case "routine/StickerRemoved":
      return { ...world, stickers: without(world.stickers, id) };
    case "routine/RestStarted": {
      let rests = world.rests;
      for (const routineId of event.data.routines)
        rests = setIn(rests, restKey(id, routineId), {
          restId: id,
          routineId,
          from: event.data.from,
          ...(event.data.to === undefined ? {} : { to: event.data.to }),
          ...(event.data.reviewOn === undefined ? {} : { reviewOn: event.data.reviewOn }),
        });
      return { ...world, rests };
    }
    case "routine/RestEnded": {
      let rests = world.rests;
      for (const end of event.data.ends) {
        const key = restKey(id, end.routineId);
        const row = rests.get(key);
        if (row === undefined) continue;
        if (end.to === null) rests = without(rests, key);
        else {
          const { reviewOn: _review, ...closed } = row;
          rests = setIn(rests, key, { ...closed, to: end.to });
        }
      }
      return { ...world, rests };
    }
    case "routine/RestExtended": {
      let rests = world.rests;
      for (const routineId of event.data.routines) {
        const key = restKey(id, routineId);
        const row = rests.get(key);
        if (row !== undefined && row.to === undefined)
          rests = setIn(rests, key, { ...row, reviewOn: event.data.reviewOn });
      }
      return { ...world, rests };
    }
  }
};

export const sameRules = (a: ReadonlyArray<DayRule>, b: ReadonlyArray<DayRule>): boolean =>
  a.length === b.length &&
  a.every(
    (rule, index) => rule.from === b[index]?.from && sameDays(rule.days, b[index]?.days ?? []),
  );
