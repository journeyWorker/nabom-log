import { MotionConfig } from "motion/react";
import { useState } from "react";
import {
  Button,
  Item,
  MemoriesStack,
  ReorderList,
  StepperContent,
  StepperDots,
} from "~/shared/ui/index.ts";

declare global {
  interface Window {
    /** The order the list gave last (`onReorder`), and how many times it gave one. */
    order?: { readonly ids: ReadonlyArray<string>; readonly times: number };
  }
}

const ROWS = ["운동", "독서", "물 마시기", "일기"];

/**
 * The parts of the redesign's third stage that move, as the app draws them (`stage3`): a list of four the person orders
 * by its handles (`ReorderList`, what it gives is kept on `window.order`), the steps of the look back with its dots, its
 * body (`[data-step-body]`) and its buttons (`다음`, `뒤로`) under it, and a pile of three photos.
 */
export function Stage3Screen() {
  const [rows, setRows] = useState(ROWS);
  const [at, setAt] = useState(0);
  return (
    <MotionConfig reducedMotion="user">
      <main data-stage3="" className="flex flex-col gap-4 p-page">
        <ReorderList
          items={rows}
          keyOf={(row) => row}
          labels={{ up: (row) => `${row} 위로`, down: (row) => `${row} 아래로` }}
          onReorder={(ids) => {
            window.order = { ids, times: (window.order?.times ?? 0) + 1 };
            setRows([...ids]);
          }}
          rowClassName="border-b border-border"
        >
          {(row) => <Item title={row} onClick={() => {}} className="min-w-0 flex-1" />}
        </ReorderList>
        <StepperDots at={at} total={4} label={`${at + 1}/4`} />
        <StepperContent step={String(at)} at={at}>
          <p data-step-body="" className="h-row rounded-surface bg-tile p-3">
            {at + 1}째 걸음
          </p>
        </StepperContent>
        <div data-step-foot="" className="flex gap-2">
          <Button variant="outline" size="touch" onClick={() => setAt(Math.max(0, at - 1))}>
            뒤로
          </Button>
          <Button size="touch" onClick={() => setAt(Math.min(3, at + 1))}>
            다음
          </Button>
        </div>
        <MemoriesStack
          label="사진 3장"
          className="w-40"
          onOpen={() => {}}
          pictures={["bg-kind-todo-soft", "bg-kind-anniversary-soft", "bg-secondary"].map(
            (face) => (
              <span key={face} className={`block size-full ${face}`} />
            ),
          )}
        />
      </main>
    </MotionConfig>
  );
}
