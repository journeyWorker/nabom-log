/**
 * The two heads of the app as the app draws them, on the app's own style sheet, for a real browser (`appbar-lab.ts`
 * builds this page): the head of a tab screen (`AppFrame`: the month's large title above the grid, with the tab bar) and
 * the head of an entered screen (`PageShell`: the way back and the name, over a body of its own that scrolls). Their
 * bodies are as long as a screen's list can be. A third, `tight`, is the head of the calendar in another month (the
 * tightest: the large name, 오늘, the step, the menu) over a first line of a body. What the device says (the status slot)
 * is chosen by the test through `window.setStatus(name)`; the page has the slot's provider only, the statuses are
 * the test's, so what is measured is what the head and the slot do to the places around them. The router is the app's own library on a memory history: it has the
 * routes the tab bar links to and none of the screens, which need a server.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import "~/app/styles/index.css";
import { IconChevronLeft, IconChevronRight } from "~/shared/ui/art/index.ts";
import {
  AppBar,
  Button,
  IconButton,
  PageShell,
  SaveSlot,
  StatusProvider,
  type StatusSummary,
} from "~/shared/ui/index.ts";
import { DaySummaryLine } from "~/pages/calendar/ui/day-summary.tsx";
import type { DaySummary } from "~/entities/plan-item/index.ts";
import { Segmented } from "~/shared/ui/segmented.tsx";
import { tellPersonMove } from "~/shared/ui/motion/index.ts";
import type { TabId } from "~/widgets/app-shell/model/tabs.ts";
import type { TabState } from "~/widgets/app-shell/model/use-tabs.ts";
import { Navigation } from "~/widgets/app-shell/ui/tab-bar.tsx";
import { AlertsScreen } from "./alerts.tsx";
import { OverlaysScreen } from "./overlays.tsx";
import { ShellScreen } from "./shell.tsx";
import { Stage3Screen } from "./stage3.tsx";
import { AppFrame, SettingsLink } from "~/widgets/app-shell/index.ts";

const STATUSES: Readonly<Record<string, StatusSummary | undefined>> = {
  none: undefined,
  offline: {
    tone: "warning",
    mark: "offline",
    more: false,
    label: "연결이 없어요",
    key: "offline",
  },
  pending: {
    tone: "info",
    mark: "info",
    count: 3,
    more: true,
    label: "연결이 없어요 · 아직 올리지 못한 기록 3개",
    key: "offline|pending",
  },
  rejected: {
    tone: "error",
    mark: "info",
    count: 1,
    more: true,
    label: "반영하지 못한 기록 1개 · 연결이 없어요",
    key: "rejected|offline",
  },
  /* writes going up with a connection: the pill pulses */
  going: {
    tone: "info",
    mark: "info",
    count: 2,
    more: false,
    label: "아직 올리지 못한 기록 2개",
    key: "pending",
    pulse: true,
  },
};

let status: StatusSummary | undefined;
const listeners = new Set<() => void>();
Object.assign(window, {
  setStatus: (name: string) => {
    status = STATUSES[name];
    for (const listener of listeners) listener();
  },
});
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The slot's provider, with the status the test chose. */
function Statuses({ children }: { readonly children: ReactNode }) {
  const summary = useSyncExternalStore(subscribe, () => status);
  return <StatusProvider view={{ summary, detail: () => <p>상세</p> }}>{children}</StatusProvider>;
}

/** The calendar's head in a month that is not this one (`compact`, as the calendar sets it), with its first line of body. */
function TightHead({ title = "2026년 11월" }: { readonly title?: string }) {
  return (
    <main className="flex flex-1 flex-col gap-3 pb-4">
      <AppBar
        title={title}
        compact
        actions={
          <div className="flex shrink-0 items-center">
            <Button variant="ghost" size="touch" className="min-w-target px-2">
              오늘
            </Button>
            <IconButton variant="ghost" label="이전 달">
              <IconChevronLeft size={24} />
            </IconButton>
            <IconButton variant="ghost" label="다음 달">
              <IconChevronRight size={24} />
            </IconButton>
            <SettingsLink />
          </div>
        }
      />
      <div data-first-line className="h-11 border-b border-border px-margin">
        첫 줄
      </div>
      <div className="h-[1200px]" />
    </main>
  );
}

