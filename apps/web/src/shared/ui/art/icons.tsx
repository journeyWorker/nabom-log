import type { ReactNode } from "react";
import { ArtSvg, type ArtProps } from "./art-svg.tsx";

/* One set: 24px grid, stroke 2, round ends and joins, no fill, color from currentColor. */

function Icon({ size = 24, className, title, children }: ArtProps & { children: ReactNode }) {
  return (
    <ArtSvg viewBox="0 0 24 24" width={size} height={size} className={className} title={title}>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </g>
    </ArtSvg>
  );
}

export function IconChevronLeft(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M15 5L8 12L15 19" />
    </Icon>
  );
}

export function IconChevronUp(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M5 15L12 8L19 15" />
    </Icon>
  );
}

export function IconChevronRight(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M9 5L16 12L9 19" />
    </Icon>
  );
}

export function IconPlus(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M12 5V19M5 12H19" />
    </Icon>
  );
}

export function IconClose(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M6 6L18 18M18 6L6 18" />
    </Icon>
  );
}

export function IconArrowRight(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M5 12H19M13 6L19 12L13 18" />
    </Icon>
  );
}

/** Up and down: the order of a list is changed by these, and a disclosure that is open points up. */
export function IconArrowUp(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M12 19V5M6 11L12 5L18 11" />
    </Icon>
  );
}

export function IconArrowDown(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M12 5V19M6 13L12 19L18 13" />
    </Icon>
  );
}

/** The way back from an entered screen: always an arrow, never a chevron (a chevron turns a month or a week). */
export function IconArrowLeft(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M19 12H5M11 6L5 12L11 18" />
    </Icon>
  );
}

/** Tab: the day. A sun: it reads as today, where a clock reads as time or as what is past. */
export function IconDay(props: ArtProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3V5M12 19V21M3 12H5M19 12H21M5.6 5.6L7 7M17 17L18.4 18.4M5.6 18.4L7 17M17 7L18.4 5.6" />
    </Icon>
  );
}

/** Tab: to-dos. Two lines, each with its tick. */
export function IconTodo(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M4 7.5L5.5 9L8 6M4 16.5L5.5 18L8 15" />
      <path d="M12 7.5H20M12 16.5H20" />
    </Icon>
  );
}

/** The gear: the way to the menu and the settings, at the right of the growth tab's head. */
export function IconSettings(props: ArtProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="3" />
      <path
        d="M10.3 3.5H13.7L14.2 5.7L15.8 6.6L17.9 5.8L19.6 8.7L17.9 10.2V11.8L19.6 13.3L17.9 16.2L15.8 15.4L14.2 16.3L13.7 18.5H10.3L9.8 16.3L8.2 15.4L6.1 16.2L4.4 13.3L6.1 11.8V10.2L4.4 8.7L6.1 5.8L8.2 6.6L9.8 5.7Z"
        transform="translate(0 1)"
      />
    </Icon>
  );
}

/** Tab: calendar. */
export function IconCalendar(props: ArtProps) {
  return (
    <Icon {...props}>
      <rect x="4" y="5.5" width="16" height="14.5" rx="4" />
      <path d="M4 10.5H20M8.5 3.5V7.5M15.5 3.5V7.5" />
    </Icon>
  );
}

/** Tab "someday" and the sheet's "someday" choice. A cloud, not a clock. */
export function IconCloud(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M7.5 18.5A4.5 4.5 0 0 1 6.9 9.54A5.75 5.75 0 0 1 17.8 10.56A3.97 3.97 0 0 1 17 18.5Z" />
    </Icon>
  );
}

/** The rain a plan or a day has: an umbrella. */
export function IconUmbrella(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M3 12a9 9 0 0 1 18 0Z" />
      <path d="M12 12v6a2 2 0 0 0 4 0" />
    </Icon>
  );
}

/** The snow a day has: a flake. */
export function IconSnow(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
    </Icon>
  );
}

/** Tab: growth and photo album. */
export function IconSprout(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M12 20V11.5M8 20H16" />
      <path d="M12 13C12 9.6 9.8 7.6 6 7.6C6 11.2 8.2 13.2 12 13Z" />
      <path d="M12 11C12 7.6 14.2 5 18 5C18 8.6 15.8 11.2 12 11Z" />
    </Icon>
  );
}

export function IconRepeat(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M17 3L20.5 6.5L17 10" />
      <path d="M3.5 11V10A3.5 3.5 0 0 1 7 6.5H20.5" />
      <path d="M7 21L3.5 17.5L7 14" />
      <path d="M20.5 13V14A3.5 3.5 0 0 1 17 17.5H3.5" />
    </Icon>
  );
}

