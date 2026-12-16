"use client";

// A member's own year in review (/year/<year>/me): the story of the player they've said is them, from
// /api/players/<id>/year/<year> (utils/yearPersonal.ts), played as the public story is (Story.tsx), with its building
// blocks (parts.tsx). It's their own year, so it tells all of it, falls and losses too, though each slide leads with
// the best; a slide with nothing to show is left out, and a list's lines can be tapped to see each. Before the story,
// while the session and the story are read, the story's black; signed out, or with no player chosen, the way there
// (PersonalPrompt); with no matches that year, the public story.
import { motion } from "motion/react";
import { parseAsInteger, parseAsString, useQueryState } from "nuqs";
import { type ReactNode, useEffect, useState } from "react";
import { useAccount } from "@/components/account/AccountProvider";
import Link from "@/components/ui/Link";
import { CountUp, EASE } from "@/components/ui/Motion";
import { useI18n } from "@/messages/client";
import { ACCOUNTS } from "@/utils/account";
import type { PersonalBadge, PersonalGame, PersonalMatch, PersonalPlacing, PersonalStory } from "@/utils/yearPersonal";
import { BLUE, Body, Change, Chips, Clover, Confetti, Court, DropLine, GREEN, IDLE_BLUE, In, LABEL, Label, PICKED_BLUE, PURPLE, Picker, RatingCurve, Row, Sparkles, STONK, StoryWait, STREAK, TALL_ONLY, TEXT, Ticker, VsRow, Who, withoutClass } from "./parts";
import { atMost, loadStonkSeason, loadStonkStock, type StonkSeason, type StonkStock } from "./stonk";
import { PersonalPrompt } from "./Slides";
import Story, { type Slide } from "./Story";
import type { StoryPlayer } from "./types";

type Props = { s: PersonalStory };

const names = (players: StoryPlayer[]) => players.map((p) => p.name).join(" & ");

/** Where and when a match was: its event and day */
function Where({ m }: { m: PersonalMatch }) {
  const { date } = useI18n();
  return (
    <p className="mt-[1cqw] text-[max(14px,3.8cqw)] leading-snug">
      {m.event} · {date(m.day, "dayMonthLong")}
    </p>
  );
}

/** Who they played with, when it was doubles */
function With({ m, className = "" }: { m: PersonalMatch; className?: string }) {
  const { t } = useI18n();
  return m.partner ? <p className={`${TEXT} ${className}`}>{t("year.me.with", { name: m.partner.name })}</p> : null;
}

// Picker lines on a light slide: the picked one black
const PICKED_DARK = "border-black bg-black text-white";
const IDLE_DARK = "border-black/40 bg-black/5 hover:bg-black/10";

function Intro({ s }: Props) {
  const { t } = useI18n();
  return (
    <Body>
      <In>
        <Label>{t("year.me.intro.kicker")}</Label>
      </In>
      <DropLine className="mt-[4cqw] h-[60cqw]" />
      <div className="mt-[2cqw]">
        <motion.h1 className="text-[17cqw] font-bold leading-[0.85] tracking-tight" initial={{ y: "40%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.9, ease: EASE, delay: 0.9 }}>
          {t("year.me.intro.title", { year: s.year })}
        </motion.h1>
        <In d={1.3}>
          <p className="mt-[3cqw] text-[max(20px,7.5cqw)] font-semibold italic leading-tight">{s.player.name}</p>
          <p className={`mt-[3cqw] max-w-[85%] ${TEXT}`}>{t("year.me.intro.lead")}</p>
        </In>
      </div>
      <motion.p className={`mt-auto text-center ${LABEL}`} initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.5, 1] }} transition={{ duration: 2.4, delay: 2.2, repeat: Infinity, repeatType: "reverse" }}>
        {t("year.intro.start")}
      </motion.p>
    </Body>
  );
}

/** Their numbers, each with its change since the year before (when they played then), and their months against its (dashed) */
function Numbers({ s }: Props) {
  const { t, plural, pct, date, locale } = useI18n();
  const { totals, last } = s;
  const cells = [
    [totals.wins, last?.wins, t("year.me.numbers.wins")],
    [totals.tournaments, last?.tournaments, plural("year.me.numbers.tournaments", totals.tournaments)],
    [totals.teamMatches, last?.teamMatches, plural("year.me.numbers.teamMatches", totals.teamMatches)],
    [totals.opponents, last?.opponents, t("year.me.numbers.opponents")],
  ].filter(([value]) => value) as [number, number | undefined, string][];
  const most = Math.max(...s.months, ...(last?.months ?? []), 1);
  const height = (count: number) => `${Math.max((count / most) * 100, count ? 6 : 2)}%`;
  return (
    <Body>
      <In className="flex items-baseline justify-between gap-3">
        <Label>{t("year.me.numbers.kicker")}</Label>
        {last && <Label className="shrink-0">{t("year.numbers.vs", { last: last.year })}</Label>}
      </In>
      <In d={0.15} className="mt-[4cqw]">
        <p className="flex flex-wrap items-baseline gap-x-[3cqw] text-[24cqw] font-bold leading-[0.8] tracking-tight">
          <CountUp value={totals.matches} locale={locale} duration={1.4} />
          <Change now={totals.matches} before={last?.matches} className="text-[max(15px,5cqw)] tracking-normal" />
        </p>
        <p className="text-[max(18px,6cqw)] italic leading-tight">{t("year.me.numbers.matches")}</p>
      </In>
      <div className="mt-[4cqw] grid grid-cols-2 gap-x-[4cqw] gap-y-[3cqw]">
        {cells.map(([value, before, label], i) => (
          <In key={label} d={0.4 + i * 0.15}>
            <p className="flex flex-wrap items-baseline gap-x-[2cqw] text-[10cqw] font-bold leading-[0.9] tabular-nums">
              <CountUp value={value} locale={locale} duration={1.2} />
              <Change now={value} before={before} className="text-[max(12px,3.4cqw)]" />
            </p>
            <p className="text-[max(14px,4cqw)] leading-tight">{label}</p>
          </In>
        ))}
      </div>
      <In d={1} className="mt-[3cqw] space-y-[1cqw]">
        <p className={TEXT}>
          <span className="font-mono font-semibold">
            <CountUp value={totals.points} locale={locale} duration={1.6} />
          </span>{" "}
          {t("year.me.numbers.points")}
        </p>
        {s.busiestDay && s.busiestDay.matches > 2 && <p className={`${TEXT} ${TALL_ONLY}`}>{t("year.me.numbers.busiestDay", { count: s.busiestDay.matches, day: date(s.busiestDay.day, "dayMonthLong") })}</p>}
        {s.moreThan >= 0.5 && <p className={`font-semibold ${TEXT}`}>{t("year.me.numbers.moreThan", { pct: pct(s.moreThan), year: s.year })}</p>}
      </In>
      {/* The year's months as bars, each its matches, the busiest the tallest; the year before's as dashed outlines over them */}
      <In d={1.3} className="mt-auto pt-[3cqw]">
        <Label className="mb-[1.5cqw]">{last ? t("year.me.numbers.monthsLast", { last: last.year }) : t("year.me.numbers.months")}</Label>
        <div className="flex h-[16cqw] min-h-10 shrink items-end gap-[1.2cqw]" aria-hidden="true">
          {s.months.map((count, i) => (
            <span key={i} className="relative flex h-full flex-1 items-end">
              <motion.span className="w-full rounded-t-[1cqw] bg-black" style={{ height: height(count), transformOrigin: "bottom" }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.6, ease: EASE, delay: 1.5 + i * 0.05 }} />
              {last && last.months[i] > 0 && <motion.span className="absolute inset-x-0 bottom-0 rounded-t-[1cqw] border-2 border-dashed border-white" style={{ height: height(last.months[i]), transformOrigin: "bottom" }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.6, ease: EASE, delay: 1.7 + i * 0.05 }} />}
            </span>
          ))}
        </div>
        <div className="mt-[1cqw] flex gap-[1.2cqw] font-mono text-[max(11px,3cqw)] font-semibold" aria-hidden="true">
          {s.months.map((_, i) => (
            <span key={i} className="flex-1 text-center">
              {date(`${s.year}-${String(i + 1).padStart(2, "0")}-01`, "monthShort").slice(0, 1).toUpperCase()}
            </span>
          ))}
        </div>
      </In>
    </Body>
  );
}

