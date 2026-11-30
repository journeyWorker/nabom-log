import { motion } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { cn } from "../lib/classes/index.ts";
import { Pressable } from "./button.tsx";
import { SPRINGS } from "./motion/tokens.ts";

type Vertex = { readonly x: number; readonly y: number; readonly r: number };

/**
 * One closed path through `points` with each corner rounded (Avara's `roundedPolygon`, squircle smoothing 0.6): the back
 * of the folder and its tab are one outline, so the join of the two has no notch.
 */
const roundedPath = (points: ReadonlyArray<Vertex>, smoothing = 0.6): string => {
  const n = points.length;
  const unit = (x: number, y: number) => {
    const length = Math.hypot(x, y) || 1;
    return { x: x / length, y: y / length };
  };
  const corners = points.map((p, i) => {
    const prev = points[(i - 1 + n) % n] ?? p;
    const next = points[(i + 1) % n] ?? p;
    const inV = unit(p.x - prev.x, p.y - prev.y);
    const outV = unit(next.x - p.x, next.y - p.y);
    const phi = Math.acos(Math.max(-1, Math.min(1, inV.x * outV.x + inV.y * outV.y)));
    const flat = phi < 1e-4;
    const t = flat ? 0 : p.r * Math.tan(phi / 2);
    const dC = flat ? 0 : t * (1 - ((4 / 3) * Math.tan(phi / 4)) / Math.tan(phi / 2));
    return { p, inV, outV, dC, T: t * (1 + smoothing) };
  });
  for (let i = 0; i < n; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % n];
    if (a === undefined || b === undefined) continue;
    const edge = Math.hypot(b.p.x - a.p.x, b.p.y - a.p.y);
    const need = a.T + b.T;
    if (need > edge && need > 0) {
      const k = edge / need;
      a.T *= k;
      a.dC *= k;
      b.T *= k;
      b.dC *= k;
    }
  }
  const fixed = (value: number): string => value.toFixed(2);
  return `${corners
    .map(({ p, inV, outV, T, dC }, i) =>
      [
        `${i === 0 ? "M" : "L"} ${fixed(p.x - inV.x * T)} ${fixed(p.y - inV.y * T)}`,
        `C ${fixed(p.x - inV.x * dC)} ${fixed(p.y - inV.y * dC)} ${fixed(p.x + outV.x * dC)} ${fixed(p.y + outV.y * dC)} ${fixed(p.x + outV.x * T)} ${fixed(p.y + outV.y * T)}`,
      ].join(" "),
    )
    .join(" ")} Z`;
};

/** Where a paper rests in the folder: the front one straight, the ones behind tilted out to either side (Avara's tucked stack). */
const TUCKED = [
  { x: 0, rotate: 0 },
  { x: 0.11, rotate: 5 },
  { x: -0.1, rotate: -5 },
] as const;

/**
 * Avara's `folder` (motion), cut to what a door needs: a folder of the `secondary` face (Avara's frosted pocket is a
 * solid lighter face: no blur) with up to three papers peeking out of it (`papers`: the month's photos), the name on its
 * pocket and a short line under it (`count`). The whole folder is one press (`onOpen`), named by its label. A pointer over
 * it, the focus or a press tips the pocket open and lifts the papers a little; reduced motion draws it at rest.
 * `size` is its width in px.
 */
export function Folder({
  label,
  count,
  papers,
  size = 168,
  onOpen,
  className,
}: {
  readonly label: string;
  readonly count?: string | undefined;
  /** What the papers show, the front one first; three at most. With none, three blank papers peek out. */
  readonly papers: ReadonlyArray<ReactNode>;
  readonly size?: number;
  readonly onOpen: () => void;
  readonly className?: string;
}) {
  const [open, setOpen] = useState(false);
  const w = size;
  const h = w * 0.82;
  const pocketH = h * 0.6;
  const tabW = w * 0.42;
  const tabH = h * 0.13;
  const r = w * 0.08;
  const back = useMemo(
    () =>
      roundedPath([
        { x: 0, y: 0, r: r * 0.55 },
        { x: tabW - tabH * 1.1, y: 0, r: r * 0.9 },
        { x: tabW, y: tabH, r: r * 1.2 },
        { x: w, y: tabH, r },
        { x: w, y: h, r },
        { x: 0, y: h, r },
      ]),
    [w, h, tabW, tabH, r],
  );
  const shown: ReadonlyArray<ReactNode> =
    papers.length > 0 ? papers.slice(0, 3) : [null, null, null];
  const cardW = w * 0.56;
  const cardH = h * 0.56;
  return (
    <Pressable
      aria-label={label}
      onClick={onOpen}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      data-slot="folder"
      className={cn("flex flex-col items-start gap-2 rounded-surface p-1", className)}
    >
      <span
        aria-hidden
        className="relative block"
        style={{ width: w, height: h, perspective: 900 }}
      >
        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          className="absolute inset-0 drop-shadow-sm"
        >
          <path d={back} className="fill-secondary" />
        </svg>
        {shown
          .map((paper, at) => {
            const place = TUCKED[at] ?? TUCKED[0];
            return (
              <motion.span
                key={at}
                className="absolute top-0 left-1/2 overflow-hidden rounded-chip bg-card shadow-raised ring-1 ring-border"
                style={{ width: cardW, height: cardH, marginLeft: -cardW / 2 }}
                initial={false}
                animate={{
                  x: place.x * w,
                  y: h * 0.2 - (open ? h * 0.16 + at * 2 : 0),
                  rotate: place.rotate * (open ? 1.6 : 1),
                }}
                transition={SPRINGS.settle}
              >
                {paper ?? (
                  <span className="flex h-full flex-col gap-1.5 p-2">
                    <span className="h-1/2 rounded-sm bg-muted" />
                    <span className="h-1.5 w-3/4 rounded-full bg-muted" />
                    <span className="h-1.5 w-1/2 rounded-full bg-muted" />
                  </span>
                )}
              </motion.span>
            );
          })
          .toReversed()}
        <motion.span
          className="absolute inset-x-0 bottom-0 flex origin-bottom items-end justify-start overflow-hidden px-3 pb-2.5 text-secondary-foreground shadow-raised"
          style={{
            height: pocketH,
            borderRadius: r * 1.25,
            background: "color-mix(in oklch, var(--secondary) 72%, var(--card))",
          }}
          initial={false}
          animate={{ rotateX: open ? -24 : 0 }}
          transition={SPRINGS.settle}
        >
          <span className="flex min-w-0 flex-col items-start">
            <span className="truncate text-label font-bold">{label}</span>
            {count !== undefined && <span className="tabular text-caption">{count}</span>}
          </span>
        </motion.span>
      </span>
    </Pressable>
  );
}
