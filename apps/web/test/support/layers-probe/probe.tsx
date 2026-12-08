/**
 * The app's layers over the router's browser history, as the app has them (`layers-lab.ts` builds this page): the
 * history carries the app's rule for layers (`installLayerHistory`, put on in a layout effect of the app's outermost
 * part as `Providers` puts it), and the screens are the parts the app draws its layers with. `/` is a first screen;
 * `/layers` holds a sheet with a question that opens over it (whose second act closes the sheet under it), a sheet whose
 * choice opens a question as it closes, a question whose act opens another screen without closing first (as 로그아웃's
 * does), a question that keeps itself open while its act waits, a screen-wide layer, the scene of a done day, a time sheet
 * and a toast; the sheet can draw the whole app again over the same history. `/page` is a page with a sheet whose button leaves the page as it closes the sheet (`매월 반복`'s
 * `만들기`). `/write` asks before it is left with what was typed; `/rows/$row` does too, and its `옆 줄` opens the next
 * row in the same page (the same part stays drawn, as a plan's page beside the calendar does).
 */
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { useLayoutEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import "~/app/styles/index.css";
import { installLayerHistory } from "~/shared/lib/history/index.ts";
import {
  BottomSheet,
  Button,
  ConfirmDialog,
  DrawerTitle,
  FullLayer,
  PageShell,
  showToast,
  TimePickerSheet,
  Toasts,
  useLeaveAsk,
  usePageBack,
} from "~/shared/ui/index.ts";
import { DoneScene } from "~/pages/calendar/ui/day/done-scene.tsx";

function Home() {
  const router = useRouter();
  return (
    <main className="flex flex-col gap-3 p-margin" data-screen="home">
      <Button size="touch" onClick={() => router.history.push("/layers")}>
        층들
      </Button>
    </main>
  );
}

function Layers() {
  const router = useRouter();
  const [sheet, setSheet] = useState(false);
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [waiting, setWaiting] = useState({ open: false, busy: false });
  const [picker, setPicker] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [done, setDone] = useState(false);
  const [time, setTime] = useState("09:00");
  const [undone, setUndone] = useState(0);
  const [scene, setScene] = useState({ wrote: 0, closed: 0 });
  return (
    <main className="flex flex-col gap-3 p-margin" data-screen="layers">
      {/* what is behind the scene of a done day is inert, as the day puts it */}
      <div className="contents" inert={done}>
        <Button size="touch" onClick={() => setSheet(true)}>
          시트
        </Button>
        <Button size="touch" onClick={() => setPicker(true)}>
          시각
        </Button>
        <Button size="touch" onClick={() => setPhoto(true)}>
          사진
        </Button>
        <Button size="touch" onClick={() => setDone(true)}>
          해냄
        </Button>
        <Button size="touch" onClick={() => router.history.push("/page")}>
          페이지
        </Button>
        <Button size="touch" onClick={() => router.history.push("/write")}>
          쓰기
        </Button>
        <Button size="touch" onClick={() => router.history.push("/rows/1")}>
          줄
        </Button>
        <Button size="touch" onClick={() => setLeaving(true)}>
          떠나는 확인 창
        </Button>
        <Button size="touch" onClick={() => setWaiting({ open: true, busy: false })}>
          기다리는 확인 창
        </Button>
      </div>
      <p data-time="">{time}</p>
      <p data-undone="">{undone}</p>
      <p data-scene="">{`${scene.wrote} ${scene.closed}`}</p>
      <BottomSheet open={sheet} onOpenChange={setSheet}>
        <div className="flex flex-col gap-3">
          <DrawerTitle className="text-title font-bold">시트</DrawerTitle>
          <Button size="touch" onClick={() => setAsking(true)}>
            확인 창
          </Button>
          <Button
            size="touch"
            onClick={() => {
              setSheet(false);
              setAsking(true);
            }}
          >
            고르기
          </Button>
          <Button
            size="touch"
            onClick={() =>
              showToast({
                message: "내일로 미뤘어요",
                action: { label: "되돌리기", onClick: () => setUndone((count) => count + 1) },
              })
            }
          >
            내일
          </Button>
          <Button size="touch" onClick={drawAgain}>
            다시 그리기
          </Button>
        </div>
      </BottomSheet>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="일정을 지울까요?"
        actions={[
          { label: "지우기", onClick: () => setAsking(false) },
          { label: "시트 닫기", onClick: () => setSheet(false) },
        ]}
        cancelLabel="취소"
      />
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="로그아웃할까요?"
        actions={[{ label: "보내기", onClick: () => router.history.push("/page") }]}
        cancelLabel="취소"
      />
      <ConfirmDialog
        open={waiting.open}
        onOpenChange={(open) => {
          if (!waiting.busy) setWaiting({ open, busy: false });
        }}
        title="보낼까요?"
        actions={[
          { label: "보내기", onClick: () => setWaiting({ open: true, busy: true }) },
          { label: "끝내기", onClick: () => setWaiting({ open: false, busy: false }) },
        ]}
        cancelLabel="취소"
      />
      <TimePickerSheet
        open={picker}
        onOpenChange={setPicker}
        title="시작"
        value={time}
        onDone={(chosen) => {
          setTime(chosen);
          setPicker(false);
        }}
      />
      <FullLayer
        open={photo}
        onOpenChange={setPhoto}
        aria-label="사진"
        className="h-full bg-background"
      >
        <h1>사진</h1>
      </FullLayer>
      {done && (
        <DoneScene
          text="오늘을 다 해냈어요"
          written={false}
          onWrite={() => {
            setDone(false);
            setScene((was) => ({ ...was, wrote: was.wrote + 1 }));
          }}
          onClose={() => {
            setDone(false);
            setScene((was) => ({ ...was, closed: was.closed + 1 }));
          }}
        />
      )}
      <Toasts />
    </main>
  );
}

function RepeatPage() {
  const [open, setOpen] = useState(false);
  return (
    <PageShell title="일정" fallback={{ to: "/" }}>
      <RepeatRow open={open} setOpen={setOpen} />
    </PageShell>
  );
}

function RepeatRow({
  open,
  setOpen,
}: {
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
}) {
  const leave = usePageBack();
  return (
    <>
      <Button size="touch" onClick={() => setOpen(true)}>
        매월 반복
      </Button>
      <BottomSheet open={open} onOpenChange={setOpen}>
        <DrawerTitle>매월 반복</DrawerTitle>
        <Button
          size="touch"
          onClick={() => {
            setOpen(false);
            leave();
          }}
        >
          만들기
        </Button>
      </BottomSheet>
    </>
  );
}

/** A page that asks before it is left with what was typed, and a row of another thing beside it (`/page`). */
function WritePage() {
  return (
    <PageShell title="쓰기" fallback={{ to: "/" }}>
      <WriteForm />
    </PageShell>
  );
}

function WriteForm() {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const { ask } = useLeaveAsk({ changed: typed !== "" });
  return (
    <>
      <input aria-label="제목" value={typed} onChange={(event) => setTyped(event.target.value)} />
      <Button size="touch" onClick={() => router.history.push("/page")}>
        다른 줄
      </Button>
      {ask}
    </>
  );
}

/** A row's page that asks before it is left, and opens the next row in its place (`/rows/$row`): the part stays drawn. */
function RowPage() {
  const row = Number(
    useRouterState({ select: (state) => state.location.pathname.split("/").at(-1) }),
  );
  return (
    <PageShell title={`줄 ${row}`} fallback={{ to: "/" }}>
      <RowForm row={row} />
    </PageShell>
  );
}

function RowForm({ row }: { readonly row: number }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const { ask } = useLeaveAsk({ changed: typed !== "" });
  return (
    <>
      <input aria-label="제목" value={typed} onChange={(event) => setTyped(event.target.value)} />
      <Button size="touch" onClick={() => router.history.push(`/rows/${row + 1}`)}>
        옆 줄
      </Button>
      {ask}
    </>
  );
}

const root = createRootRoute({ component: () => <Outlet /> });
const router = createRouter({
  routeTree: root.addChildren([
    createRoute({ getParentRoute: () => root, path: "/", component: Home }),
    createRoute({ getParentRoute: () => root, path: "/layers", component: Layers }),
    createRoute({ getParentRoute: () => root, path: "/page", component: RepeatPage }),
    createRoute({ getParentRoute: () => root, path: "/write", component: WritePage }),
    createRoute({ getParentRoute: () => root, path: "/rows/$row", component: RowPage }),
  ]),
  history: createBrowserHistory(),
});

/** The app's outermost part: the rule for layers is on while it is drawn, as `Providers` has it. */
function App() {
  useLayoutEffect(() => installLayerHistory(router), []);
  return <RouterProvider router={router} />;
}

const element = document.getElementById("root") as HTMLElement;
let app: Root = createRoot(element);
app.render(<App />);

/** The whole app taken away and drawn again over the same router and history, as a test that opens the app again does. */
function drawAgain(): void {
  setTimeout(() => {
    app.unmount();
    app = createRoot(element);
    app.render(<App />);
  }, 0);
}
