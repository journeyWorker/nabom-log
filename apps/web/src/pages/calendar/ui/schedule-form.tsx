import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { PageShell } from "~/shared/ui/index.ts";
import { dayAddress } from "../model/address.ts";
import { ScheduleEditor } from "./schedule-editor.tsx";

/** `/day/$date/new`: a plan to add on that day (and, when it repeats, to start there): the page of a plan, with nothing yet. */
export function ScheduleFormPage({ date }: { readonly date: LocalDate }) {
  return (
    <PageShell title={m.day_form_title_add()} fallback={dayAddress(date)} foot>
      <ScheduleEditor date={date} />
    </PageShell>
  );
}