/**
 * Their year against the year before: the share of matches won, then each number before and now (those at 0 both years
 * left out; on a short screen the last ones). Only when they played the year before.
 */
function LastYear({ s, last }: Props & { last: NonNullable<PersonalStory["last"]> }) {
  const { t, num, pct } = useI18n();
  const { totals } = s;
  const whole = (x: number) => num(x);
  // At most 8 (5 on a short frame); a story made before sets won and points won were counted has none of them
  const rows = (
    [
      ["matches", totals.matches, last.matches],
      ["wins", totals.wins, last.wins],
      ["sets", totals.sets, last.sets],
      ["setsWon", totals.setsWon, last.setsWon],
      ["pointsWon", totals.pointsWon, last.pointsWon],
      ["tournaments", totals.tournaments, last.tournaments],
      ["teamMatches", totals.teamMatches, last.teamMatches],
      ["opponents", totals.opponents, last.opponents],
      ["days", totals.days, last.days],
      ["threeSetters", totals.threeSetters, last.threeSetters],
    ] as ["matches" | "wins" | "sets" | "setsWon" | "pointsWon" | "tournaments" | "teamMatches" | "opponents" | "days" | "threeSetters", number | undefined, number | undefined][]
  )
    .filter((row): row is [(typeof row)[0], number, number] => row[1] !== undefined && row[2] !== undefined && (row[1] > 0 || row[2] > 0))
    .slice(0, 8);
  return (
    <Body>
      <In>
        <Label>{t("year.me.lastYear.kicker", { year: s.year, last: last.year })}</Label>
        <h2 className="mt-[2cqw] text-[10cqw] font-bold leading-[0.95]">{t("year.me.lastYear.title")}</h2>
      </In>
      <In d={0.3} className="mt-[5cqw]">
        <p className="text-[22cqw] font-bold leading-[0.85] tabular-nums">{pct(totals.wins / totals.matches)}</p>
        <p className={`mt-[1cqw] ${TEXT} italic`}>{t("year.me.lastYear.winShare")}</p>
        <p className={TEXT}>{t("year.lastYear.before", { last: last.year, value: pct(last.wins / last.matches) })}</p>
      </In>
      <div className="mt-auto pt-[4cqw]">
        {rows.map(([key, now, before], i) => (
          <VsRow key={key} d={0.8 + i * 0.1} label={t(`year.me.lastYear.${key}`)} now={now} before={before} show={whole} className={i >= 5 ? TALL_ONLY : ""} />
        ))}
        {last.moreThan !== null && <VsRow d={0.8 + rows.length * 0.1} label={t("year.me.lastYear.moreThan")} now={s.moreThan} before={last.moreThan} show={(x) => pct(x)} change={false} className={TALL_ONLY} />}
      </div>
    </Body>
  );
}

/** A discipline's change through the year (none in its first year) */
const changeOf = (p: PersonalStory["pools"][number]) => (p.before === null ? null : p.after - p.before);

function Rating({ s }: Props) {
  const { t, pools, poolCodes, num, signed } = useI18n();
  const ordered = [...s.pools].sort((a, b) => (changeOf(b) ?? -1e9) - (changeOf(a) ?? -1e9) || b.matches - a.matches);
  const [pool, setPool] = useState(ordered[0].pool);
  const p = ordered.find((x) => x.pool === pool) ?? ordered[0];
  const change = changeOf(p);
  const color = change === null || change >= 0 ? "#a3e635" : "#fda4af";
  const rank = p.rankAfter === null ? null : p.rankBefore !== null && p.rankAfter !== p.rankBefore ? t("year.me.rating.rank", { from: p.rankBefore, to: p.rankAfter }) : t("year.me.rating.rankNow", { rank: p.rankAfter });
  return (
    <Body>
      <In>
        <Label>{t("year.me.rating.kicker")}</Label>
      </In>
      <In d={0.2} key={pool} className="mt-[4cqw]">
        <p className="flex flex-wrap items-baseline gap-x-[3cqw]">
          <span className="text-[16cqw] font-bold leading-[0.8] tabular-nums" style={{ color }}>
            {change === null ? p.after : signed(change, 0)}
          </span>
          <span className={`${TEXT} italic`}>{change === null ? t("year.me.rating.first") : t("year.me.rating.gain", { year: s.year })}</span>
        </p>
        <p className="mt-[2cqw] flex flex-wrap items-center gap-[2cqw]">
          <span className="text-[max(18px,5.6cqw)] font-semibold leading-tight">{pools[p.pool]}</span>
          <span className={`${LABEL} rounded-full px-[2cqw] py-[0.4cqw] text-black`} style={{ background: color }}>
            {t("year.me.rating.class", { name: p.class })}
          </span>
        </p>
        {rank && <p className={`mt-[1cqw] ${TEXT}`}>{rank}</p>}
        <p className={`${TEXT} ${TALL_ONLY}`}>
          {t("year.me.rating.peak", { rating: p.peak })} · {t("year.me.rating.record", { wins: p.wins, losses: p.matches - p.wins })}
        </p>
      </In>
      <In d={0.4} className="mt-[7cqw] mb-[2cqw] h-[30cqw] min-h-[9cqw] shrink grow-0">
        {p.weeks.length > 1 && <RatingCurve key={pool} weeks={p.weeks} color={color} />}
      </In>
      {ordered.length > 1 && (
        <div className="mt-auto">
          <Picker
            hint={t("year.me.rating.pick")}
            d={1}
            picked={ordered.indexOf(p)}
            onPick={(i) => setPool(ordered[i].pool)}
            pickedClass="border-[#a3e635] bg-[#a3e635] text-black"
            idleClass="border-white/30 bg-white/5 hover:bg-white/15"
            short={5}
            items={ordered.map((x) => {
              const c = changeOf(x);
              return {
                key: x.pool,
                left: (
                  <>
                    <span className="mr-[2cqw] font-mono text-[0.85em] font-semibold">{poolCodes[x.pool]}</span>
                    {pools[x.pool]}
                  </>
                ),
                right: (
                  <>
                    {c !== null && <span className="mr-[2cqw]">{signed(c, 0)}</span>}
                    <span className="font-semibold">{num(x.after)}</span>
                  </>
                ),
              };
            })}
          />
        </div>
      )}
    </Body>
  );
}

