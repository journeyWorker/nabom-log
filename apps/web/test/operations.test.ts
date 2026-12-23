import { monthlyRrule } from "@nabom/domain";
import {
  AccountSpec,
  AppSpec,
  contractOperations,
  parseQuery,
  RecordSpec,
  RoutineSpec,
  ScheduleSpec,
} from "@nabom/contract";
import { Result, Schema } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { ITEMS_PAGE, stretchInput, WAITING_INPUT } from "~/entities/plan-item/model/queries.ts";
import {
  feedbackReportsList,
  invitesList,
  planItemsList,
  planSeriesExpand,
  whoami,
  WRITE_OPERATIONS,
} from "~/shared/api/operations.ts";

/** The web's operations are held to the contract's own routes and input Schemas: a descriptor cannot drift from it. */
const operations = contractOperations([
  ScheduleSpec,
  AccountSpec,
  AppSpec,
  RoutineSpec,
  RecordSpec,
]);
const routeOf = (name: string, method: string) =>
  operations.find((operation) => operation.name === name)?.routes.find((r) => r.method === method);

const ITEM = "itm_01930000-0000-7000-8000-000000000001";
const NEW_ITEM = "itm_01930000-0000-7000-8000-000000000002";
const SERIES = "ser_01930000-0000-7000-8000-000000000003";
const INVITE = "inv_01930000-0000-7000-8000-000000000004";
const RTN = "rtn_01930000-0000-7000-8000-000000000005";
const STK = "stk_01930000-0000-7000-8000-000000000006";
const RST = "rst_01930000-0000-7000-8000-000000000007";
const EMO = "emo_01930000-0000-7000-8000-000000000008";
const FBK = "fbk_01930000-0000-7000-8000-00000000000a";
const PHO = "pho_01930000-0000-7000-8000-000000000009";
const DAY = "2026-11-26";
const to = { kind: "date", on: "2026-11-27" };
const occurrence = { seriesId: SERIES, date: DAY };

const inputs: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "plan-items.create": { id: ITEM, title: "a", category: "todo", placement: to },
  "plan-items.update": { id: ITEM, title: "b" },
  "plan-items.delete": { id: ITEM },
  "plan-items.complete": { id: ITEM, today: DAY },
  "plan-items.reopen": { id: ITEM },
  "plan-items.move": { id: ITEM, newId: NEW_ITEM, to, today: DAY },
  "plan-items.revert-move": { id: ITEM, correction: true },
  "plan-series.create": {
    id: SERIES,
    title: "t",
    category: "fixed",
    rrule: monthlyRrule(-1),
    start: DAY,
  },
  "plan-series.delete": { id: SERIES, today: DAY },
  "occurrences.complete": { ...occurrence, today: DAY },
  "occurrences.reopen": occurrence,
  "occurrences.exclude": occurrence,
  "occurrences.move": { ...occurrence, newId: NEW_ITEM, to, today: DAY },
  "occurrences.revert-move": { ...occurrence, correction: true },
  "invites.create": { id: INVITE, email: "a@example.com" },
  "invites.delete": { id: INVITE },
  "routines.create": { id: RTN, name: "운동", color: "green", days: [1, 3, 5], today: DAY },
  "routines.update": { id: RTN, name: "달리기", days: [2], today: DAY },
  "routines.archive": { id: RTN, today: DAY },
  "routines.reorder": { order: [RTN], today: DAY },
  "stickers.create": { id: STK, routineId: RTN, on: DAY, today: DAY },
  "stickers.delete": { id: STK },
  "rest-periods.create": {
    id: RST,
    routines: [RTN],
    from: DAY,
    reviewOn: "2026-12-01",
    today: DAY,
  },
  "rest-periods.end": { id: RST, today: DAY },
  "rest-periods.extend": { id: RST, reviewOn: "2026-12-05", today: DAY },
  "days.mood": { id: DAY, emotionId: EMO, today: DAY },
  "days.clear-mood": { id: DAY, today: DAY },
  "days.line": { id: DAY, text: "한 줄", today: DAY },
  "days.diary": { id: DAY, text: "일기\n두 줄", today: DAY },
  "days.memo": { id: DAY, text: "메모\n두 줄", today: DAY },
  "emotions.create": { id: EMO, name: "감사", emoji: "🙏", today: DAY },
  "emotions.update": { id: EMO, name: "고마움", emoji: "💐", today: DAY },
  "emotions.hide": { id: EMO, today: DAY },
  "emotions.show": { id: EMO, today: DAY },
  "emotions.reorder": { order: [EMO], today: DAY },
  "feedback-reports.create": {
    id: FBK,
    kind: "idea",
    text: "한 줄\n두 줄",
    context: {
      screen: "/day/$date",
      app: { build: "0.0.0", contract: 1 },
      device: {
        os: "android",
        osVersion: "14",
        installed: true,
        persisted: false,
        screen: { width: 390, height: 844 },
        language: "ko-KR",
        timeZone: "Asia/Seoul",
      },
      unsent: 2,
      failures: [{ code: "PHOTO_INVALID", requestId: "req_abc-123" }],
    },
  },
  "photos.attach": { id: PHO, day: DAY, today: DAY },
  "photos.detach": { id: PHO, today: DAY },
};

