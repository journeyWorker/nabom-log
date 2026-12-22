import { ImageFade } from "~/shared/ui/motion/index.ts";
import { useState } from "react";
import { characters } from "~/shared/brand/index.ts";
import { IconArrowRight, IconClose } from "~/shared/ui/art/index.ts";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  AppBar,
  Button,
  Card,
  CardContent,
  CardFooter,
  EmptyStart,
  ErrorState,
  IconButton,
  Item,
  Skeleton,
  Spinner,
  StatusProvider,
} from "~/shared/ui/index.ts";
import { Specimen } from "./specimen.tsx";

const noop = (): void => {};

function AccordionCell({ open }: { readonly open: boolean }) {
  const [value, setValue] = useState(open ? "rest" : "");
  return (
    <Accordion type="single" collapsible value={value} onValueChange={setValue}>
      <AccordionItem value="rest">
        <AccordionTrigger>{value === "rest" ? "Fold" : "2 more"}</AccordionTrigger>
        <AccordionContent>
          <Item title="A fourth line" onClick={noop} />
          <Item title="A fifth line" onClick={noop} />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

/** The status pill of the head while writes go up: the ring spreads from the disc (and not with reduced motion). */
function PulseCell() {
  return (
    <div className="border border-border bg-background">
      <StatusProvider
        view={{
          summary: {
            tone: "info",
            mark: "info",
            count: 2,
            more: false,
            label: "2 writes going up",
            key: "pending",
            pulse: true,
          },
          detail: () => <p className="text-body">2 writes going up</p>,
        }}
      >
        <AppBar title="going up (pulse)" backLabel="back" onBack={noop} />
      </StatusProvider>
    </div>
  );
}

/** The shell's parts that the Avara step put in place in stage 2: alert, accordion, item, card, skeleton, loader, pill. */
export function ShellSections() {
  return (
    <>
      <Specimen
        name="Alert (Avara alert, soft): a word of Ttottungi, a notice, a failed read"
        note="The tone comes in from the left. Buttons stand under the words on a phone, beside them from 640px."
        cells={{
          default: (
            <div className="col-span-2 flex flex-col gap-2">
              <Alert
                tone="brand"
                media={
                  <ImageFade
                    src={characters.ttottungi.wave}
                    width={267}
                    height={256}
                    alt=""
                    draggable={false}
                    className="h-10 w-auto"
                  />
                }
                action={
                  <>
                    <Button variant="outline" size="touch" onClick={noop}>
                      Write
                    </Button>
                    <IconButton variant="ghost" label="Not today" onClick={noop}>
                      <IconClose size={20} />
                    </IconButton>
                  </>
                }
              >
                How was your day?
              </Alert>
              <Alert tone="warning" role="status" title="No place to keep records">
                This browser keeps nothing; what is written goes when the tab closes.
              </Alert>
            </div>
          ),
          error: <ErrorState title="Could not read the day" detail="Try again." onRetry={noop} />,
        }}
      />
      <Specimen
        name="Accordion (Avara ui-accordion on Radix): a group that folds"
        note="200ms open and shut, what is below gives room; reduced motion opens at once."
        cells={{ default: <AccordionCell open={false} />, selected: <AccordionCell open /> }}
      />
      <Specimen
        name="Item (Avara item): media, title, description, actions"
        cells={{
          default: (
            <Item
              media={<span className="size-sticker rounded-full bg-kind-todo-mark" />}
              title="A line of a list"
              description="its quiet line"
              actions={<IconArrowRight size={20} />}
              onClick={noop}
            />
          ),
          pending: <Item title="Signing out" pending onClick={noop} />,
          selected: <Item title="6 a.m." selected onClick={noop} />,
          error: <Item title="Title" actions="missing" invalid onClick={noop} />,
          disabled: <Item title="Time" actions="all day" disabled onClick={noop} />,
        }}
      />
      <Specimen
        name="EmptyStart (Avara item, card): a screen with nothing yet"
        cells={{
          default: (
            <EmptyStart
              picture={<ImageFade src={characters.ttongguri.sit} alt="" className="h-16 w-auto" />}
              line="A month of days gathers here."
              start={{ label: "Write today", onClick: noop }}
              className="mx-0 my-0"
            />
          ),
        }}
      />
      <Specimen
        name="Card (Avara card): a day that is done"
        cells={{
          default: (
            <Card>
              <CardContent className="flex flex-col gap-1 pt-5">
                <p className="text-title font-bold">All done today</p>
                <p className="text-label text-muted-foreground">Three of three.</p>
                <ImageFade src={characters.ttottungi.jump} alt="" className="h-20 w-auto" />
              </CardContent>
              <CardFooter>
                <Button size="touch" onClick={noop}>
                  Look back
                </Button>
              </CardFooter>
            </Card>
          ),
        }}
      />
      <Specimen
        name="Skeleton (Avara skeleton, shimmer), Spinner (Avara loader)"
        note="The light stops with reduced motion; the room is the size of what comes."
        cells={{
          pending: (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-row w-full" />
              <Skeleton className="h-24 w-full rounded-surface" />
              <Spinner className="size-6" />
            </div>
          ),
        }}
      />
      <Specimen name="Status pill (Avara live-pulse-pill)" cells={{ pending: <PulseCell /> }} />
    </>
  );
}
