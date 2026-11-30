import { IconClose, IconPlus } from "~/shared/ui/art/index.ts";
import { Button, IconButton, ListRow, Pressable } from "~/shared/ui/index.ts";
import { FORCED, Specimen, Wide } from "./specimen.tsx";

const VARIANTS = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "destructive-text",
  "link",
] as const;
type Variant = (typeof VARIANTS)[number];

/** What the press of each variant looks like: the part's own `hover:`/`active:` face (the primary one also drops its edge). */
const PRESSED: Readonly<Record<Variant, string>> = {
  default: "bg-primary/80",
  secondary: "bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]",
  outline: "bg-input/50",
  ghost: "bg-muted",
  destructive: "bg-destructive/90",
  "destructive-text": "bg-muted",
  link: "underline",
};

const noop = (): void => undefined;

function ButtonSpecimen({ variant }: { readonly variant: Variant }) {
  const label = variant;
  return (
    <Specimen
      name={`Button / ${variant}`}
      cells={{
        default: (
          <Button variant={variant} size="touch" onClick={noop}>
            {label}
          </Button>
        ),
        pressed: (
          <Button variant={variant} size="touch" className={PRESSED[variant]} onClick={noop}>
            {label}
          </Button>
        ),
        focus: (
          <Button variant={variant} size="touch" className={FORCED.focusRing} onClick={noop}>
            {label}
          </Button>
        ),
        disabled: (
          <Button variant={variant} size="touch" disabled>
            {label}
          </Button>
        ),
        pending: (
          <Button variant={variant} size="touch" pending>
            {label}
          </Button>
        ),
        error: (
          <Button variant={variant} size="touch" aria-invalid onClick={noop}>
            {label}
          </Button>
        ),
      }}
    />
  );
}

export function PressSections() {
  return (
    <>
      <Specimen
        name="Button / primary (the one main act, 54px, a green pill, D96)"
        note="Avara's ui-button. Pressed: it sinks to 0.98. Pending: 40%, keeps its focus, a mark beside the label, takes no press."
        cells={{
          default: (
            <Button size="primary" onClick={noop}>
              primary
            </Button>
          ),
          pressed: (
            <Button size="primary" className="translate-y-[3px] shadow-none" onClick={noop}>
              primary
            </Button>
          ),
          focus: (
            <Button size="primary" className={FORCED.focusRing} onClick={noop}>
              primary
            </Button>
          ),
          disabled: (
            <Button size="primary" disabled>
              primary
            </Button>
          ),
          pending: (
            <Button size="primary" pending>
              primary
            </Button>
          ),
          error: (
            <Button size="primary" aria-invalid onClick={noop}>
              primary
            </Button>
          ),
        }}
      />
      {VARIANTS.map((variant) => (
        <ButtonSpecimen key={variant} variant={variant} />
      ))}
      <Specimen
        name="IconButton / ghost, outline"
        cells={{
          default: (
            <div className="flex gap-2">
              <IconButton variant="ghost" label="close" onClick={noop}>
                <IconClose />
              </IconButton>
              <IconButton label="close" onClick={noop}>
                <IconClose />
              </IconButton>
            </div>
          ),
          pressed: (
            <div className="flex gap-2">
              <IconButton variant="ghost" label="close" className="bg-muted" onClick={noop}>
                <IconClose />
              </IconButton>
              <IconButton label="close" className="bg-accent" onClick={noop}>
                <IconClose />
              </IconButton>
            </div>
          ),
          focus: (
            <div className="flex gap-2">
              <IconButton variant="ghost" label="close" className={FORCED.focusRing} onClick={noop}>
                <IconClose />
              </IconButton>
              <IconButton label="close" className={FORCED.focusRing} onClick={noop}>
                <IconClose />
              </IconButton>
            </div>
          ),
          disabled: (
            <div className="flex gap-2">
              <IconButton variant="ghost" label="close" disabled>
                <IconClose />
              </IconButton>
              <IconButton label="close" disabled>
                <IconClose />
              </IconButton>
            </div>
          ),
          pending: (
            <div className="flex gap-2">
              <IconButton variant="ghost" label="close" pending>
                <IconClose />
              </IconButton>
              <IconButton label="close" pending>
                <IconClose />
              </IconButton>
            </div>
          ),
          error: (
            <div className="flex gap-2">
              <IconButton variant="ghost" label="close" aria-invalid onClick={noop}>
                <IconClose />
              </IconButton>
              <IconButton label="close" aria-invalid onClick={noop}>
                <IconClose />
              </IconButton>
            </div>
          ),
        }}
      />
      <Wide
        name="ListRow"
        note="Square, to the edge, 48px. A press takes the accent face; a row with a screen behind it has no mark at its end."
        cells={{
          default: (
            <ListRow
              leading={<IconPlus size={20} />}
              title="A line of a list"
              subtitle="and its quiet line"
              onClick={noop}
            />
          ),
          pressed: (
            <ListRow
              className="bg-accent"
              title="A line of a list"
              subtitle="pressed"
              onClick={noop}
            />
          ),
          focus: (
            <ListRow
              className={FORCED.focusInset}
              title="A line of a list"
              subtitle="focused"
              onClick={noop}
            />
          ),
          disabled: <ListRow title="A line of a list" subtitle="disabled" disabled />,
          pending: <ListRow title="A line of a list" subtitle="pending" pending />,
          selected: (
            <ListRow
              title="A line of a list"
              subtitle="selected"
              trailing="2"
              selected
              onClick={noop}
            />
          ),
          error: <ListRow title="A line of a list" subtitle="error" invalid onClick={noop} />,
        }}
      />
      <Specimen
        name="Pressable (a press with no look of its own)"
        note="The focus ring and the 44px, nothing else."
        cells={{
          default: (
            <Pressable className="rounded-full border border-border px-4" onClick={noop}>
              pressable
            </Pressable>
          ),
          focus: (
            <Pressable
              className="rounded-full border border-border px-4 ring-2 ring-ring"
              onClick={noop}
            >
              pressable
            </Pressable>
          ),
          disabled: (
            <Pressable className="rounded-full border border-border px-4 opacity-50" disabled>
              pressable
            </Pressable>
          ),
        }}
      />
    </>
  );
}