const filled = (path: string, input: Readonly<Record<string, unknown>>): string =>
  path.replaceAll(/\{(\w+)\}/g, (_, name: string) => String(input[name]));

describe("the web's writes are the contract's", () => {
  for (const [name, input] of Object.entries(inputs)) {
    test(`${name}: the method, the path and the body`, () => {
      const operation = Object.entries(WRITE_OPERATIONS).find(([each]) => each === name)?.[1];
      const spec = operations.find((each) => each.name === name);
      const route = routeOf(name, operation?.method ?? "");
      expect(operation, `${name} is a write of the web`).toBeDefined();
      expect(route, `${name} is a route of the contract`).toBeDefined();
      expect(operation?.path(input as never)).toBe(filled(route?.path ?? "", input));
      // the edge decodes `{ ...body, ...path parameters }` with the input Schema and refuses an excess property
      const params = Object.fromEntries(
        [...(route?.path.matchAll(/\{(\w+)\}/g) ?? [])].map(([, key]) => [key, input[key ?? ""]]),
      );
      // as it goes over the wire: a member that is `undefined` is not sent
      const wire: object = JSON.parse(JSON.stringify(operation?.body?.(input as never) ?? {}));
      const sent = { ...wire, ...params };
      const decoded = Schema.decodeUnknownResult(spec?.spec.input ?? Schema.Never)(sent, {
        onExcessProperty: "error",
      });
      expect(Result.isSuccess(decoded)).toBe(true);
      expect(sent).toEqual(input);
    });
  }

  test("a delete of a repeat and a completion of an occurrence send `today`, not a date they worked out", () => {
    expect(
      WRITE_OPERATIONS["plan-series.delete"].body?.(inputs["plan-series.delete"] as never),
    ).toEqual({
      today: DAY,
    });
    expect(
      WRITE_OPERATIONS["occurrences.complete"].body?.(inputs["occurrences.complete"] as never),
    ).toEqual({ today: DAY });
  });
});

describe("the web's reads are the contract's", () => {
  test("each is a route of the contract", () => {
    expect(routeOf(planItemsList.name, planItemsList.method)?.path).toBe(planItemsList.path({}));
    expect(routeOf(invitesList.name, invitesList.method)?.path).toBe(invitesList.path({}));
    expect(routeOf(whoami.name, whoami.method)?.path).toBe(whoami.path());
    expect(routeOf(feedbackReportsList.name, feedbackReportsList.method)?.path).toBe(
      feedbackReportsList.path({}),
    );
    const range = { from: DAY, to: "2026-12-31" };
    expect(routeOf(planSeriesExpand.name, planSeriesExpand.method)?.path).toBe(
      planSeriesExpand.path(range),
    );
    const expand = operations.find((each) => each.name === planSeriesExpand.name);
    expect(
      Result.isSuccess(
        Schema.decodeUnknownResult(expand?.spec.input ?? Schema.Never)(
          planSeriesExpand.body?.(range),
        ),
      ),
    ).toBe(true);
  });

  test("the plan items are asked for in the query grammar, a page at the collection's largest", () => {
    const registry = ScheduleSpec.collections["plan-items"].query;
    expect(ITEMS_PAGE).toBe(registry.maxLimit);
    expect(Result.isSuccess(parseQuery(registry, stretchInput("2026-11-01", "2026-11-30")))).toBe(
      true,
    );
    expect(Result.isSuccess(parseQuery(registry, WAITING_INPUT))).toBe(true);
  });
});