function Upsets({ s }: Props) {
  const { t, pct } = useI18n();
  const [picked, setPicked] = useState(0);
  const u = s.upsets[picked];
  return (
    <Body>
      <In>
        <Label>{t("year.me.upsets.kicker")}</Label>
      </In>
      <motion.p key={`chance-${picked}`} className="mt-[3cqw] font-bold leading-[0.8] tracking-tighter text-[24cqw]" initial={{ scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1, x: [0, -6, 6, -4, 4, 0] }} transition={{ duration: 0.7, ease: EASE, delay: 0.4, x: { delay: 1.1, duration: 0.5 } }}>
        {pct(u.chance)}
      </motion.p>
      <In d={0.6}>
        <p className="mt-[2cqw] text-[max(16px,5cqw)] italic">{t("year.me.upsets.chance")}</p>
      </In>
      <motion.div className="-mx-[12cqw] my-[4cqw] h-[4cqw] shrink-0 -rotate-2 bg-[repeating-linear-gradient(45deg,#000_0_4cqw,transparent_4cqw_8cqw)]" initial={{ x: "-110%" }} animate={{ x: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 0.9 }} aria-hidden="true" />
      <In d={1.1} key={`who-${picked}`}>
        <p className="text-[max(15px,4.6cqw)] italic leading-tight">{t("year.me.upsets.beat")}</p>
        <p className="text-[max(17px,5.6cqw)] font-bold leading-tight" aria-live="polite">
          {u.opponents.map((p) => `${p.name} (${p.rating})`).join(" & ")}
        </p>
        <With m={u} />
        <p className="mt-[1cqw] font-mono text-[max(15px,4.4cqw)] font-semibold">{u.score}</p>
        <Where m={u} />
      </In>
      {s.upsets.length > 1 && (
        <div className="mt-auto pt-[3cqw]">
          <Picker hint={t("year.me.upsets.others")} d={1.5} picked={picked} onPick={setPicked} pickedClass={PICKED_DARK} idleClass={IDLE_DARK} short={2} items={s.upsets.map((x, i) => ({ key: `${x.day}-${i}`, left: <span className="font-semibold">{names(x.opponents)}</span>, right: pct(x.chance) }))} />
        </div>
      )}
    </Body>
  );
}

function BestWins({ s }: Props) {
  const { t } = useI18n();
  const [picked, setPicked] = useState(0);
  const w = s.bestWins[picked];
  return (
    <>
      <Sparkles />
      <Body>
        <In>
          <Label>{t("year.me.bestWins.kicker")}</Label>
        </In>
        <In d={0.2} className="mt-[4cqw]" key={`rating-${picked}`}>
          <p className="font-mono text-[22cqw] font-bold leading-[0.8] tracking-tight">
            <CountUp value={w.strength} format={(n) => String(Math.round(n))} duration={1.4} />
          </p>
          <p className={`mt-[2cqw] italic ${TEXT}`}>{t(w.opponents.length > 1 ? "year.me.bestWins.pairRating" : "year.me.bestWins.rating")}</p>
        </In>
        <In d={0.6} className="mt-[3cqw]" key={`who-${picked}`}>
          {w.opponents.map((o) => (
            <p key={o.id || o.name} className="text-[max(17px,5.4cqw)] leading-tight" aria-live="polite">
              <Who p={o} /> <span className="font-mono text-[0.85em]">({o.rating})</span>
            </p>
          ))}
          <With m={w} />
          <p className="mt-[1cqw] font-mono text-[max(15px,4.4cqw)] font-semibold">{w.score}</p>
          <Where m={w} />
        </In>
        {s.bestWins.length > 1 && (
          <div className="mt-auto pt-[3cqw]">
            <Picker hint={t("year.me.bestWins.others")} d={1.2} picked={picked} onPick={setPicked} pickedClass="border-white bg-white text-[#3b0764]" idleClass={IDLE_BLUE} short={3} items={s.bestWins.map((x, i) => ({ key: `${x.day}-${i}`, left: <span className="font-semibold">{names(x.opponents)}</span>, right: x.strength }))} />
          </div>
        )}
      </Body>
    </>
  );
}

function Longest({ s }: Props) {
  const { t } = useI18n();
  const [picked, setPicked] = useState(0);
  const m = s.longest[picked];
  const sets = m.score.split(", ").map((x) => x.split("-"));
  return (
    <>
      <Court />
      <Body>
        <In>
          <Label>{t("year.me.longest.kicker")}</Label>
        </In>
        <In d={0.2} className="mt-[3cqw]" key={`points-${picked}`}>
          <p className="flex items-baseline gap-[3cqw]">
            <span className="text-[18cqw] font-bold leading-[0.8] tabular-nums">
              <CountUp value={m.points} duration={1.2} />
            </span>
            <span className="text-[max(18px,6cqw)] italic">{t("year.me.longest.points")}</span>
          </p>
        </In>
        {/* The scoreboard: one column per set, their points on top */}
        <div className="mt-[3cqw] flex gap-[2cqw]" key={`board-${picked}`}>
          {sets.map(([a, b], i) => (
            <motion.div key={i} className="flex flex-1 flex-col overflow-hidden rounded-xl bg-white font-mono text-[7cqw] font-bold tabular-nums leading-none text-[#101a5c]" initial={{ rotateX: 90 }} animate={{ rotateX: 0 }} transition={{ duration: 0.6, ease: EASE, delay: 0.5 + i * 0.15 }}>
              <span className="px-[2cqw] py-[1.6cqw] text-center">{a}</span>
              <span className="bg-sky-200 px-[2cqw] py-[1.6cqw] text-center">{b}</span>
            </motion.div>
          ))}
        </div>
        <In d={0.9} className="mt-[3cqw]" key={`who-${picked}`}>
          <p className={TEXT} aria-live="polite">
            <span className="italic">{t("year.me.longest.against")}</span> <span className="font-semibold">{names(m.opponents)}</span>
          </p>
          <With m={m} />
          <Where m={m} />
          {m.won && <p className="mt-[1.5cqw] text-[max(17px,5.4cqw)] font-bold">{t("year.me.longest.won")}</p>}
        </In>
        {s.longest.length > 1 && (
          <div className="mt-auto pt-[3cqw]">
            <Picker
              hint={t("year.me.longest.pick")}
              hintClass="text-sky-200"
              d={1.3}
              picked={picked}
              onPick={setPicked}
              pickedClass={PICKED_BLUE}
              idleClass={IDLE_BLUE}
              short={3}
              items={s.longest.map((x, i) => ({ key: `${x.day}-${i}`, left: <span className="font-mono font-semibold tabular-nums">{x.score}</span>, right: x.points }))}
            />
          </div>
        )}
      </Body>
    </>
  );
}

