import { useState } from "react";
import {
  BottomSheet,
  Button,
  ConfirmDialog,
  DrawerTitle,
  showToast,
  Toasts,
} from "~/shared/ui/index.ts";

/**
 * What floats over a screen, as the app draws it (`overlays`): a few rows behind, `미루기` (a short sheet whose `내일`
 * shows a toast with `되돌리기`), `긴 시트` (a sheet whose body is longer than the window and scrolls), `달력 시트` (a
 * sheet whose body is at its top with a scroller of its own inside, `[data-inner]`, as the calendar of 날짜 고르기) and
 * `지우기` (a question). `[data-undone]` counts the presses of `되돌리기`.
 */
export function OverlaysScreen() {
  const [sheet, setSheet] = useState<"short" | "long" | "inner" | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const [undone, setUndone] = useState(0);
  return (
    <main className="flex flex-col gap-3 p-margin" data-overlays="">
      {["첫 줄", "둘째 줄"].map((name) => (
        <Button key={name} variant="outline" size="touch" data-behind="">
          {name}
        </Button>
      ))}
      <Button size="touch" onClick={() => setSheet("short")}>
        미루기
      </Button>
      <Button size="touch" onClick={() => setSheet("long")}>
        긴 시트
      </Button>
      <Button size="touch" onClick={() => setSheet("inner")}>
        달력 시트
      </Button>
      <Button variant="destructive" size="touch" onClick={() => setAsking(true)}>
        지우기
      </Button>
      <p data-undone="">{undone}</p>
      <BottomSheet
        open={sheet !== undefined}
        onOpenChange={(open) => {
          if (!open) setSheet(undefined);
        }}
      >
        <div className="flex flex-col gap-3">
          <DrawerTitle className="text-title font-bold">미루기</DrawerTitle>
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
          <Button variant="outline" size="touch">
            날짜 고르기
          </Button>
          {sheet === "long" &&
            Array.from({ length: 40 }, (_, index) => (
              <p key={index} className="h-11 border-b border-border" data-line="">
                {index + 1}
              </p>
            ))}
          {sheet === "inner" && (
            <div data-inner="" className="h-30 overflow-y-auto overscroll-contain">
              {Array.from({ length: 30 }, (_, index) => (
                <p key={index} className="h-11 border-b border-border">
                  {index + 1}
                </p>
              ))}
            </div>
          )}
        </div>
      </BottomSheet>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="일정을 지울까요?"
        detail="지우면 되돌릴 수 없어요."
        actions={[{ label: "지우기", onClick: () => setAsking(false) }]}
        cancelLabel="취소"
      />
      <Toasts />
    </main>
  );
}
