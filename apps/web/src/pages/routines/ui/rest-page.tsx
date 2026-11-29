import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { decideRoutine, type RoutineRefusal } from "@nabom/domain";
import { useId, useState } from "react";
import type { RestSearch } from "../model/rest-search.ts";
import {
  restableRoutines,
  restStickerConflict,
  RoutineDot,
  useRoutineActions,
  useRoutineData,
  type RoutineData,
} from "~/entities/routine/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { eun } from "~/shared/lib/josa.ts";
import { formatShort, monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import {
  Button,
  ErrorState,
  Field,
  FieldError,
  FieldLabel,
  FieldSet,
  PageShell,
  RoundCheck,
  Segmented,
  showToast,
  Skeleton,
  usePageBack,
} from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { DateField } from "./date-field.tsx";

type Span = "today" | "range";

const REFUSALS: Readonly<Partial<Record<RoutineRefusal, Say>>> = {
  "rest-open-end": m.routine_rest_end_required,
  "rest-range": m.routine_rest_range_backwards,
  archived: m.routine_rest_archived,
};

interface Plan {
  readonly routines: ReadonlyArray<string>;
  readonly from: LocalDate;
  readonly to?: LocalDate;
  readonly reviewOn?: LocalDate;
}

/** What is wrong with a rest: the sentence, and the day to open when a sticker on that day is the reason. */
interface Problem {
  readonly message: string;
  readonly day?: LocalDate;
}

/** What is wrong with a rest, by the rule the server decides by (`decideRoutine`), or nothing. */
const problemOf = (data: RoutineData, plan: Plan, today: LocalDate): Problem | undefined => {
  if (plan.routines.length === 0) return { message: m.routine_rest_routines_required() };
  const decision = decideRoutine(data.world, {
    kind: "start-rest",
    id: "rst_preview",
    ...plan,
    today,
  });
  if (!decision.refused) return undefined;
  if (decision.refusal === "rest-range" && plan.to === undefined)
    return { message: m.routine_rest_review_before() };
  if (decision.refusal === "rest-sticker") {
    const stuck = restStickerConflict(data, plan.routines, plan.from, plan.to);
    if (stuck !== undefined)
      return {
        message: m.routine_rest_sticker({
          name: stuck.routine.name,
          date: formatShort(stuck.on),
        }),
        day: stuck.on,
      };
  }
  return { message: (REFUSALS[decision.refusal] ?? m.errors_invalid)() };
};

function RoutineChoice({
  id,
  name,
  color,
  selected,
  onChange,
}: {
  readonly id: string;
  readonly name: string;
  readonly color: Parameters<typeof RoutineDot>[0]["color"];
  readonly selected: boolean;
  readonly onChange: (selected: boolean) => void;
}) {
  const labelId = `${id}-label`;
  return (
    <Field orientation="horizontal" className="items-center">
      <RoundCheck id={id} checked={selected} onCheckedChange={onChange} aria-labelledby={labelId} />
      <RoutineDot color={color} className="size-sticker" />
      <FieldLabel
        id={labelId}
        htmlFor={id}
        className="min-h-target flex-1 cursor-pointer text-body leading-normal"
      >
        {name}
      </FieldLabel>
    </Field>
  );
}

/**
 * 쉬기: the routines to rest (one or several at once), and the days: today alone, or from a day to a day. A rest with
 * no last day needs a day to look again; the app never ends a rest itself. What is wrong is said under the button (a
 * sticker in the way names the routine and the day, and opens that day), and the choices stay. A rest that was made
 * says so in a toast that can put it back.
 */
function RestForm() {
  const router = useRouter();
  const navigate = useNavigate();
  const search = useSearch({ from: "/_app/routines/rest" });
  const today = todayOf();
  const { data, status, refetch } = useRoutineData(monthOf(today));
  const actions = useRoutineActions();
  const listed = restableRoutines(data);
  /* the choices are in the address (replaced as they are made), so the history brings the form back as it was left */
  const chosen = search.chosen ?? (search.routine === undefined ? [] : [search.routine]);
  const span: Span = search.span ?? "today";
  const from = search.from ?? today;
  const to = search.to;
  const reviewOn = search.review;
  const keep = (patch: Partial<RestSearch>): void =>
    void navigate({ to: ".", search: (previous) => ({ ...previous, ...patch }), replace: true });
  const [problem, setProblem] = useState<Problem | undefined>(undefined);
  const base = useId();
  const problemId = useId();

  const leave = usePageBack();

  const submit = async (): Promise<void> => {
    const plan: Plan =
      span === "today"
        ? { routines: chosen, from: today, to: today }
        : {
            routines: chosen,
            from,
            ...(to === undefined ? {} : { to }),
            ...(to === undefined && reviewOn !== undefined ? { reviewOn } : {}),
          };
    const wrong = problemOf(data, plan, today);
    setProblem(wrong);
    if (wrong === undefined) {
      const names = listed
        .filter((each) => chosen.includes(each.id))
        .map((each) => each.name)
        .join(", ");
      const id = await actions.rest(plan);
      /* a write the device could not keep says so and leaves the choices where they are */
      if (id === undefined) return;
      showToast({
        message:
          span === "today"
            ? m.routine_rest_today_toast({ names, eun: eun(names) })
            : m.routine_rest_made_toast({ names }),
        action: { label: m.common_undo(), onClick: () => void actions.endRest(id) },
      });
      leave();
    }
  };

  const change =
    <Value,>(set: (value: Value) => void) =>
    (value: Value) => {
      set(value);
      setProblem(undefined);
    };
  const setSpan = (value: Span): void => keep({ span: value });
  const setTo = (value: LocalDate | undefined): void => keep({ to: value });
  const setReviewOn = (value: LocalDate | undefined): void => keep({ review: value });

  return (
    <>
      {status === "pending" && <Skeleton className="h-24 w-full" />}
      {status === "error" && (
        <ErrorState
          title={m.errors_load_title()}
          detail={m.errors_load_detail()}
          onRetry={refetch}
        />
      )}
      {status === "success" && (
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <FieldSet className="gap-1">
            <FieldLabel>{m.routine_rest_routines()}</FieldLabel>
            <div className="flex flex-col">
              {listed.map((each) => (
                <RoutineChoice
                  key={each.id}
                  id={`${base}-${each.id}`}
                  name={each.name}
                  color={each.color}
                  selected={chosen.includes(each.id)}
                  onChange={(selected) => {
                    keep({
                      chosen: selected
                        ? [...chosen, each.id]
                        : chosen.filter((id) => id !== each.id),
                    });
                    setProblem(undefined);
                  }}
                />
              ))}
            </div>
          </FieldSet>
          <Field className="gap-2">
            <Segmented
              aria-label={m.routine_rest_title()}
              value={span}
              onValueChange={change(setSpan)}
              options={[
                { value: "today", label: m.routine_rest_today() },
                { value: "range", label: m.routine_rest_range() },
              ]}
            />
          </Field>
          <Collapse show={span === "range"}>
            <div className="flex flex-col gap-4">
              <DateField
                label={m.routine_rest_start()}
                value={from}
                min={today}
                onChange={change((day: LocalDate) =>
                  keep({ from: day, ...(to !== undefined && to < day ? { to: undefined } : {}) }),
                )}
              />
              <DateField
                label={m.routine_rest_last()}
                value={to}
                min={from}
                onChange={change(setTo)}
                onClear={() => change(setTo)(undefined)}
              />
              <Collapse show={to === undefined}>
                <DateField
                  label={m.routine_rest_review()}
                  value={reviewOn}
                  min={from}
                  onChange={change(setReviewOn)}
                />
              </Collapse>
            </div>
          </Collapse>
          <Field data-invalid={problem !== undefined} className="gap-2">
            <Button
              type="submit"
              size="primary"
              aria-describedby={problem === undefined ? undefined : problemId}
            >
              {m.routine_rest()}
            </Button>
            <FieldError id={problemId}>
              {problem?.message}
              {problem?.day !== undefined && (
                <>
                  {" "}
                  <Button
                    variant="link"
                    className="inline h-auto p-0 align-baseline text-sm whitespace-normal underline"
                    onClick={() => {
                      const day = problem.day;
                      if (day !== undefined)
                        void router.navigate({ to: "/day/$date", params: { date: day } });
                    }}
                  >
                    {m.day_view_date({ date: formatShort(problem.day) })}
                  </Button>
                </>
              )}
            </FieldError>
          </Field>
        </form>
      )}
    </>
  );
}

/** 쉬기 is a form: it is a page of its own over the tabs (`PageShell`), and the way back goes to where it was opened from. */
export function RestPage() {
  return (
    <PageShell title={m.routine_rest_title()} fallback={{ to: "/routines" }}>
      <RestForm />
    </PageShell>
  );
}