function Tight({ s }: Props) {
  const { t, plural, num } = useI18n();
  const { threeSetters, sets, comebacks } = s.tight;
  const rows: [ReactNode, string][] = [
    [t("year.me.tight.record", threeSetters), t("year.me.tight.threeSetters")],
    [t("year.me.tight.record", sets), t("year.me.tight.sets")],
  ];
  if (comebacks) rows.push([num(comebacks), plural("year.me.tight.comebacks", comebacks)]);
  return (
    <>
      {/* A pulse line across, as a heart monitor draws it */}
      <svg viewBox="0 0 200 40" className="pointer-events-none absolute inset-x-0 top-[34%] w-full opacity-30" preserveAspectRatio="none" aria-hidden="true">
        <motion.path d="M0 20 H60 L70 6 L80 34 L90 12 L98 26 L104 20 H200" fill="none" stroke="#f43f5e" strokeWidth={1.5} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, ease: "linear", repeat: Infinity, repeatDelay: 0.6 }} />
      </svg>
      <Body>
        <In>
          <Label className="text-rose-300">{t("year.me.tight.kicker")}</Label>
          <h2 className="mt-[2cqw] text-[10cqw] font-bold leading-[0.95]">{t("year.me.tight.title")}</h2>
        </In>
        <div className="mt-auto flex flex-col gap-[5cqw]">
          {rows.map(([value, label], i) => (
            <In key={label} d={0.5 + i * 0.3}>
              <p className="font-mono text-[15cqw] font-bold leading-[0.85] tabular-nums">{value}</p>
              <p className={TEXT}>{label}</p>
            </In>
          ))}
        </div>
      </Body>
    </>
  );
}

function Streak({ s }: Props) {
  const { t, pools, date } = useI18n();
  const x = s.streak!;
  return (
    <Body>
      <In>
        <Label>{t("year.me.streak.kicker")}</Label>
      </In>
      <In d={0.2} className="mt-[5cqw]">
        <p className="text-[34cqw] font-bold leading-[0.75] tracking-tighter">
          <CountUp value={x.wins} duration={1.6} />
        </p>
        <p className="mt-[3cqw] text-[8cqw] italic leading-none">{t("year.me.streak.title")}</p>
        <Label className="mt-[3cqw]">{pools[x.pool]}</Label>
        <p className={`mt-[1cqw] ${TEXT}`}>{t("year.me.streak.when", { from: date(x.from, "dayMonthLong"), to: date(x.to, "dayMonthLong") })}</p>
      </In>
      {/* One W per win, popping in */}
      <div className="mt-auto flex flex-wrap gap-[1.4cqw]" aria-hidden="true">
        {Array.from({ length: x.wins }, (_, i) => (
          <motion.span key={i} className="inline-flex size-[8cqw] items-center justify-center rounded-full bg-white font-mono text-[4cqw] font-bold text-red-700" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.8 + i * 0.08 }}>
            W
          </motion.span>
        ))}
      </div>
    </Body>
  );
}

function Tournaments({ s }: Props) {
  const { t, signed } = useI18n();
  const [best, ...rest] = s.tournaments;
  return (
    <Body>
      <In>
        <Label>{t("year.me.tournaments.kicker")}</Label>
      </In>
      <In d={0.2} className="mt-[4cqw]">
        <Label>{t("year.me.tournaments.best")}</Label>
        <p className="mt-[1cqw] text-[max(22px,8cqw)] font-bold italic leading-[0.95]">{best.name}</p>
        <p className="mt-[3cqw] flex flex-wrap items-baseline gap-x-[3cqw]">
          <span className="text-[16cqw] font-bold leading-[0.8] tabular-nums text-[#c2410c]">{signed(best.gain, 0)}</span>
          <span className={`${TEXT} italic`}>{t("year.me.tournaments.gain")}</span>
        </p>
        <p className={`mt-[2cqw] ${TEXT}`}>{t("year.me.tournaments.record", { wins: best.wins, matches: best.matches })}</p>
      </In>
      {rest.length > 0 && (
        <div className="mt-auto pt-[4cqw]">
          <In d={0.8}>
            <Label>{t("year.me.tournaments.others")}</Label>
          </In>
          {rest.slice(0, 6).map((x, i) => (
            <Row key={`${x.name}-${x.day}`} d={0.9 + i * 0.08} value={signed(x.gain, 0)} className={i >= 3 ? TALL_ONLY : ""} sub={t("year.me.tournaments.row", { wins: x.wins, losses: x.matches - x.wins })}>
              <span className="font-semibold">{x.name}</span>
            </Row>
          ))}
        </div>
      )}
    </Body>
  );
}

function Podiums({ s }: Props) {
  const { t, plural, poolCodes } = useI18n();
  const { won, finals, semis } = s.podiums;
  const counts = (
    [
      [won.length, plural("year.me.podiums.wonCount", won.length)],
      [finals.length, plural("year.me.podiums.finals", finals.length)],
      [semis.length, plural("year.me.podiums.semis", semis.length)],
    ] as [number, string][]
  ).filter(([n]) => n);
  // Every placing, the wins first, then the finals and the semi-finals; their kind above the first of each
  const lines = [...won.map((x) => ["won", x] as const), ...finals.map((x) => ["finalsList", x] as const), ...semis.map((x) => ["semisList", x] as const)];
  return (
    <>
      <Sparkles count={10} />
      <Body>
        <In>
          <Label className="text-amber-300">{t("year.me.podiums.kicker")}</Label>
        </In>
        <In d={0.2} className="mt-[4cqw] flex gap-[7cqw]">
          {counts.map(([n, label]) => (
            <p key={label}>
              <span className="block text-[16cqw] font-bold leading-[0.85] tabular-nums text-amber-300">{n}</span>
              <span className="text-[max(15px,4.4cqw)]">{label}</span>
            </p>
          ))}
        </In>
        <div className="mt-auto pt-[4cqw]">
          {lines.slice(0, 7).map(([kind, x]: readonly [string, PersonalPlacing], i) => (
            <Row key={`${kind}-${x.tournament}-${x.className}-${x.pool}`} d={0.7 + i * 0.08} value={`${poolCodes[x.pool]} ${x.className}`} label={i === 0 || lines[i - 1][0] !== kind ? t(`year.me.podiums.${kind}` as "year.me.podiums.won") : undefined} className={i >= 4 ? TALL_ONLY : ""}>
              <span className="font-semibold">{withoutClass(x.tournament)}</span>
            </Row>
          ))}
        </div>
      </Body>
    </>
  );
}

