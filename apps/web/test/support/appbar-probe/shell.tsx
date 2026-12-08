import { useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  AppBar,
  Button,
  Item,
  Skeleton,
} from "~/shared/ui/index.ts";
import { Fade } from "~/shared/ui/motion/index.ts";

/**
 * The shell's parts that move, as the app draws them (`shell`): the head with its status pill (the test chooses the
 * status), a folding group of two lines with `[data-below]` under it, whose place shows what the opening does to what
 * is below, and a skeleton with its light.
 */
export function ShellScreen() {
  const [value, setValue] = useState("");
  const [phase, setPhase] = useState<"pending" | "loaded" | "error">("pending");
  return (
    <div data-shell="">
      <AppBar title="하루" />
      <main className="flex flex-col gap-3 p-margin">
        <Accordion type="single" collapsible value={value} onValueChange={setValue}>
          <AccordionItem value="rest">
            <AccordionTrigger>{value === "rest" ? "접기" : "2개 더"}</AccordionTrigger>
            <AccordionContent>
              <Item title="넷째 줄" onClick={() => {}} />
              <Item title="다섯째 줄" onClick={() => {}} />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
        <p data-below="" className="h-row">
          아래 줄
        </p>
        <Skeleton className="h-row w-full" />
        <div data-query="">
          <Button size="touch" onClick={() => setPhase(phase === "pending" ? "loaded" : "error")}>
            읽기
          </Button>
          <Fade face={phase} className="h-16">
            {phase === "pending" ? (
              <Skeleton className="h-16" />
            ) : (
              <p role={phase === "error" ? "alert" : undefined} className="h-16">
                {phase === "error" ? "읽지 못했어요" : "읽은 내용"}
              </p>
            )}
          </Fade>
          <p data-query-below="">다음 칸</p>
        </div>
      </main>
    </div>
  );
}
