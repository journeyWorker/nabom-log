import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import {
  Button,
  Item,
  MemoriesStack,
  ReorderList,
  StepperContent,
  StepperDots,
} from "~/shared/ui/index.ts";
import { MotionRow, MotionRows } from "~/shared/ui/motion/index.ts";

declare global {
  interface Window {
    /** The order the list gave last (`onReorder`), and how many times it gave one. */
    order?: { readonly ids: ReadonlyArray<string>; readonly times: number };
    /** The second list (`race-rows`), whose rows can be let go out of it: the orders it gave and the rows let go out. */
    raceOrders?: ReadonlyArray<ReadonlyArray<string>>;
    raceOut?: number;
    /** A read lands while a row is carried: the list is given another row at its end. */
    raceRead?: () => void;
  }
}

const RACE = ["가", "나", "다"];

/**
 * A list whose rows can be let go out of it (D100 F6), given a row by a read that lands while one is carried: what it gives
 * is kept on `window.raceOrders`, the rows let go out of it are counted on `window.raceOut`.
 */
function RaceList() {
  const [rows, setRows] = useState(RACE);
  useEffect(() => {
    window.raceRead = () => setRows((now) => [...now, `라${now.length}`]);
  }, []);
  return (
    <ReorderList
      items={rows}
      keyOf={(row) => row}
      nameOf={(row) => row}
      slot="race-rows"
      outside={{
        float: () => {},
        drop: () => {
          window.raceOut = (window.raceOut ?? 0) + 1;
        },
      }}
      onReorder={(ids) => {
        window.raceOrders = [...(window.raceOrders ?? []), ids];
        setRows([...ids]);
      }}
      rowClassName="border-b border-border"
    >
      {(row) => <Item title={row} onClick={() => {}} className="min-w-0 flex-1" />}
    </ReorderList>
  );
}

const ROWS = ["운동", "독서", "물 마시기", "일기"];

/**
 * The parts of the redesign's third stage that move, as the app draws them (`stage3`): a list of four the person orders
 * by its handles (`ReorderList`, what it gives is kept on `window.order`), the steps of the look back with its dots, its
 * body (`[data-step-body]`) and its buttons (`다음`, `뒤로`) under it, and a pile of three photos. Under the first list is a
 * second whose rows can be let go out of it (`RaceList`).
 */
export function Stage3Screen() {
  const [rows, setRows] = useState(ROWS);
  const [at, setAt] = useState(0);
  const [extra, setExtra] = useState(false);
  return (
    <MotionConfig reducedMotion="user">
      <main data-stage3="" className="flex flex-col gap-4 p-margin">
        <ReorderList
          items={rows}
          keyOf={(row) => row}
          nameOf={(row) => row}
          onReorder={(ids) => {
            window.order = { ids, times: (window.order?.times ?? 0) + 1 };
            setRows([...ids]);
          }}
          rowClassName="border-b border-border"
        >
          {(row) => <Item title={row} onClick={() => {}} className="min-w-0 flex-1" />}
        </ReorderList>
        <RaceList />
        <div data-presence-list="">
          <Button size="touch" onClick={() => setExtra(!extra)}>
            줄 바꾸기
          </Button>
          <ul>
            <MotionRows>
              {extra && (
                <MotionRow key="extra">
                  <span data-extra="">새 줄</span>
                </MotionRow>
              )}
              <MotionRow key="kept">
                <span data-kept="">남은 줄</span>
              </MotionRow>
            </MotionRows>
          </ul>
        </div>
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