function Luck({ s }: Props) {
  const { t, signed } = useI18n();
  const [best, ...rest] = s.draws;
  const toughest = rest.length && rest[rest.length - 1].luck < 0 ? rest[rest.length - 1] : null;
  const others = rest.filter((x) => x !== toughest).slice(0, 2);
  return (
    <>
      <Clover />
      <Body>
        <In>
          <Label>{t("year.me.luck.kicker")}</Label>
          <h2 className="mt-[2cqw] text-[9cqw] font-bold leading-[0.95]">{t("year.me.luck.title")}</h2>
        </In>
        <In d={0.4} className="mt-[5cqw]">
          <p className="flex items-baseline gap-[3cqw]">
            <span className="font-mono text-[18cqw] font-bold leading-[0.8] text-amber-300">{signed(best.luck)}</span>
            <span className={`${TEXT} italic`}>{t("year.me.luck.rounds")}</span>
          </p>
          <p className="mt-[3cqw] text-[max(18px,5.6cqw)] font-semibold leading-tight">{withoutClass(best.tournament)}</p>
          <p className={TEXT}>{best.event}</p>
        </In>
        <div className="mt-auto pt-[3cqw]">
          {toughest && (
            <Row d={0.9} value={signed(toughest.luck)} label={t("year.me.luck.toughest")} sub={toughest.event}>
              <span className="font-semibold">{withoutClass(toughest.tournament)}</span>
            </Row>
          )}
          {others.map((x, i) => (
            <Row key={`${x.tournament}-${x.event}`} d={1 + i * 0.1} value={signed(x.luck)} label={i === 0 ? t("year.me.luck.others") : undefined} sub={x.event} className={TALL_ONLY}>
              <span className="font-semibold">{withoutClass(x.tournament)}</span>
            </Row>
          ))}
          <In d={1.3}>
            <p className="mt-[2cqw] border-t-2 border-white/40 pt-[2cqw] text-[max(14px,3.8cqw)] leading-snug">{t("year.luck.explain")}</p>
          </In>
        </div>
      </Body>
    </>
  );
}

function Partners({ s }: Props) {
  const { t, pools } = useI18n();
  const [first, ...rest] = s.partners;
  return (
    <>
      <div className="pointer-events-none absolute -right-[20cqw] top-[8%] flex" aria-hidden="true">
        <motion.div className="size-[55cqw] rounded-full border-[3cqw] border-white/15" initial={{ x: 60 }} animate={{ x: 0 }} transition={{ duration: 1.2, ease: EASE }} />
        <motion.div className="-ml-[22cqw] size-[55cqw] rounded-full border-[3cqw] border-amber-300/30" initial={{ x: -60 }} animate={{ x: 0 }} transition={{ duration: 1.2, ease: EASE }} />
      </div>
      <Body>
        <In>
          <Label>{t("year.me.partners.kicker")}</Label>
          <h2 className="mt-[2cqw] text-[11cqw] font-bold leading-[0.95]">{t("year.me.partners.title")}</h2>
        </In>
        <In d={0.4} className="mt-[6cqw]">
          <Label className="text-amber-200">{pools[first.pool]}</Label>
          <Who p={first.player} className="mt-[1cqw] block text-[max(22px,8cqw)] leading-[1.05]" />
          <p className={`mt-[1.5cqw] ${TEXT}`}>{first.wins ? t("year.me.partners.record", { matches: first.matches, wins: first.wins }) : t("year.me.partners.matches", { matches: first.matches })}</p>
        </In>
        <div className="mt-auto pt-[3cqw]">
          {rest.map((x, i) => (
            <Row key={x.player.id} d={0.8 + i * 0.1} value={`${x.wins}–${x.matches - x.wins}`} sub={pools[x.pool]} className={i >= 2 ? TALL_ONLY : ""}>
              <Who p={x.player} />
            </Row>
          ))}
        </div>
      </Body>
    </>
  );
}

function Opponents({ s }: Props) {
  const { t } = useI18n();
  const [first, ...rest] = s.opponents;
  return (
    <Body>
      <In>
        <Label>{t("year.me.opponents.kicker")}</Label>
        <h2 className="mt-[2cqw] text-[11cqw] font-bold leading-[0.95]">{t("year.me.opponents.title")}</h2>
      </In>
      <In d={0.4} className="mt-[5cqw]">
        <p className="flex items-baseline gap-[3cqw]">
          <span className="text-[22cqw] font-bold leading-[0.8] tabular-nums">
            <CountUp value={first.meetings} duration={1.2} />
          </span>
          <span className={`${TEXT} italic`}>{t("year.me.opponents.meetings")}</span>
        </p>
        <Who p={first.player} className="mt-[2cqw] block text-[max(20px,7cqw)] leading-tight" />
        <p className={`mt-[1cqw] ${TEXT}`}>{t("year.me.opponents.record", { wins: first.wins, count: first.meetings })}</p>
      </In>
      <div className="mt-auto pt-[3cqw]">
        {rest.map((x, i) => (
          <Row key={x.player.id} d={0.8 + i * 0.1} value={x.meetings} sub={t("year.me.opponents.record", { wins: x.wins, count: x.meetings })} className={i >= 2 ? TALL_ONLY : ""}>
            <Who p={x.player} />
          </Row>
        ))}
      </div>
    </Body>
  );
}


