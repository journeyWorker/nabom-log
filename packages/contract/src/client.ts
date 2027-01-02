/**
 * Which version of the contract a client was built against. A client sends it in `Nabom-Contract` on every request;
 * a server that no longer reads that version answers `CLIENT_UNSUPPORTED` (422) and the app tells the person to open
 * it again. A request without the header (curl, a script) is read: there is no older client to protect.
 */
export const CONTRACT_HEADER = "Nabom-Contract";

/**
 * Which app is asking, for the Worker's request log and nothing else: `<build>;<contract>;<standalone|browser>` (the web
 * app's build, the contract version it speaks, and whether it runs installed or in a browser tab). A server never decides
 * anything by it: a request without it, or with a value it cannot read, is served as any other.
 */
export const CLIENT_HEADER = "X-Nabom-Client";

/** One id for one request, made by the app, so a screen's event and the Worker's log line of the same request are one search apart. */
export const REQUEST_ID_HEADER = "X-Request-Id";

/** The id of the visit's PostHog session, so a log line can be found from the recording that shows it. */
export const SESSION_HEADER = "X-Nabom-Session";

/** The contract version this build of the API and of its clients speaks. */
export const CONTRACT_VERSION = 16;

/**
 * The versions that broke the apps before them: an old app would write what the server now refuses or reads as another
 * thing, or draw an answer wrongly (ADR 0003 decision 18, D82). A version that only adds (a new read, a new field) is not
 * here: the app updates itself (D82) and the old one goes on working until it does.
 *
 * A new value in a closed set of an answer (a status, a kind, a category) does belong here, and so does a field that is
 * gone: the app reads every answer by the contract's Schema of its own build, and one that does not fit is a failed read.
 *
 * Add a version here only with the reason, in the comment of that version below.
 */
export const BREAKING_CONTRACTS = [2, 3, 4, 5, 6, 7, 10, 11, 13] as const;

/**
 * The oldest client version the server still reads: the last version that broke old apps. A change that only adds does not
 * move it, so the app of the version before is served while it updates itself.
 */
export const MIN_CLIENT_CONTRACT: number = BREAKING_CONTRACTS[BREAKING_CONTRACTS.length - 1] ?? 1;

/*
 * 2: a plan item has a time or several days (`when`) and a note (`memo`), and the day of a plan is changed in place
 * (`plan-items.update` takes `on`). The first version's `PlanItem` had neither, so an app of version 1 is asked to open again.
 */
/*
 * 3: a repeat is an RRULE (`PlanSeries.rrule`, with a time and a memo and the stretches changed from a day on), it is changed
 * for all or from an occurrence on, one occurrence on its own, and a plan on a day is made to repeat. The monthly `rule` of
 * version 2 is gone, so an app of version 2 is asked to open again.
 */
/*
 * 4: a to-do on the someday list is checked (`plan-items.complete` takes `newId`: it is put on today and done in one write, a
 * bonus), and only a to-do is on the someday list. `someday-done` is no longer a reason (`PlanItemConflictReason`), so an
 * app of version 3 is asked to open again.
 */
/*
 * 5: a to-do hangs on a plan or an event (`PlanItem.parent`, `chainRoot`; `plan-items.attach`, `plan-items.detach`; `parent` on
 * create and as a query condition). The to-dos of a plan that is discarded stay, let go. An app of version 4 does not know
 * a to-do that hangs, so it is asked to open again.
 */
/*
 * 6: a plan has a place (`place`: text, and the city, county or district it is in) and an outdoor mark (`outdoor`), on plans,
 * repeats and their occurrences. The region table is the domain's `REGIONS`. An app of version 5 would write a place into
 * the memo, so it is asked to open again.
 */
/*
 * 7: a plan at a time that is done has the time it really took (`actual`: start and end; `plan-items.record-time`,
 * `occurrences.record-time`), beside the time it was planned at, which stays. The numbers do not read it. An app of version 6
 * would draw only the planned time, so it is asked to open again.
 */
/*
 * 8: the weather (`weather-days`), the profile's city, county or district (`profiles`), the devices that take notifications
 * (`push-subscriptions`, `push-key`) and the rain and snow expected for outdoor plans (`rain-notices`). Only added: an app of
 * version 7 would not ask for them, but a plan's weather line would never come, so it is asked to open again.
 */
/*
 * 9: `weather-days` has `now` (what was measured last, on today) and each hour has `source` (`short`, `ultra`, `obs`): the
 * ultra-short-term observation and forecast are put over the short-term hours, so the weather now and the rain of the next six
 * hours are the newest. Only added: an app of version 8 would draw the short-term forecast as the weather now, hours old, so it is
 * asked to open again.
 */
/*
 * 10: the profile has `dayStart` (the hour a day begins at, 6 until chosen) and `profiles.update` takes the place, the hour or
 * both: an app of version 9 sends the place alone and has no hour, so it would call the hours after midnight today's, which the
 * server (it refuses a `today` more than a day from the person's own) now reads in the person's day. Asked to open again.
 */
/*
 * 11: a to-do of the someday list is done where it is (D69): `plan-items.complete` no longer takes `newId` and no longer puts the
 * to-do on today, and the numbers of a month have `todos` (the to-dos ticked in it). An app of version 10 sends `newId` and expects
 * the plan made on today in the answer, which would be the same item still on the list, so it is asked to open again.
 */
/*
 * 12: every list a person writes rows into is put in an order (D100): `list-orders` (`list-orders.list`, `list-orders.reorder`)
 * holds the order of a day's rows, of the someday list, of the to-dos of a plan and of the days that are coming. The orders of
 * the routines and of the emotions take the same rule as these: a name twice or more than 500 is refused, a name of no row is
 * passed over and a row the order leaves out stands after the others (until now a left-out or unknown name was refused). Only
 * added and widened: an app of version 11 draws every list in the order it was written and its writes are taken as they were,
 * so it is not asked to open again.
 */
/*
 * 13: an emotion a person added can be deleted (`emotions.delete`, D130): the list still answers it, for the days that were
 * given it, with `deleted: true`, and it is no more chosen, named, hidden or shown. An app of version 12 does not know the
 * mark and would draw a deleted emotion in the choice and in 감정 관리 as one to use, so it is asked to open again.
 */
/*
 * 14: `photos.attach` takes `order`, where the photo stands among the ones of its day. Only added: a server of version 13
 * refuses a field it does not know, so it answers that it cannot take a write of version 14 yet and the app waits.
 */
/*
 * 15: a day has a memo (`days.memo` writes it, `days.get` answers `memo` and `days.list` its length, `memoLength`), on any day,
 * one that has not come too, and a file's preview counts `memos`. Only added: an app of version 14 does not show it.
 */
/*
 * 16: a person reads their logins and ends another one (`logins.list`, `logins.delete`), and a device of
 * `push-subscriptions` says `current`. Only added: an app of version 15 has no screen for it and is served as it is.
 */
