import { useState, type ReactNode } from "react";
import {
  AppBar,
  Alert,
  BottomSheet,
  Button,
  ConfirmDialog,
  DrawerTitle,
  ErrorState,
  IconButton,
  Progress,
  SectionTitle,
  Skeleton,
  Spinner,
  StatusProvider,
  type StatusSummary,
  TextField,
  TimePickerSheet,
  showToast,
} from "~/shared/ui/index.ts";
import {
  IconChevronLeft,
  IconChevronRight,
  IconSettings,
  IconWifiOff,
} from "~/shared/ui/art/index.ts";
import { Burst } from "~/shared/ui/motion/index.ts";
import { Specimen } from "./specimen.tsx";

const noop = (): void => undefined;

/** The four things the status slot says that look different: each head is the same size, with and without a status. */
const SLOT_STATES: ReadonlyArray<{
  readonly name: string;
  readonly summary: StatusSummary | undefined;
}> = [
  { name: "nothing to say", summary: undefined },
  {
    name: "no connection (warning)",
    summary: {
      tone: "warning",
      mark: "offline",
      more: false,
      label: "no connection",
      key: "offline",
    },
  },
  {
    name: "3 writes waiting (info, with the dot of a second status)",
    summary: {
      tone: "info",
      mark: "info",
      count: 3,
      more: true,
      label: "no connection · 3 writes waiting",
      key: "pending",
    },
  },
  {
    name: "1 write refused (error)",
    summary: {
      tone: "error",
      mark: "info",
      count: 1,
      more: false,
      label: "1 write refused",
      key: "rejected",
    },
  },
];

/** A screen's scroll in a box: what the bar stands over moves under it, and the rule under the bar appears. */
function Scroller({ children }: { readonly children: ReactNode }) {
  return (
    <div className="h-52 overflow-y-auto overscroll-contain border border-border bg-background">
      {children}
      <div className="flex flex-col gap-2 px-margin py-4 text-label text-muted-foreground">
        {Array.from({ length: 14 }, (_, index) => (
          <p key={index}>Scroll this box: the bar stays, a rule shows under it.</p>
        ))}
      </div>
    </div>
  );
}

/** The moment of a sticker that lands and the larger one: a press plays the burst again. */
function BurstDemo() {
  const [round, setRound] = useState(0);
  return (
    <div className="flex items-center gap-6">
      <Button variant="outline" size="touch" onClick={() => setRound(round + 1)}>
        Burst
      </Button>
      <span className="relative grid size-16 place-items-center rounded-full bg-muted">
        <Burst key={`large-${round}`} />
      </span>
      <span className="relative grid size-8 place-items-center rounded-full bg-muted">
        <Burst key={`small-${round}`} pieces={3} reach={18} />
      </span>
    </div>
  );
}

function Overlays() {
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [typed, setTyped] = useState("");
  const [clock, setClock] = useState(false);
  const [time, setTime] = useState("19:30");
  return (
    <div className="flex flex-col gap-2">
      <Button variant="outline" size="touch" onClick={() => showToast({ message: "A toast" })}>
        Toast
      </Button>
      <Button
        variant="outline"
        size="touch"
        onClick={() =>
          showToast({
            message: "A toast with a way back",
            action: { label: "Undo", onClick: noop },
          })
        }
      >
        Toast with an action
      </Button>
      <Button variant="secondary" size="touch" onClick={() => setDialog(true)}>
        ConfirmDialog
      </Button>
      <Button variant="secondary" size="touch" onClick={() => setSheet(true)}>
        BottomSheet
      </Button>
      <Button variant="outline" size="touch" onClick={() => setClock(true)}>
        TimePickerSheet ({time})
      </Button>
      <TimePickerSheet
        open={clock}
        onOpenChange={setClock}
        title="Start"
        value={time}
        clearLabel="Clear"
        onClear={() => setClock(false)}
        onDone={(next) => {
          setTime(next);
          setClock(false);
        }}
      />
      <ConfirmDialog
        open={dialog}
        onOpenChange={setDialog}
        title="Delete this?"
        detail="What is lost, in one sentence."
        actions={[
          { label: "Delete", detail: "What the choice does.", onClick: () => setDialog(false) },
        ]}
        cancelLabel="Cancel"
      />
      <BottomSheet open={sheet} onOpenChange={setSheet}>
        <DrawerTitle className="text-title font-bold">A sheet</DrawerTitle>
        <p className="text-label text-muted-foreground">Drag it down, or press Esc, to close it.</p>
        <TextField
          label="A field in a sheet (the keyboard lifts the sheet)"
          value={typed}
          onValueChange={setTyped}
        />
      </BottomSheet>
    </div>
  );
}

export function FrameSections() {
  return (
    <>
      <Specimen
        name="AppBar"
        note="A tab's first screen: the name large at the left. An entered screen: the way back, the name, two actions."
        cells={{
          default: (
            <div className="col-span-2 flex flex-col gap-3">
              <Scroller>
                <AppBar
                  title="Large title"
                  actions={
                    <IconButton variant="ghost" label="menu" onClick={noop}>
                      <IconSettings size={24} />
                    </IconButton>
                  }
                />
              </Scroller>
              <Scroller>
                <AppBar
                  title="Entered screen"
                  backLabel="back"
                  onBack={noop}
                  actions={
                    <>
                      <IconButton variant="ghost" label="previous" onClick={noop}>
                        <IconChevronLeft size={24} />
                      </IconButton>
                      <IconButton variant="ghost" label="next" onClick={noop}>
                        <IconChevronRight size={24} />
                      </IconButton>
                    </>
                  }
                />
              </Scroller>
            </div>
          ),
        }}
      />
      <Specimen
        name="StatusSlot"
        cells={{
          default: (
            <div className="col-span-2 flex flex-col gap-2">
              {SLOT_STATES.map(({ name, summary }) => (
                <div key={name} className="border border-border bg-background">
                  <StatusProvider
                    view={{ summary, detail: () => <p className="text-body">{summary?.label}</p> }}
                  >
                    <AppBar title={name} backLabel="back" onBack={noop} />
                  </StatusProvider>
                </div>
              ))}
            </div>
          ),
        }}
      />
      <Specimen
        name="SectionTitle"
        cells={{ default: <SectionTitle>A section of a screen</SectionTitle> }}
      />
      <Specimen
        name="Alert (Avara alert, soft)"
        cells={{
          default: (
            <div className="col-span-2 flex flex-col gap-2">
              <Alert role="status" tone="warning" media={<IconWifiOff size={20} />}>
                warning: a condition that stands in the way and can pass
              </Alert>
              <Alert role="alert" tone="error">
                error: what failed and needs the person
              </Alert>
              <Alert role="status" tone="success">
                success: what went well
              </Alert>
              <Alert role="status" tone="info">
                info: a plain fact
              </Alert>
            </div>
          ),
        }}
      />
      <Specimen
        name="Spinner, Skeleton, Progress"
        cells={{
          pending: (
            <div className="flex flex-col gap-3">
              <Spinner aria-label="loading" className="size-6" />
              <Skeleton className="h-6 w-full" />
              <Progress value={40} aria-label="progress" />
            </div>
          ),
        }}
      />
      <Specimen
        name="ErrorState"
        cells={{ error: <ErrorState title="What happened" detail="What to do." onRetry={noop} /> }}
      />
      <Specimen name="Burst" cells={{ default: <BurstDemo /> }} />
      <Specimen
        name="Toast, ConfirmDialog, BottomSheet, TimePickerSheet"
        cells={{ default: <Overlays /> }}
      />
    </>
  );
}