/** Their rank among all the year's players in a count, picked with the chips: the best placed first */
function Ranks({ s }: Props) {
  const { t, num, pct } = useI18n();
  // The best placed first: by the share of the players ahead of them; a count of 0 (no comebacks…) left out
  const ordered = s.ranks.filter((x) => x.value > 0).sort((a, b) => a.rank / a.of - b.rank / b.of);
  const [metric, setMetric] = useState(ordered[0].metric);
  const r = ordered.find((x) => x.metric === metric) ?? ordered[0];
  // Up (positive) or down since the year before
  const moved = r.last ? r.last.rank - r.rank : 0;
  // The share of the players at their place or above: "top 4 %" (to a tenth under 1 %, at least 0.1 %)
  const share = Math.max(r.rank / r.of, 0.001);
  return (
    <Body>
      <In>
        <Label>{t("year.me.ranks.kicker")}</Label>
      </In>
      <In d={0.2} key={r.metric} className="mt-[4cqw]">
        <Label className="text-sky-200">{t(`year.leaderboards.metrics.${r.metric}`)}</Label>
        <p className="mt-[1cqw] flex flex-wrap items-baseline gap-x-[3cqw]">
          <span className={`${r.rank >= 1000 ? "text-[17cqw]" : "text-[22cqw]"} font-bold leading-[0.8] tabular-nums`}>{t("year.me.ranks.rank", { rank: num(r.rank) })}</span>
          {moved !== 0 && <span className={`font-mono text-[max(15px,5cqw)] font-bold ${moved > 0 ? "text-lime-300" : "text-rose-300"}`}>{moved > 0 ? `▲${num(moved)}` : `▼${num(-moved)}`}</span>}
        </p>
        <p className={`mt-[2cqw] ${TEXT} italic`}>{t("year.me.ranks.of", { count: num(r.of), year: s.year })}</p>
        {r.genderRank !== null && r.genderOf !== null && <p className={`${TEXT} font-semibold`}>{t(r.gender === "K" ? "year.me.ranks.ofK" : "year.me.ranks.ofM", { rank: num(r.genderRank), count: num(r.genderOf) })}</p>}
        <p className={`mt-[2cqw] ${TEXT}`}>{t("year.me.ranks.value", { value: num(r.value), what: t(`year.leaderboards.explain.${r.metric}`) })}</p>
        {r.last && <p className={TEXT}>{t("year.me.ranks.last", { last: s.year - 1, rank: num(r.last.rank), count: num(r.last.of) })}</p>}
      </In>
      {share <= 0.5 && (
        <In d={0.5} key={`top-${r.metric}`} className={`mt-[4cqw] ${TALL_ONLY}`}>
          <p className="inline-block rounded-full bg-white px-[4cqw] py-[1.2cqw] text-[max(17px,5.4cqw)] font-bold text-[#101a5c]">{t("year.me.ranks.top", { pct: pct(share, share < 0.01 ? 1 : 0) })}</p>
        </In>
      )}
      <div className="mt-auto pt-[4cqw]">
        <In d={0.6}>
          <p className={`mb-[1.5cqw] ${LABEL} text-sky-200`}>{t("year.me.ranks.pick")}</p>
        </In>
        <Chips light="text-[#101a5c]" label={t("year.leaderboards.metric")} d={0.7} picked={metric} onPick={setMetric} options={ordered.map((x) => ({ value: x.metric, label: t(`year.leaderboards.metrics.${x.metric}`) }))} />
      </div>
    </Body>
  );
}

/** How they played against the year before, as shares: the points won, each discipline's wins, the three-setters and the tight sets */
function Game({ s, last }: Props & { last: PersonalGame }) {
  const { t, pct, pools } = useI18n();
  const now = s.game.now;
  const share = (a: number, b: number) => (b ? a / b : 0);
  const show = (x: number) => pct(x);
  // Only what they played enough of both years to compare
  const rows: { key: string; label: string; now: number; before: number }[] = [];
  for (const pool of Object.keys(now.pools) as (keyof typeof now.pools)[]) {
    const a = now.pools[pool]!, b = last.pools[pool];
    if (a.matches >= 3 && b && b.matches >= 3) rows.push({ key: pool, label: `${t("year.me.game.winShare")} · ${pools[pool]}`, now: share(a.wins, a.matches), before: share(b.wins, b.matches) });
  }
  if (now.threeSetters.matches >= 2 && last.threeSetters.matches >= 2) rows.push({ key: "three", label: t("year.me.game.threeSetters"), now: share(now.threeSetters.wins, now.threeSetters.matches), before: share(last.threeSetters.wins, last.threeSetters.matches) });
  if (now.tightSets.sets >= 3 && last.tightSets.sets >= 3) rows.push({ key: "tight", label: t("year.me.game.tightSets"), now: share(now.tightSets.wins, now.tightSets.sets), before: share(last.tightSets.wins, last.tightSets.sets) });
  return (
    <Body>
      <In>
        <Label>{t("year.me.game.kicker", { year: s.year, last: s.year - 1 })}</Label>
        <h2 className="mt-[2cqw] text-[10cqw] font-bold leading-[0.95]">{t("year.me.game.title")}</h2>
      </In>
      <In d={0.3} className="mt-[5cqw]">
        <p className="text-[22cqw] font-bold leading-[0.85] tabular-nums">{pct(share(now.points.won, now.points.played), 1)}</p>
        <p className={`mt-[1cqw] ${TEXT} italic`}>{t("year.me.game.pointsShare")}</p>
        <p className={TEXT}>{t("year.lastYear.before", { last: s.year - 1, value: pct(share(last.points.won, last.points.played), 1) })}</p>
      </In>
      <div className="mt-auto pt-[4cqw]">
        {rows.map((x, i) => (
          <VsRow key={x.key} d={0.8 + i * 0.1} label={x.label} now={x.now} before={x.before} show={show} change={false} className={i >= 4 ? TALL_ONLY : ""} />
        ))}
      </div>
    </Body>
  );
}

/** The member's own EloStonk year: their points and place, their best round, their best buy */
function StonkSeasonSlide({ x, year }: { x: StonkSeason; year: number }) {
  const { t, plural, num, date } = useI18n();
  return (
    <>
      <Ticker />
      <Body>
        <In>
          <Label className="text-green-300">{t("year.me.stonk.seasonKicker", { year })}</Label>
          <p className="mt-[2cqw] break-words text-[max(22px,9cqw)] font-bold leading-[0.95]">{x.nickname}</p>
        </In>
        <In d={0.3} className="mt-[5cqw]">
          <p className="flex flex-wrap items-baseline gap-x-[3cqw]">
            <span className="text-[19cqw] font-bold leading-[0.85] text-green-300 tabular-nums">
              <CountUp value={x.points} format={(n) => num(n, 1)} duration={1.6} />
            </span>
            <span className={`${TEXT} italic`}>{t("year.me.stonk.points")}</span>
          </p>
          <p className={`mt-[2cqw] ${TEXT} font-semibold`}>{t("year.me.stonk.rank", { rank: num(x.rank), count: num(x.of) })}</p>
          <p className={TEXT}>{plural("year.me.stonk.rounds", x.rounds)}</p>
        </In>
        <div className="mt-auto pt-[4cqw]">
          {x.best && (
            <Row d={0.8} label={t("year.me.stonk.best")} value={num(x.best.points, 1)} sub={x.best.rank !== null ? t("year.me.stonk.bestRank", { rank: num(x.best.rank) }) : undefined}>
              {t("year.me.stonk.bestText", { points: num(x.best.points, 1), day: date(x.best.round, "dayMonthLong") })}
            </Row>
          )}
          {x.bestPick && (
            <Row d={1} label={t("year.me.stonk.bestPick")} value={`+${num(x.bestPick.points, 1)}`} sub={x.bestPick.captained ? plural("year.me.stonk.captained", x.bestPick.captained) : undefined}>
              <span className="font-semibold">{x.bestPick.name}</span> <span>· {t("year.me.stonk.bestPickText", { points: num(x.bestPick.points, 1) })}</span>
            </Row>
          )}
        </div>
      </Body>
    </>
  );
}

