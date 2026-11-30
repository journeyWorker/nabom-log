import { useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  AppBar,
  Item,
  Skeleton,
} from "~/shared/ui/index.ts";

/**
 * The shell's parts that move, as the app draws them (`shell`): the head with its status pill (the test chooses the
 * status), a folding group of two lines with `[data-below]` under it, whose place shows what the opening does to what
 * is below, and a skeleton with its light.
 */
export function ShellScreen() {
  const [value, setValue] = useState("");
  return (
    <div data-shell="">
      <AppBar title="하루" />
      <main className="flex flex-col gap-3 p-page">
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
      </main>
    </div>
  );
}
