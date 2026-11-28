import type { FeedbackContext } from "~/shared/api/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { screenNameOf } from "../model/screen-names.ts";

interface Row {
  readonly label: string;
  readonly lines: ReadonlyArray<string>;
  /** What goes along but a person has no use reading: kept on the screen, one press away, under the lines. */
  readonly more?: ReadonlyArray<string>;
}

const OS_NAMES = {
  ios: m.feedback_os_ios,
  android: m.feedback_os_android,
  other: m.feedback_os_other,
} as const satisfies Record<FeedbackContext["device"]["os"], Say>;

/**
 * The report's context as rows a person reads: every value it holds is here, said as a word (the screen by its name,
 * the contract's version in brackets after the app's, the failures as a count with their codes and request numbers one
 * press away).
 */
const rowsOf = (context: FeedbackContext): ReadonlyArray<Row> => {
  const { app, device } = context;
  return [
    {
      label: m.feedback_attached_screen(),
      lines: [screenNameOf(context.screen)],
    },
    {
      label: m.feedback_attached_version(),
      lines: [m.feedback_attached_build({ build: app.build, contract: app.contract })],
    },
    {
      label: m.feedback_attached_pending(),
      lines: [m.feedback_attached_pending_count({ count: context.unsent })],
    },
    {
      label: m.feedback_attached_errors(),
      lines: [
        context.failures.length === 0
          ? m.feedback_attached_none()
          : m.feedback_attached_error_count({ count: context.failures.length }),
      ],
      more: context.failures.map((failure) => `${failure.code} · ${failure.requestId}`),
    },
    {
      label: m.feedback_attached_device(),
      lines: [
        device.os === "other" || device.osVersion === "-"
          ? OS_NAMES[device.os]()
          : `${OS_NAMES[device.os]()} ${device.osVersion}`,
        (device.installed ? m.feedback_device_installed : m.feedback_device_browser)(),
      ],
      more: [
        (device.persisted ? m.feedback_device_persisted : m.feedback_device_not_persisted)(),
        m.feedback_attached_size({ width: device.screen.width, height: device.screen.height }),
        m.feedback_attached_language({ language: device.language }),
        m.feedback_attached_zone({ zone: device.timeZone }),
      ],
    },
  ];
};

/**
 * What goes along with the report, all of it, before it is sent. The list is not folded: a person who is told what is sent
 * should not have to open anything to see it; only what says nothing to a person is one press away under its row, and is
 * the same as what is sent: the codes and request numbers of the last failures, and of the device how it stores, the
 * size of its screen, its language and its time zone (what a person reads of it is the system and whether it is installed).
 */
export function ContextList({ context }: { readonly context: FeedbackContext }) {
  return (
    <section aria-labelledby="feedback-attached" className="flex flex-col gap-2">
      <h2 id="feedback-attached" className="text-label font-medium">
        {m.feedback_attached_title()}
      </h2>
      <p className="text-label text-muted-foreground">{m.feedback_attached_never()}</p>
      <dl className="flex flex-col gap-3 rounded-surface bg-muted p-4">
        {rowsOf(context).map((row) => (
          <div key={row.label} className="flex flex-col">
            <dt className="text-caption text-muted-foreground">{row.label}</dt>
            {row.lines.map((line, index) => (
              <dd key={`${index}-${line}`} className="tabular break-words text-label">
                {line}
              </dd>
            ))}
            {row.more !== undefined && row.more.length > 0 && (
              <details className="text-caption text-muted-foreground">
                <summary className="min-h-target cursor-pointer py-2">
                  {m.feedback_attached_more()}
                </summary>
                {row.more.map((line, index) => (
                  <p key={`${index}-${line}`} className="tabular break-words">
                    {line}
                  </p>
                ))}
              </details>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}