/** Their player as an EloStonk stock: the points they'd have earned a manager, their place, how often they were picked */
function StonkStockSlide({ x, year }: { x: StonkStock; year: number }) {
  const { t, plural, num, signed, date } = useI18n();
  const up = x.points >= 0;
  return (
    <>
      <Ticker />
      <Body>
        <In>
          <Label className="text-green-300">{t("year.me.stonk.stockKicker")}</Label>
          <h2 className="mt-[2cqw] text-[10cqw] font-bold leading-[0.95]">{t("year.me.stonk.stockTitle", { year })}</h2>
        </In>
        <In d={0.3} className="mt-[5cqw]">
          <p className={`text-[20cqw] font-bold leading-[0.85] tabular-nums ${up ? "text-green-300" : "text-rose-300"}`}>{signed(x.points, 1)}</p>
          <p className={`mt-[1cqw] ${TEXT} italic`}>{t("year.me.stonk.stockPoints")}</p>
          <p className={`mt-[2cqw] ${TEXT} font-semibold`}>{t("year.me.stonk.stockRank", { rank: num(x.rank), count: num(x.of) })}</p>
          {x.bestRound && <p className={TEXT}>{t("year.me.stonk.stockBest", { points: signed(x.bestRound.points, 1), day: date(x.bestRound.round, "dayMonthLong") })}</p>}
        </In>
        <In d={0.8} className="mt-auto pt-[4cqw]">
          <p className={`border-t-2 border-white/40 pt-[2cqw] ${TEXT} font-semibold`}>
            {x.picks ? (
              <>
                {plural("year.me.stonk.picks", x.picks)}
                {x.captains > 0 && `, ${plural("year.me.stonk.captains", x.captains)}`}
              </>
            ) : (
              t("year.me.stonk.noPicks")
            )}
          </p>
          <p className="mt-[1.5cqw] text-[max(14px,3.8cqw)] leading-snug">{t("year.me.stonk.note")}</p>
        </In>
      </Body>
    </>
  );
}

