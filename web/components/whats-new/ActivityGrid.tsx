// The "What's new" page's grid of days, as on GitHub's and GitLab's profiles: a square a day, a column a week
// (Monday on top), shaded by how many versions reached the site that day. A day with any links to its newest version
// further down. From the launch's week to the latest version's (at most a year), so it reads no clock and stays as
// static as the page; it scrolls sideways in its own box when it doesn't fit, starting at the newest week.
import Card from "@/components/ui/Card";
import ScrollRow from "@/components/ui/ScrollRow";
import { releaseId } from "@/components/whats-new/Release";
import { getI18n } from "@/messages/server";
import type { Release } from "@/utils/changelog";

const DAY = 86_400_000;
/** The most weeks shown: a year, as GitHub does */
const MAX_WEEKS = 53;
/** Rows: the month names, then Monday to Sunday */
const ROWS = "grid-rows-[1rem_repeat(7,11px)] sm:grid-rows-[1rem_repeat(7,13px)]";

const toTime = (day: string) => Date.parse(`${day}T00:00:00Z`);
const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);
/** The Monday of a day's week */
const monday = (time: number) => time - ((new Date(time).getUTCDay() + 6) % 7) * DAY;

/** The shade of a day: 0 (none) to 4 (5 versions or more) */
const level = (count: number) => (count >= 5 ? 4 : count >= 3 ? 3 : count);
/** The accent's share in each shade, mixed into the card's background (so it follows the theme) */
const SHARES = [0, 30, 55, 80, 100];
const shade = (l: number) => (l ? { background: `color-mix(in srgb, var(--color-accent) ${SHARES[l]}%, var(--color-white))` } : undefined);

/** Releases: the versions since the launch, newest first */
export default async function ActivityGrid({ releases }: { releases: Release[] }) {
  const { t, plural, date } = await getI18n();
  if (!releases.length) return null;
  // Each day's versions, newest first (as the file is)
  const byDay = new Map<string, Release[]>();
  for (const r of releases) byDay.set(r.date, [...(byDay.get(r.date) ?? []), r]);

  const first = toTime(releases.at(-1)!.date);
  const last = toTime(releases[0].date);
  const end = monday(last);
  const start = Math.max(monday(first), end - (MAX_WEEKS - 1) * 7 * DAY);
  const weeks = Math.round((end - start) / (7 * DAY)) + 1;

  // A month's name over the first week that starts in it (the first week's too, if the month goes on two weeks more)
  const months: { week: number; day: string }[] = [];
  for (let w = 0; w < weeks; w++) {
    const day = toDay(start + w * 7 * DAY);
    const before = w > 0 ? toDay(start + (w - 1) * 7 * DAY) : null;
    if (before?.slice(0, 7) === day.slice(0, 7)) continue;
    if (w === 0 && toDay(start + 2 * 7 * DAY).slice(0, 7) !== day.slice(0, 7)) continue;
    months.push({ week: w, day });
  }

  const cells = [];
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const time = start + (w * 7 + d) * DAY;
      const day = toDay(time);
      const place = { gridColumn: w + 1, gridRow: d + 2 };
      // Before the launch or after the latest version: no square
      if (time < first || time > last) continue;
      const versions = byDay.get(day) ?? [];
      const label = `${versions.length ? plural("whatsNew.releases", versions.length) : t("whatsNew.activity.none")} · ${date(day)}`;
      const square = "block rounded-[2px]";
      cells.push(
        versions.length ? (
          <a key={day} href={`#${releaseId(versions[0])}`} title={label} aria-label={label} aria-current={time === last ? "date" : undefined}
            className={`${square} hover:outline hover:outline-1 hover:outline-black focus-visible:outline-2 focus-visible:outline-black`}
            style={{ ...place, ...shade(level(versions.length)) }} />
        ) : (
          <span key={day} title={label} className={`${square} bg-gray-200`} style={place} />
        ),
      );
    }
  }

  // Monday, Wednesday and Friday by name, as GitHub does
  const weekdays = [0, 2, 4].map((d) => ({ row: d + 2, name: date(toDay(start + d * DAY), "weekdayShort") }));
  const total = releases.filter((r) => toTime(r.date) >= start).length;

  return (
    <Card title={t("whatsNew.activity.title")} subtitle={plural("whatsNew.activity.total", total)} className="mt-6">
      {/* As wide as the grid (the legend at its right edge), at most the card's width, then the grid scrolls */}
      <div className="w-fit max-w-full">
        <div className="flex gap-2 text-xs text-gray-600" role="group" aria-label={t("whatsNew.activity.label")}>
          <div aria-hidden="true" className={`grid ${ROWS} gap-[3px] shrink-0`}>
            {weekdays.map((w) => (
              <span key={w.row} className="leading-none self-center" style={{ gridRow: w.row }}>{w.name}</span>
            ))}
          </div>
          <ScrollRow className="min-w-0">
            <div className={`grid ${ROWS} auto-cols-[11px] sm:auto-cols-[13px] gap-[3px] pr-6`}>
              {months.map((m) => (
                <span key={m.day} aria-hidden="true" className="whitespace-nowrap leading-none" style={{ gridColumn: m.week + 1, gridRow: 1 }}>
                  {date(m.day, "monthShort")}
                </span>
              ))}
              {cells}
            </div>
          </ScrollRow>
        </div>
        {/* What the shades mean */}
        <div aria-hidden="true" className="mt-3 flex items-center justify-end gap-[3px] text-xs text-gray-600">
          <span className="mr-1">{t("whatsNew.activity.less")}</span>
          {SHARES.map((_, l) => (
            <span key={l} className={`w-[11px] h-[11px] sm:w-[13px] sm:h-[13px] rounded-[2px] ${l ? "" : "bg-gray-200"}`} style={shade(l)} />
          ))}
          <span className="ml-1">{t("whatsNew.activity.more")}</span>
        </div>
      </div>
    </Card>
  );
}