/** The day's page: the way back, a whole date and the line of the holiday's name under the head. */
function DayHead() {
  return (
    <main className="flex flex-1 flex-col pb-4">
      <AppBar title="11월 27일 금요일" backLabel="뒤로" onBack={() => undefined} />
      <div data-first-line className="flex flex-col px-margin pt-4">
        <p className="h-5 truncate text-label font-medium text-holiday">공휴일</p>
        <p className="pb-2 text-title font-bold">일정 · 4개 중 2개 해냄 · 미룸 1</p>
      </div>
      <div className="h-[1200px]" />
    </main>
  );
}

/** A form that opens on what is there (a flex column with a gap), its `저장` in a `SaveSlot` that the test opens with `window.setChanged(true)`, and a line under it. */
function SaveForm({ gap }: { readonly gap: 4 | 5 }) {
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    Object.assign(window, { setChanged });
  }, []);
  return (
    <main className="flex flex-1 flex-col px-margin pt-4">
      <form
        noValidate
        data-form
        onSubmit={(event) => event.preventDefault()}
        className={gap === 5 ? "flex flex-col gap-5" : "flex flex-col gap-4"}
      >
        <div className="h-14 border border-border">칸</div>
        <SaveSlot show={changed} gap={gap}>
          <Button type="submit" size="primary">
            저장
          </Button>
        </SaveSlot>
        <div data-below className="h-11 border-b border-border">
          아래 줄
        </div>
      </form>
    </main>
  );
}

/** The tabs as the shell draws them (`Navigation`), the lit one and the width chosen by the test (`window.setLit`, `window.setWide`, `window.setGear`). */
function Tabs() {
  const [lit, setLit] = useState<TabId>("day");
  const [wide, setWide] = useState(false);
  const [gear, setGear] = useState(false);
  useEffect(() => {
    /* drawn in the same turn, as a press is: the test reads the first frame after it */
    Object.assign(window, {
      setLit: (id: TabId) => flushSync(() => setLit(id)),
      setWide: (on: boolean) => flushSync(() => setWide(on)),
      setGear: (on: boolean) => flushSync(() => setGear(on)),
    });
  }, []);
  const tabs: TabState = {
    lit,
    gear,
    shown: true,
    fills: false,
    dialog: false,
    press: (tab) => setLit(tab.id),
  };
  return (
    <>
      <Navigation tabs={tabs} wide={wide} where="side" />
      <main className="h-[600px]" />
      <Navigation tabs={tabs} wide={wide} where="under" />
    </>
  );
}

/** A `Segmented` of three, with the chosen one, the disabled mark and the options chosen by the test (`window.setSegment`, `window.setDisabled`, `window.setLong`). */
function SegmentedScreen() {
  const [value, setValue] = useState<string | null>("a");
  const [disabled, setDisabled] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    Object.assign(window, {
      setSegment: (next: string | null) => flushSync(() => setValue(next)),
      setDisabled: (on: boolean) => flushSync(() => setDisabled(on)),
      setLong: (on: boolean) => flushSync(() => setLong(on)),
    });
  }, []);
  return (
    <main className="flex flex-col gap-4 p-4">
      <div data-above className="h-6">
        위 줄
      </div>
      <Segmented
        aria-label="고르기"
        value={value}
        onValueChange={setValue}
        disabled={disabled}
        options={[
          { value: "a", label: "하나" },
          { value: "b", label: long ? "Supercalifragilisticexpialidocious" : "둘" },
          { value: "c", label: "셋" },
        ]}
      />
      <div data-below className="h-11 border-b border-border">
        아래 줄
      </div>
    </main>
  );
}

