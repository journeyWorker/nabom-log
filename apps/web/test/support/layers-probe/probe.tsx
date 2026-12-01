/**
 * The app's layers over the router's browser history, as the app has them (`layers-lab.ts` builds this page): the
 * history carries the app's rule for layers (`installLayerHistory`), and the screens are the parts the app draws its
 * layers with. `/` is a first screen; `/layers` holds a sheet with a question that opens over it, a sheet whose choice
 * opens a question as it closes, a screen-wide layer, the scene of a done day, a time sheet and a toast; `/page` is a
 * page with a sheet whose button leaves the page as it closes the sheet (`매월 반복`'s `만들기`).
 */
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useRouter,
} from "@tanstack/react-router";
import { useState } from "react";
import { createRoot } from "react-dom/client";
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
    <main className="flex flex-col gap-3 p-page" data-screen="home">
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
  const [picker, setPicker] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [done, setDone] = useState(false);
  const [time, setTime] = useState("09:00");
  const [undone, setUndone] = useState(0);
  return (
    <main className="flex flex-col gap-3 p-page" data-screen="layers">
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
      <p data-time="">{time}</p>
      <p data-undone="">{undone}</p>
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
        </div>
      </BottomSheet>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="일정을 지울까요?"
        actions={[{ label: "지우기", onClick: () => setAsking(false) }]}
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
          written
          onWrite={() => setDone(false)}
          onClose={() => setDone(false)}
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

const root = createRootRoute({ component: () => <Outlet /> });
const router = createRouter({
  routeTree: root.addChildren([
    createRoute({ getParentRoute: () => root, path: "/", component: Home }),
    createRoute({ getParentRoute: () => root, path: "/layers", component: Layers }),
    createRoute({ getParentRoute: () => root, path: "/page", component: RepeatPage }),
    createRoute({ getParentRoute: () => root, path: "/write", component: WritePage }),
  ]),
  history: createBrowserHistory(),
});
installLayerHistory(router);
createRoot(document.getElementById("root") as HTMLElement).render(
  <RouterProvider router={router} />,
);