/** A badge earned: its art at the level reached, big; a milestone's levels beside it, those reached lit */
function BadgeLine({ b, d, className = "" }: { b: PersonalBadge; d: number; className?: string }) {
  const { t, date, num } = useI18n();
  const next = b.levels?.find((l) => !l.reached);
  return (
    <motion.div className={`flex items-center gap-[4cqw] border-t-2 border-white/25 py-[2.5cqw] ${className}`} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6, ease: EASE, delay: d }}>
      <motion.span className="flex size-[22cqw] shrink-0 items-center justify-center rounded-2xl bg-white p-[1.5cqw] shadow-lg" initial={{ rotate: -14, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 11, delay: d + 0.2 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Sanity's image servers size and format it */}
        {b.art && <img src={b.art} alt="" className="size-full object-contain" />}
      </motion.span>
      <div className="min-w-0 flex-1">
        <p className="text-[max(17px,5.2cqw)] font-bold leading-tight">{b.title}</p>
        <p className="text-[max(13px,3.6cqw)]">
          {b.level !== undefined && <span className="font-semibold">{t("year.me.badges.level", { level: num(b.level) })} · </span>}
          {date(b.date, "dayMonthLong")}
        </p>
        {b.levels && (
          <>
            <div className="mt-[1.5cqw] flex gap-[1.5cqw]" aria-hidden="true">
              {b.levels.map((l) => (
                <span key={l.level} className={`flex size-[8cqw] items-center justify-center rounded-lg p-[0.6cqw] ${l.level === b.level ? "bg-white ring-2 ring-amber-300" : l.reached ? "bg-white" : "bg-white/25 opacity-50 grayscale"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- Sanity's image servers size and format it */}
                  {l.art && <img src={l.art} alt="" className="size-full object-contain" />}
                </span>
              ))}
            </div>
            <p className="mt-[1cqw] text-[max(12px,3.2cqw)] leading-snug">{next ? t("year.me.badges.next", { title: next.title, level: num(next.level) }) : t("year.me.badges.top")}</p>
          </>
        )}
      </div>
    </motion.div>
  );
}

function Badges({ s }: Props) {
  const { t, plural } = useI18n();
  return (
    <>
      <Sparkles />
      <Body>
        <In>
          <Label>{t("year.me.badges.kicker")}</Label>
          <h2 className="mt-[2cqw] text-[10cqw] font-bold leading-[0.95]">{plural("year.me.badges.title", s.badges.length, { year: s.year })}</h2>
        </In>
        <div className="mt-auto pt-[3cqw]">
          {s.badges.slice(0, 4).map((b, i) => (
            <BadgeLine key={`${b.title}-${b.date}`} b={b} d={0.5 + i * 0.2} className={i >= 3 ? TALL_ONLY : ""} />
          ))}
        </div>
      </Body>
    </>
  );
}

function Outro({ s }: Props) {
  const { t } = useI18n();
  return (
    <>
      <Confetti />
      <Body className="justify-center text-center">
        <In>
          <h2 className="text-[14cqw] font-bold leading-[0.9]">{t("year.me.outro.title", { year: s.year })}</h2>
          <p className="mt-[3cqw] text-[max(18px,6cqw)] italic">{t("year.me.outro.lead", { next: s.year + 1 })}</p>
        </In>
        <In d={0.6} className="mt-[8cqw] flex flex-col items-center gap-[5cqw]">
          <Link href={`/year/${s.year}`} className="inline-flex items-center gap-2 rounded-full bg-black px-[6cqw] py-[2.6cqw] text-[max(15px,4.6cqw)] font-semibold text-white transition hover:scale-105 active:scale-95">
            {t("year.me.story", { name: t("year.name", { year: s.year }) })} →
          </Link>
          <Link href={`/year/${s.year}/me?s=1`} className={`${TEXT} font-semibold underline decoration-2 underline-offset-4`}>
            {t("year.outro.again")}
          </Link>
        </In>
      </Body>
    </>
  );
}

/** The member's EloStonk year (as a manager) and their player's (as a stock), each null when there's none */
type PersonalStonk = { season: StonkSeason | null; stock: StonkStock | null };

/** The story's slides, in order, those with nothing to show left out */
export function personalSlides(s: PersonalStory, stonk: PersonalStonk = { season: null, stock: null }): Slide[] {
  const { threeSetters, sets } = s.tight;
  const { won, finals, semis } = s.podiums;
  const slides: (Slide | false)[] = [
    { key: "intro", className: "bg-black text-white", content: <Intro s={s} /> },
    { key: "numbers", className: "bg-[#f97316] text-black", content: <Numbers s={s} /> },
    !!s.last && { key: "last-year", className: "bg-[#fdba74] text-black", content: <LastYear s={s} last={s.last} /> },
    s.ranks?.some((x) => x.value > 0) && { key: "ranks", className: BLUE, content: <Ranks s={s} /> },
    !!s.game?.last && { key: "game", className: "bg-[#fed7aa] text-black", content: <Game s={s} last={s.game.last} /> },
    s.pools.length > 0 && { key: "rating", className: "bg-[#0a0a0a] text-white", content: <Rating s={s} /> },
    s.upsets.length > 0 && { key: "upsets", className: "bg-[#facc15] text-black", content: <Upsets s={s} /> },
    s.bestWins.length > 0 && { key: "best-wins", className: PURPLE, content: <BestWins s={s} /> },
    s.longest.length > 0 && { key: "longest", className: BLUE, content: <Longest s={s} /> },
    threeSetters.wins + threeSetters.losses + sets.wins + sets.losses > 0 && { key: "tight", className: "bg-[#0b1020] text-white", content: <Tight s={s} /> },
    !!s.streak && { key: "streak", className: STREAK, content: <Streak s={s} /> },
    s.tournaments.length > 0 && { key: "tournaments", className: "bg-[#f5efe1] text-black", content: <Tournaments s={s} /> },
    won.length + finals.length + semis.length > 0 && { key: "podiums", className: "bg-linear-to-b from-[#713f12] to-[#1c0f02] text-white", content: <Podiums s={s} /> },
    s.draws.length > 0 && { key: "luck", className: GREEN, content: <Luck s={s} /> },
    s.partners.length > 0 && { key: "partners", className: "bg-[#0f5f59] text-white", content: <Partners s={s} /> },
    s.opponents.length > 0 && { key: "opponents", className: "bg-linear-to-b from-[#1d4ed8] to-[#b91c1c] text-white", content: <Opponents s={s} /> },
    s.badges.length > 0 && { key: "badges", className: PURPLE, content: <Badges s={s} /> },
    !!stonk.season && { key: "stonk-season", className: STONK, content: <StonkSeasonSlide x={stonk.season} year={s.year} /> },
    !!stonk.stock && { key: "stonk-stock", className: STONK, content: <StonkStockSlide x={stonk.stock} year={s.year} /> },
    { key: "outro", className: "bg-linear-to-b from-[#f97316] to-[#ec4899] text-black", content: <Outro s={s} /> },
  ];
  return slides.filter((x): x is Slide => !!x);
}

/** The one slide when there's no story to play: the way to it, or (no matches, no accounts) the public story */
function Start({ year, state }: { year: number; state: "prompt" | "none" | "off" }) {
  const { t } = useI18n();
  return (
    <Body className="justify-center">
      <In>
        <Label>{t("year.me.intro.kicker")}</Label>
        <h1 className="mt-[2cqw] text-[17cqw] font-bold leading-[0.85] tracking-tight">{t("year.me.intro.title", { year })}</h1>
      </In>
      <In d={0.4} className="mt-[8cqw]">
        {state === "prompt" ? (
          <PersonalPrompt year={year} size="large" />
        ) : (
          <div className="rounded-2xl bg-white px-[6cqw] py-[5cqw] text-left text-black shadow-xl">
            <p className="text-[max(18px,6cqw)] font-bold leading-tight">{t(state === "none" ? "year.me.noneTitle" : "year.me.offTitle", { year })}</p>
            <p className={`mt-[1.5cqw] ${TEXT}`}>{t(state === "none" ? "year.me.noneText" : "year.me.offText", { year })}</p>
            <Link href={`/year/${year}`} className="mt-[4cqw] inline-flex items-center gap-2 rounded-full bg-black px-[6cqw] py-[2.6cqw] text-[max(15px,4.6cqw)] font-semibold text-white transition hover:scale-105 active:scale-95">
              {t("year.me.story", { name: t("year.name", { year }) })} →
            </Link>
          </div>
        )}
      </In>
    </Body>
  );
}

/** The member's own year: their player's story read once the session is, then played; closing it goes to the year's */
export default function PersonalYear({ year }: { year: number }) {
  const { t, lang, href } = useI18n();
  const { status: account, profile, load } = useAccount();
  // In development, ?player=<id> previews anyone's year, signed in or not, and ?nickname=<name> their EloStonk season
  const [preview] = useQueryState("player", parseAsInteger);
  const [previewNickname] = useQueryState("nickname", parseAsString);
  const previewing = process.env.NODE_ENV === "development" && preview !== null;
  const status = previewing ? "ready" : account;
  const id = previewing ? preview : status === "ready" ? (profile?.player_id ?? null) : null;
  const nickname = previewing ? previewNickname : status === "ready" ? (profile?.nickname ?? null) : null;
  // The story read, with the player it's for (another player chosen meanwhile reads theirs); null: none that year. The
  // EloStonk year with it, from the game's database (each null: none, or no answer in time; its slides left out)
  const [read, setRead] = useState<{ id: number; story: PersonalStory | null; stonk: PersonalStonk } | null>(null);
  useEffect(() => {
    if (id === null) return;
    let gone = false;
    const story = fetch(`/api/players/${id}/year/${year}?lang=${lang}`)
      .then((r) => (r.ok ? (r.json() as Promise<PersonalStory>) : null))
      .catch(() => null);
    // Only once the story's there (not before it opens), and only where the site has accounts
    const stonk = story.then(async (s): Promise<PersonalStonk> => {
      if (!s || !ACCOUNTS) return { season: null, stock: null };
      const client = await load();
      const [season, stock] = await Promise.all([nickname ? atMost(loadStonkSeason(client, year, nickname)) : null, atMost(loadStonkStock(client, year, id))]);
      return { season, stock };
    });
    void Promise.all([story, stonk.catch(() => ({ season: null, stock: null }))]).then(([s, x]) => {
      if (!gone) setRead({ id, story: s, stonk: x });
    });
    return () => {
      gone = true;
    };
  }, [id, nickname, year, lang, load]);
  const story = read?.id === id ? read.story : undefined;

  if (status === "loading" || (id !== null && story === undefined)) return <StoryWait text={t("year.me.loading")} />;
  const slides = story ? personalSlides(story, read?.stonk) : [{ key: "start", className: "bg-black text-white", content: <Start year={year} state={status === "off" ? "off" : id === null ? "prompt" : "none"} /> }];
  return <Story slides={slides} closeHref={href(`/year/${year}`)} label={t("year.me.label", { year })} />;
}