/** The day's line of numbers over a date line's other lines: `window.setSummary(summary, byPerson)` (`byPerson`: a write of the person comes first). */
function SummaryScreen() {
  const [summary, setSummary] = useState<DaySummary>({ total: 4, done: 3, postponed: 0, bonus: 0 });
  const [date, setDate] = useState("2026-11-30");
  useEffect(() => {
    Object.assign(window, {
      setSummary: (next: DaySummary, byPerson: boolean) => {
        if (byPerson) tellPersonMove();
        flushSync(() => setSummary(next));
      },
      setDate: (next: string) => flushSync(() => setDate(next)),
    });
  }, []);
  return (
    <main className="px-margin pt-4">
      <h2 className="text-title font-bold">11월 30일 월요일</h2>
      <div data-line className="flex h-5 min-w-0 items-baseline">
        <span className="min-w-0">
          <DaySummaryLine key={date} summary={summary} ahead={false} />
        </span>
        <p className="ml-auto pl-3 text-label">공휴일</p>
      </div>
      <div data-weather className="flex h-6 items-center">
        날씨
      </div>
      <div data-below className="h-11 border-b border-border">
        아래 줄
      </div>
    </main>
  );
}

const root = createRootRoute({ component: Outlet });
const nothing = (path: string) =>
  createRoute({ getParentRoute: () => root, path, component: () => null });
const routes = [
  createRoute({
    getParentRoute: () => root,
    path: "/",
    component: () => <AppFrame below={<div aria-hidden style={{ height: 1200 }} />} />,
  }),
  nothing("/someday"),
  nothing("/growth"),
  nothing("/menu"),
  createRoute({ getParentRoute: () => root, path: "/tight", component: () => <TightHead /> }),
  createRoute({
    getParentRoute: () => root,
    path: "/month",
    component: () => <TightHead title="10월" />,
  }),
  createRoute({ getParentRoute: () => root, path: "/day", component: DayHead }),
  createRoute({ getParentRoute: () => root, path: "/form", component: () => <SaveForm gap={4} /> }),
  createRoute({
    getParentRoute: () => root,
    path: "/form5",
    component: () => <SaveForm gap={5} />,
  }),
  createRoute({
    getParentRoute: () => root,
    path: "/page",
    component: () => (
      <PageShell title="제안 보내기" fallback={{ to: "/" }}>
        <ol>
          {Array.from({ length: 60 }, (_, index) => (
            <li key={index} className="h-11 border-b border-border">
              {index + 1}
            </li>
          ))}
        </ol>
      </PageShell>
    ),
  }),
];

const own = [
  createRoute({ getParentRoute: () => root, path: "/tabs", component: Tabs }),
  createRoute({ getParentRoute: () => root, path: "/segmented", component: SegmentedScreen }),
  createRoute({ getParentRoute: () => root, path: "/summary", component: SummaryScreen }),
  createRoute({ getParentRoute: () => root, path: "/overlays", component: OverlaysScreen }),
  createRoute({ getParentRoute: () => root, path: "/shell", component: ShellScreen }),
  createRoute({ getParentRoute: () => root, path: "/stage3", component: Stage3Screen }),
  createRoute({ getParentRoute: () => root, path: "/alerts", component: AlertsScreen }),
];

const asked = new URLSearchParams(location.search).get("screen") ?? "";
const screen = [
  "page",
  "tight",
  "month",
  "day",
  "form",
  "form5",
  "tabs",
  "segmented",
  "summary",
  "overlays",
  "shell",
  "stage3",
  "alerts",
].includes(asked)
  ? `/${asked}`
  : "/";
const router = createRouter({
  routeTree: root.addChildren([...routes, ...own]),
  history: createMemoryHistory({ initialEntries: [screen] }),
});
createRoot(document.getElementById("root") as HTMLElement).render(
  <QueryClientProvider client={new QueryClient()}>
    <Statuses>
      <RouterProvider router={router} />
    </Statuses>
  </QueryClientProvider>,
);