export function IconTrash(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M4 7H20M9.5 7V4.5H14.5V7" />
      <path d="M6.5 7L7.4 18.5A2 2 0 0 0 9.4 20.4H14.6A2 2 0 0 0 16.6 18.5L17.5 7" />
      <path d="M10 11V16M14 11V16" />
    </Icon>
  );
}

export function IconWifiOff(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M12 19.3H12.01" />
      <path d="M9 15.8A4.2 4.2 0 0 1 15 15.8" />
      <path d="M5.8 12.6A8.6 8.6 0 0 1 18.2 12.6" />
      <path d="M2.6 9.4A13 13 0 0 1 21.4 9.4" />
      <path d="M4 4L20 20" />
    </Icon>
  );
}

/** The iOS share glyph: a box open at the top, an arrow leaving upward. */
export function IconShare(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M8 10H7A2 2 0 0 0 5 12V19A2 2 0 0 0 7 21H17A2 2 0 0 0 19 19V12A2 2 0 0 0 17 10H16" />
      <path d="M12 15V3M8.5 6.5L12 3L15.5 6.5" />
    </Icon>
  );
}

/** "Add to Home Screen". */
export function IconPlusSquare(props: ArtProps) {
  return (
    <Icon {...props}>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8.5V15.5M8.5 12H15.5" />
    </Icon>
  );
}

export function IconInfo(props: ArtProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11.5V16.5M12 7.8H12.01" />
    </Icon>
  );
}

/** A triangle with an exclamation mark: what a refusal is (a shape of its own, so that it is not told from `IconInfo` by colour alone). */
export function IconAlert(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M12 4L21 19.5H3Z" />
      <path d="M12 10V14M12 17H12.01" />
    </Icon>
  );
}

/** A face: the day's look back before there is an emotion on it. */
export function IconFace(props: ArtProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 14C9.4 15.5 10.6 16.2 12 16.2C13.4 16.2 14.6 15.5 15.5 14" />
      <path d="M9 9.5V10M15 9.5V10" />
    </Icon>
  );
}

export function IconPhoto(props: ArtProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="4.5" width="18" height="15" rx="3" />
      <path d="M3.5 16L9 11L13 15L16 12.5L20.5 16.5" />
    </Icon>
  );
}

/** A pen: what is written here is pressed to change (the look back's card). */
export function IconPen(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M4 20L5 15.5L15.5 5A2.1 2.1 0 0 1 19 8.5L8.5 19Z" />
      <path d="M13.5 7L17 10.5" />
    </Icon>
  );
}

export function IconExternal(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M14 4H20V10" />
      <path d="M20 4L11 13" />
      <path d="M18 14V19A1 1 0 0 1 17 20H5A1 1 0 0 1 4 19V7A1 1 0 0 1 5 6H10" />
    </Icon>
  );
}

/* The five kinds of a plan, drawn small enough for the circle of a line (`KindCircle`): one simple drawing each. */

/** Kind: to-do. An empty square: a thing still to do. The tick is the sticker of what is done, never this drawing. */
export function IconKindTodo(props: ArtProps) {
  return (
    <Icon {...props}>
      <rect x="6" y="6" width="12" height="12" rx="3" />
    </Icon>
  );
}

/** Kind: appointment (약속). A clock. */
export function IconKindAppointment(props: ArtProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12L15 14" />
    </Icon>
  );
}

/** Kind: event (이벤트). A star. */
export function IconKindAnniversary(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.8L14.5 9L20.2 9.8L16 13.8L17 19.5L12 16.8L7 19.5L8 13.8L3.8 9.8L9.5 9L12 3.8Z" />
    </Icon>
  );
}

/** Kind: important (중요일정). An exclamation mark. */
export function IconKindImportant(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M12 5V13" />
      <path d="M12 18.5H12.01" />
    </Icon>
  );
}

/** Kind: fixed (고정일정). A pin. */
export function IconKindFixed(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M9 4H15" />
      <path d="M10 4V10L7 14H17L14 10V4" />
      <path d="M12 14V20" />
    </Icon>
  );
}

export function IconSearch(props: ArtProps) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20L16 16" />
    </Icon>
  );
}

export function IconCopy(props: ArtProps) {
  return (
    <Icon {...props}>
      <rect x="8" y="8" width="13" height="13" rx="2" />
      <path d="M4 16A1 1 0 0 1 3 15V4A1 1 0 0 1 4 3H15A1 1 0 0 1 16 4" />
    </Icon>
  );
}

export function IconCheck(props: ArtProps) {
  return (
    <Icon {...props}>
      <path d="M20 6L9 17L4 12" />
    </Icon>
  );
}
