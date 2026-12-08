"use client";

// The year in review's slides (Story.tsx plays them): each its own loud colours and one big thing, then a few lines.
// Sizes are in container units (cqw: hundredths of the frame's width), so a slide looks the same on a 340px phone and
// in the wider frame, with a floor in pixels for text (body 15px, labels 12px) so nothing gets small to read. Text is
// always in a solid colour that stands out from its slide (no faded text), names wrap rather than being cut short, and
// the decorations stay out from behind the text. Everything enters once the slide is shown (each slide mounts afresh).
import { motion } from "motion/react";
import { type ReactNode, useId, useState } from "react";
import { useAccount } from "@/components/account/AccountProvider";
import { SplitBar } from "@/components/head-to-head/SplitBar";
import { Check, Share } from "@/components/SVG";
import Link from "@/components/ui/Link";
import NorwayMap, { regionKey } from "@/components/map/NorwayMap";
import { CountUp, EASE } from "@/components/ui/Motion";
import { useShare } from "@/components/ui/useShare";
import { useI18n } from "@/messages/client";
import type { Pool } from "@/types";
import { ACCENT, MARK } from "@/utils/logo";
import Story, { type Slide } from "./Story";
import type { Draw, LongMatch, Rivalry, StoryPlayer, StreakEnd, YearStory } from "./types";

// ---------------------------------------------------------------- building blocks

/** Small capitals over a part: a label */
const LABEL = "font-mono text-[max(12px,3.4cqw)] font-semibold uppercase tracking-[0.14em] leading-tight";
/** Running text */
const TEXT = "text-[max(15px,4.6cqw)] leading-snug";
/**
 * Left out when the frame is short for its width (a small phone, or the phone-shaped frame on a wide screen): the last
 * rows of a long list, so the rest fits. Shown in a frame over twice as tall as it's wide, as on most phones.
 */
const TALL_ONLY = "[@container_(min-aspect-ratio:1/2)]:hidden";

/** Fades and rises in, `d` seconds after the slide's own entrance */
function In({ children, d = 0, className = "", y = 28 }: { children: ReactNode; d?: number; className?: string; y?: number }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE, delay: 0.3 + d }}>
      {children}
    </motion.div>
  );
}

/** A slide's content: below the bars, padded */
const Body = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`relative z-10 flex h-full flex-col px-[7cqw] pt-24 pb-[8cqw] ${className}`}>{children}</div>;

const Label = ({ children, className = "" }: { children: ReactNode; className?: string }) => <p className={`${LABEL} ${className}`}>{children}</p>;

/** A player's name, the club after it in the normal weight */
function Who({ p, className = "" }: { p: StoryPlayer; className?: string }) {
  return (
    <span className={className}>
      <span className="font-semibold">{p.name}</span>
      {p.club && <span className="font-normal"> · {p.club}</span>}
    </span>
  );
}

/**
 * A line of a list: what's on the left (wrapping when long), a value on the right; `label` above it, small, and `sub`
 * below it, small, across the whole width
 */
function Row({ children, value, d, label, sub, className = "" }: { children: ReactNode; value: ReactNode; d: number; label?: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <In d={d} y={12} className={`border-t-2 border-current/25 py-[2cqw] ${className}`}>
      {label && <p className={`${LABEL} mb-[0.5cqw]`}>{label}</p>}
      <div className="flex items-baseline justify-between gap-3 text-[max(15px,4.4cqw)] leading-tight">
        <span className="min-w-0">{children}</span>
        <span className="shrink-0 font-mono font-semibold tabular-nums">{value}</span>
      </div>
      {sub && <p className="text-[max(13px,3.6cqw)] leading-snug">{sub}</p>}
    </In>
  );
}

/** An event's name without the class in brackets */
const withoutClass = (event: string) => event.replace(/\s*\([^)]*\)$/, "");

/**
 * The way to your own year: sign in, choose yourself ("This is me"), or (with both) it's on its way. Nothing where the
 * site has no accounts or while the session is read. `size` "large": the last slide's card; "small": the first
 * slide's bar, the title beside the button (nothing once it's on its way: the last slide says so).
 */
function PersonalPrompt({ year, size }: { year: number; size: "large" | "small" }) {
  const { t } = useI18n();
  const { status, profile } = useAccount();
  if (status === "off" || status === "loading") return null;
  const state = status !== "ready" ? "signIn" : profile?.player_id == null ? "choose" : "coming";
  if (size === "small")
    return state === "coming" ? null : (
      <div className="flex items-center justify-between gap-[3cqw] rounded-2xl border-2 border-white/30 bg-[#161616] py-[3cqw] pr-[3cqw] pl-[5cqw] text-white">
        <p className="min-w-0 text-[max(15px,4.6cqw)] font-semibold leading-tight">{t(`year.personal.${state}Title`, { year })}</p>
        <Link href="/account" className="shrink-0 inline-flex items-center gap-2 rounded-full bg-[#f97316] px-[4.5cqw] py-[2.4cqw] text-[max(15px,4.4cqw)] font-semibold text-black transition hover:scale-105 active:scale-95">
          {t(`year.personal.${state}Button`)} →
        </Link>
      </div>
    );
  return (
    <div className="rounded-2xl bg-white px-[6cqw] py-[5cqw] text-left text-black shadow-xl">
      <p className="text-[max(18px,6cqw)] font-bold leading-tight">{t(`year.personal.${state}Title`, { year })}</p>
      <p className={`mt-[1.5cqw] ${TEXT}`}>{t(`year.personal.${state}Text`)}</p>
      {state !== "coming" && (
        <Link href="/account" className="mt-[4cqw] inline-flex items-center gap-2 rounded-full bg-black px-[6cqw] py-[2.6cqw] text-[max(15px,4.6cqw)] font-semibold text-white transition hover:scale-105 active:scale-95">
          {t(`year.personal.${state}Button`)} →
        </Link>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the slides

/** The logo's line, its two flat ends run far out, so it reaches both edges of the slide (which cuts it) however wide it's drawn */
const EDGE_TO_EDGE = MARK.line.replace(/^M-1 9/, "M-30 9").replace(/H33$/, "H60");

function Intro({ s }: { s: YearStory }) {
  const { t } = useI18n();
  const digits = String(s.year).split("");
  return (
    <Body>
      <In>
        <Label>{t("year.intro.kicker")}</Label>
      </In>
      {/* The logo's drop line, edge to edge, drawn across; the cork falls into the dip. On a short screen it gives up
          height (narrowing to keep its shape), so the rest fits */}
      <svg viewBox="0 6.5 28.5 20" className="-mx-[7cqw] mt-[4cqw] h-[70cqw] min-h-[30cqw] w-[100cqw] max-w-none shrink overflow-visible" aria-hidden="true">
        <motion.path d={EDGE_TO_EDGE} fill="none" stroke="white" strokeWidth={1.1} strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.8, ease: EASE, delay: 0.2 }} />
        <motion.path d={MARK.cork} fill={ACCENT} initial={{ y: -40, opacity: 0, rotate: -25 }} animate={{ y: 0, opacity: 1, rotate: 0 }} style={{ transformOrigin: "18px 22px" }} transition={{ type: "spring", stiffness: 150, damping: 10, delay: 1.4 }} />
      </svg>
      <div className="mt-[2cqw]">
        <h1 className="flex font-bold leading-[0.8] tracking-tight text-[38cqw]">
          {digits.map((digit, i) => (
            <motion.span key={i} initial={{ y: "60%", opacity: 0, rotate: -8 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 0.9 + i * 0.12 }}>
              {digit}
            </motion.span>
          ))}
        </h1>
        <In d={1.5}>
          <p className="mt-[4cqw] text-[9cqw] italic leading-none">{t("year.intro.title", { year: s.year })}</p>
          <p className={`mt-[3cqw] max-w-[85%] ${TEXT}`}>{t("year.intro.lead")}</p>
        </In>
      </div>
      <In d={1.9} className="mt-auto pb-[4cqw]">
        <PersonalPrompt year={s.year} size="small" />
      </In>
      <motion.p className={`text-center ${LABEL}`} initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.5, 1] }} transition={{ duration: 2.4, delay: 2.2, repeat: Infinity, repeatType: "reverse" }}>
        {t("year.intro.start")}
      </motion.p>
    </Body>
  );
}

function Numbers({ s }: { s: YearStory }) {
  const { t, locale } = useI18n();
  const rows = [
    [s.totals.matches, t("year.numbers.matches")],
    [s.totals.tournaments, t("year.numbers.tournaments")],
    [s.totals.players, t("year.numbers.players")],
    [s.totals.newcomers, t("year.numbers.newcomers")],
    [s.totals.gone, t("year.numbers.gone")],
  ] as const;
  return (
    <Body>
      <In>
        <Label>{t("year.numbers.kicker")}</Label>
      </In>
      <div className="mt-[5cqw] flex flex-col gap-[2.5cqw]">
        {rows.map(([value, label], i) => (
          <In key={label} d={0.15 + i * 0.25}>
            <p className="font-bold leading-[0.85] tracking-tight text-[15cqw]">
              <CountUp value={value} locale={locale} duration={1.4 + i * 0.2} />
            </p>
            <p className="text-[max(16px,5cqw)] italic leading-tight">{label}</p>
          </In>
        ))}
      </div>
      <In d={1.4} className="mt-auto border-t-2 border-black pt-[3cqw]">
        <p className="font-mono text-[7.5cqw] font-semibold tabular-nums">
          <CountUp value={s.totals.points} locale={locale} duration={2.4} />
        </p>
        <p className={TEXT}>{t("year.numbers.points")}</p>
      </In>
    </Body>
  );
}

/** Those who played last year but not this year: the best of last year's combined rankings, men and women */
function Missing({ s }: { s: YearStory }) {
  const { t, poolCodes } = useI18n();
  const last = s.year - 1;
  return (
    <Body>
      <In>
        <Label>{t("year.missing.kicker", { year: s.year })}</Label>
        <h2 className="mt-[2cqw] text-[9cqw] font-bold leading-[0.95]">{t("year.missing.title")}</h2>
      </In>
      <div className="mt-[4cqw] flex flex-col gap-[3cqw]">
        {(["men", "women"] as const).map((gender, g) => (
          <div key={gender}>
            <In d={0.3 + g * 0.5}>
              <Label>{t(`year.missing.${gender}`)}</Label>
            </In>
            {/* Each an empty seat: a dashed line above, where they used to be */}
            {s.missing[gender].slice(0, 3).map((x, i) => (
              <Row
                key={x.player.id}
                d={0.4 + g * 0.5 + i * 0.1}
                value={t("year.missing.rank", { rank: x.rank })}
                className="border-dashed"
                sub={
                  <span className="font-mono">
                    {Object.entries(x.ratings)
                      .map(([pool, rating]) => `${poolCodes[pool as keyof typeof poolCodes]} ${rating}`)
                      .join(" · ")}
                  </span>
                }
              >
                <Who p={x.player} />
              </Row>
            ))}
          </div>
        ))}
      </div>
      <In d={1.6} className="mt-auto">
        <p className="border-t-2 border-current/25 pt-[2cqw] text-[max(14px,3.8cqw)] leading-snug">{t("year.missing.note", { last, year: s.year })}</p>
      </In>
    </Body>
  );
}

/** The busiest week of the year, and what was played in it */
function Moments({ s }: { s: YearStory }) {
  const { t, num, date } = useI18n();
  const w = s.busiestWeek;
  return (
    <Body>
      <In>
        <Label>{t("year.moments.kicker")}</Label>
      </In>
      <In d={0.2} className="mt-[6cqw]">
        <Label className="text-sky-200">{t("year.moments.busiestWeek")}</Label>
        <p className="mt-[1cqw] text-[18cqw] font-bold leading-[0.9]">{date(w.from, "dayMonth")}</p>
        <p className={`mt-[2cqw] ${TEXT}`}>{t("year.moments.busiestWeekText", { count: num(w.matches), from: date(w.from, "dayMonthLong") })}</p>
      </In>
      <div className="mt-auto pt-[4cqw]">
        <In d={0.8}>
          <Label className="text-sky-200">{t("year.moments.played")}</Label>
        </In>
        {w.events.slice(0, 6).map((x, i) => (
          <Row key={x.name} d={0.9 + i * 0.08} value={num(x.matches)} className={i >= 4 ? TALL_ONLY : ""}>
            <span className="font-semibold">{x.name}</span>
            {x.kind === "league" && <span className="italic"> · {t("year.moments.league")}</span>}
          </Row>
        ))}
      </div>
    </Body>
  );
}

/** A match from its winners' side: their names, the losers', and the set scores the winners' points first */
function fromWinners(m: LongMatch) {
  const sets = m.score.split(", ").map((set) => set.split("-"));
  return m.won ? { winners: m.side, losers: m.opponents, sets } : { winners: m.opponents, losers: m.side, sets: sets.map(([a, b]) => [b, a]) };
}

/** A finger tapping, a ring rippling out from it: "tap these" */
const TapHint = () => (
  <span className="relative inline-flex size-[max(16px,4.6cqw)] shrink-0 items-center justify-center" aria-hidden="true">
    <motion.span className="absolute inset-0 rounded-full border-2 border-current" initial={{ scale: 0.6, opacity: 1 }} animate={{ scale: 1.6, opacity: 0 }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }} />
    <span className="size-[45%] rounded-full bg-current" />
  </span>
);

/**
 * The longest matches of one part of the year: before the summer (sets to 21) or after it (sets to 15). The picked
 * one's scoreboard (the longest first), then each match as a button to show it.
 */
function Longest({ s, part }: { s: YearStory; part: "spring" | "autumn" }) {
  const { t } = useI18n();
  const list = part === "spring" ? s.longestMatches : s.longestMatches15;
  const [picked, setPicked] = useState(0);
  const m = list[picked];
  const { winners, losers, sets } = fromWinners(m);
  const names = (players: StoryPlayer[]) => players.map((p) => p.name).join(" & ");
  return (
    <Body>
      <In>
        <Label>{t("year.longest.kicker")}</Label>
        <Label className="mt-[1cqw] text-sky-200">{t(`year.longest.${part}`, { year: s.year })}</Label>
      </In>
      <In d={0.2} className="mt-[3cqw]" key={`points-${picked}`}>
        <p className="text-[12cqw] font-bold leading-[0.9]">{t("year.longest.points", { points: m.points })}</p>
      </In>
      {/* The scoreboard: one column per set, the winners' points on top */}
      <div className="mt-[3cqw] flex gap-[2cqw]" key={`board-${picked}`}>
        {sets.map(([a, b], i) => (
          <motion.div key={i} className="flex flex-1 flex-col overflow-hidden rounded-xl bg-white font-mono text-[7.5cqw] font-bold tabular-nums leading-none text-[#101a5c]" initial={{ rotateX: 90 }} animate={{ rotateX: 0 }} transition={{ duration: 0.6, ease: EASE, delay: 0.4 + i * 0.15 }}>
            <span className="px-[2cqw] py-[1.8cqw] text-center">{a}</span>
            <span className="bg-sky-200 px-[2cqw] py-[1.8cqw] text-center">{b}</span>
          </motion.div>
        ))}
      </div>
      <In d={0.9} className="mt-[3cqw]" key={`who-${picked}`}>
        <p className={TEXT} aria-live="polite">
          <span className="font-semibold">{names(winners)}</span> <span className="italic">{t("year.longest.beat")}</span> <span className="font-semibold">{names(losers)}</span>
        </p>
        <p className={`mt-[1cqw] text-[max(14px,3.8cqw)] leading-snug`}>{m.event}</p>
      </In>
      <div className="mt-auto pt-[3cqw]">
        <In d={1.3}>
          <p className={`mb-[1.5cqw] flex items-center gap-[2cqw] text-sky-200 ${LABEL}`}>
            <TapHint />
            {t("year.longest.pick")}
          </p>
        </In>
        {/* Each match a button, as a button looks: a filled box with an arrow; the second nudges once, to invite a tap */}
        <div className="flex flex-col gap-[1cqw]">
          {list.map((x, i) => (
            <In key={`${x.day}-${i}`} d={1.4 + i * 0.08} y={12} className={i >= 3 ? TALL_ONLY : ""}>
              <motion.button
                type="button"
                onClick={() => setPicked(i)}
                aria-pressed={i === picked}
                animate={i === 1 && picked === 0 ? { x: [0, 8, -4, 0] } : { x: 0 }}
                transition={{ duration: 0.6, delay: 2.4 }}
                className={`flex w-full items-center gap-[3cqw] rounded-xl border-2 px-[3cqw] py-[1.4cqw] text-left text-[max(15px,4.4cqw)] leading-tight transition-colors cursor-pointer ${i === picked ? "border-white bg-white text-[#101a5c]" : "border-white/40 bg-white/10 hover:bg-white/20"}`}
              >
                <span className="min-w-0 flex-1 font-mono font-semibold tabular-nums">{fromWinners(x).sets.map(([a, b]) => `${a}-${b}`).join(", ")}</span>
                <span className="shrink-0 font-mono text-[0.85em]">{t("year.longest.points", { points: x.points })}</span>
                <span className="shrink-0 text-[1.2em] leading-none" aria-hidden="true">
                  ›
                </span>
              </motion.button>
            </In>
          ))}
        </div>
        <In d={1.9}>
          <p className="mt-[2.5cqw] text-[max(14px,4cqw)] italic leading-snug">{t(part === "spring" ? "year.longest.pity" : "year.longest.autumnLead")}</p>
        </In>
      </div>
    </Body>
  );
}

/** The lines of a badminton court, faint, behind the marathoners */
const Court = () => (
  <svg viewBox="0 0 61 134" className="absolute inset-0 h-full w-full opacity-20" preserveAspectRatio="none" aria-hidden="true">
    <g fill="none" stroke="white" strokeWidth="0.5">
      <rect x="2" y="2" width="57" height="130" />
      <line x1="6.5" y1="2" x2="6.5" y2="132" />
      <line x1="54.5" y1="2" x2="54.5" y2="132" />
      <line x1="2" y1="67" x2="59" y2="67" strokeWidth="1" />
      <line x1="2" y1="47" x2="59" y2="47" />
      <line x1="2" y1="87" x2="59" y2="87" />
      <line x1="2" y1="9.5" x2="59" y2="9.5" />
      <line x1="2" y1="124.5" x2="59" y2="124.5" />
      <line x1="30.5" y1="2" x2="30.5" y2="47" />
      <line x1="30.5" y1="87" x2="30.5" y2="132" />
    </g>
  </svg>
);

/** The most matches (or tournaments) of the year, seniors and juniors */
function Busiest({ s, metric }: { s: YearStory; metric: "matches" | "tournaments" }) {
  const { t, plural, num, locale } = useI18n();
  const groups = [
    ["seniors", s.busiest.seniors[metric]],
    ["juniors", s.busiest.juniors[metric]],
  ] as const;
  return (
    <>
      <Court />
      <Body>
        <In>
          <Label>{t(`year.busiest.${metric}.kicker`)}</Label>
          <h2 className="mt-[2cqw] text-[11cqw] font-bold leading-[0.95]">{t(`year.busiest.${metric}.title`)}</h2>
        </In>
        <div className="mt-[4cqw] flex flex-col gap-[4cqw]">
          {groups.map(([group, list], g) => (
            <div key={group}>
              <In d={0.3 + g * 0.6}>
                <Label>{t(`year.busiest.${group}`)}</Label>
                <p className="mt-[1cqw] flex items-baseline gap-[3cqw]">
                  <span className="text-[17cqw] font-bold leading-[0.85] tabular-nums">
                    <CountUp value={list[0].value} locale={locale} duration={1.6} />
                  </span>
                  <span className="text-[max(16px,5cqw)] italic leading-tight">{plural(`year.busiest.${metric}.unit`, list[0].value)}</span>
                </p>
                <Who p={list[0].player} className="mt-[1cqw] block text-[max(17px,5.2cqw)] leading-tight" />
              </In>
              <div className="mt-[2cqw]">
                {list.slice(1, 3).map((x, i) => (
                  <Row key={x.player.id} d={0.6 + g * 0.6 + i * 0.1} value={x.value}>
                    <Who p={x.player} />
                  </Row>
                ))}
              </div>
            </div>
          ))}
        </div>
        <In d={1.8} className="mt-auto">
          <p className={`${TEXT} italic`}>{metric === "matches" ? t("year.busiest.matches.note", { count: num(Math.round(s.meanMatches)), year: s.year }) : t("year.busiest.tournaments.note", { year: s.year })}</p>
        </In>
      </Body>
    </>
  );
}

/**
 * A player's rating week by week through the year, drawn in from the left: the line as the site's chart has it, the
 * first and last week's ratings at its ends. It stretches to the height it's given (less on a short screen), so the
 * line keeps its width in pixels and the ends are round dots in HTML.
 */
function RatingCurve({ weeks, color }: { weeks: number[]; color: string }) {
  // The fill's id, unique per chart (two slides are on screen during a change), in characters safe in url(#…)
  const fill = `curve${useId().replace(/[^\w-]/g, "")}`;
  const min = Math.min(...weeks), max = Math.max(...weeks);
  const y = (v: number) => 3 + (1 - (v - min) / (max - min || 1)) * 32;
  const points = weeks.map((v, i) => [(i / Math.max(weeks.length - 1, 1)) * 100, y(v)]);
  const line = "M" + points.map(([px, py]) => `${px.toFixed(2)} ${py.toFixed(2)}`).join("L");
  const first = weeks[0], last = weeks[weeks.length - 1];
  const top = (v: number) => `${(y(v) / 38) * 100}%`;
  const dot = "absolute size-[max(9px,2.8cqw)] -translate-x-1/2 -translate-y-1/2 rounded-full";
  const number = "absolute font-mono text-[max(14px,4cqw)] font-semibold leading-none";
  return (
    <div className="relative h-full">
      <motion.svg
        viewBox="0 0 100 38"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full overflow-visible"
        initial={{ clipPath: "inset(-20% 100% -20% -5%)" }}
        animate={{ clipPath: "inset(-20% -5% -20% -5%)" }}
        transition={{ duration: 1.4, ease: EASE, delay: 0.3 }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.35" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line}L100 38L0 38Z`} fill={`url(#${fill})`} />
        <path d={line} fill="none" stroke={color} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </motion.svg>
      <span className={dot} style={{ left: 0, top: top(first), background: color }} />
      <motion.span className={dot} style={{ left: "100%", top: top(last), background: color }} initial={{ scale: 0 }} animate={{ scale: [0, 1.8, 1] }} transition={{ duration: 0.6, delay: 1.6 }} />
      {/* The first week's rating above its dot (below it when the line starts at the top), the last week's above its own */}
      <span className={number} style={{ left: "3cqw", top: y(first) < 12 ? `calc(${top(first)} + 2.5cqw)` : `calc(${top(first)} - 7cqw)` }}>
        {first}
      </span>
      <span className={number} style={{ right: 0, top: `calc(${top(last)} - 7cqw)` }}>
        {last}
      </span>
    </div>
  );
}

function Improved({ s, group }: { s: YearStory; group: "seniors" | "juniors" }) {
  const { t, pools, poolCodes } = useI18n();
  const best = s.improved.map((x) => ({ pool: x.pool, ...x[group][0] })).filter((x) => x.player);
  const top = [...best].sort((a, b) => b.after - b.before - (a.after - a.before))[0];
  // The biggest climb first; a tap on a discipline shows its climber instead
  const [pool, setPool] = useState(top.pool);
  const hero = best.find((x) => x.pool === pool) ?? top;
  const seniors = group === "seniors";
  const color = seniors ? "#a3e635" : "#14290a";
  const picked = seniors ? "bg-[#a3e635] text-black" : "bg-[#14290a] text-[#d9f99d]";
  return (
    <Body>
      <In>
        <span className={`${LABEL} inline-block rounded-full border-2 border-current px-[3cqw] py-[1cqw]`}>{t(`year.improved.${group}`)}</span>
        <h2 className="mt-[3cqw] text-[8.5cqw] font-bold leading-[0.95]">{t(`year.improved.${group}Title`)}</h2>
      </In>
      <In d={0.3} key={pool} className="mt-[4cqw]">
        <p className="flex flex-wrap items-baseline gap-x-[3cqw]">
          <span className="text-[16cqw] font-bold leading-[0.8] tabular-nums" style={{ color: seniors ? color : undefined }}>
            +<CountUp value={hero.after - hero.before} duration={1.2} />
          </span>
          <span className={`${TEXT} italic`}>{t("year.improved.points", { year: s.year })}</span>
        </p>
        <Who p={hero.player} className="mt-[1.5cqw] block text-[max(18px,5.6cqw)] leading-tight" />
        <Label className="mt-[1cqw]">{pools[hero.pool]}</Label>
      </In>
      {/* The chart takes the height that's left (at most its own shape's), never pushing the list off */}
      <In d={0.4} className="mt-[7cqw] mb-[2cqw] h-[30cqw] min-h-[9cqw] shrink grow-0">
        {hero.weeks && <RatingCurve key={pool} weeks={hero.weeks} color={color} />}
      </In>
      <div className="mt-auto">
        <In d={1} className={TALL_ONLY}>
          <Label className="mb-[1cqw]">{t("year.improved.pick")}</Label>
        </In>
        {best.map((x, i) => (
          <In key={x.pool} d={1.1 + i * 0.08} y={12}>
            <button
              type="button"
              onClick={() => setPool(x.pool)}
              aria-pressed={x.pool === pool}
              className={`-mx-[2cqw] flex w-[calc(100%+4cqw)] items-baseline gap-[3cqw] rounded-lg border-t-2 border-current/25 px-[2cqw] py-[1.2cqw] text-left text-[max(15px,4.4cqw)] leading-tight transition-colors cursor-pointer ${x.pool === pool ? picked : "hover:bg-current/10"}`}
            >
              <span className="w-[8cqw] shrink-0 font-mono text-[0.85em] font-semibold">{poolCodes[x.pool]}</span>
              <Who p={x.player} className="min-w-0 flex-1" />
              <span className="shrink-0 font-mono font-semibold tabular-nums">+{x.after - x.before}</span>
            </button>
          </In>
        ))}
      </div>
    </Body>
  );
}

/** Stars twinkling, along the slide's edges (none behind the text) */
function Sparkles({ count = 14 }: { count?: number }) {
  // Fixed places (a pseudo-random spread from the index), so the server and browser agree; kept to the right edge
  const stars = Array.from({ length: count }, (_, i) => ({ x: 84 + ((i * 37) % 14), y: (i * 61) % 100, size: 6 + ((i * 7) % 9), delay: (i % 6) * 0.4 }));
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {stars.map((star, i) => (
        <motion.svg key={i} viewBox="0 0 10 10" className="absolute fill-white" style={{ left: `${star.x}%`, top: `${star.y}%`, width: star.size, height: star.size }} initial={{ opacity: 0, scale: 0 }} animate={{ opacity: [0, 1, 0.3, 1], scale: [0, 1.2, 0.8, 1] }} transition={{ duration: 3, delay: star.delay, repeat: Infinity, repeatType: "reverse" }}>
          <path d="M5 0 L6 4 L10 5 L6 6 L5 10 L4 6 L0 5 L4 4 Z" />
        </motion.svg>
      ))}
    </div>
  );
}

function Newcomers({ s }: { s: YearStory }) {
  const { t, pools } = useI18n();
  const men = s.newcomers.find((x) => x.pool === "men")?.list ?? [];
  const women = s.newcomers.find((x) => x.pool === "women")?.list ?? [];
  const hero = men[0];
  return (
    <>
      <Sparkles />
      <Body>
        <In>
          <Label>{t("year.newcomers.kicker")}</Label>
          <h2 className="mt-[2cqw] text-[10cqw] font-bold leading-[0.95]">{t("year.newcomers.title")}</h2>
        </In>
        <In d={0.4} className="mt-[6cqw]">
          <p className="text-[12cqw] font-bold italic leading-[0.9]">{hero.player.name}</p>
          <p className={`mt-[2cqw] ${TEXT}`}>
            {hero.player.club} · {pools.men}
          </p>
          <p className="mt-[3cqw] flex items-baseline gap-[2cqw]">
            <span className="font-mono text-[16cqw] font-bold leading-none">
              <CountUp value={hero.rating} format={(n) => String(Math.round(n))} duration={2} />
            </span>
            <span className={`${TEXT} italic`}>{t("year.newcomers.rating")}</span>
          </p>
        </In>
        <div className="mt-auto">
          {[...men.slice(1, 3).map((x) => ["men", x] as const), ...women.slice(0, 2).map((x) => ["women", x] as const)].map(([pool, x], i) => (
            <Row key={x.player.id} d={1 + i * 0.12} value={x.rating} label={i === 0 || (pool === "women" && i === 2) ? pools[pool] : undefined}>
              <Who p={x.player} />
            </Row>
          ))}
        </div>
      </Body>
    </>
  );
}

function Streaks({ s }: { s: YearStory }) {
  const { t, pools, poolCodes, date } = useI18n();
  const hero = s.streaks[0];
  /** When the streak ended and who ended it (just when, if one of them is under U13) */
  const ended = (end: StreakEnd, format: "dayMonth" | "dayMonthLong") => (end.by ? t("year.streaks.endedBy", { day: date(end.day, format), by: end.by.map((p) => p.name).join(" & ") }) : t("year.streaks.ended", { day: date(end.day, format) }));
  return (
    <Body>
      <In>
        <Label>{t("year.streaks.kicker")}</Label>
      </In>
      <In d={0.2} className="mt-[4cqw]">
        <p className="text-[28cqw] font-bold leading-[0.75] tracking-tighter">
          <CountUp value={hero.wins} duration={2} />
        </p>
        <p className="mt-[2cqw] text-[7cqw] italic leading-none">{t("year.streaks.title", { year: s.year })}</p>
        <Who p={hero.player} className="mt-[3cqw] block text-[max(18px,5.4cqw)] leading-tight" />
        <Label className="mt-[1cqw]">
          {pools[hero.pool]}
          {hero.active && <span className="ml-[2cqw] rounded-full bg-white px-[2cqw] py-[0.4cqw] text-red-700">{t("year.streaks.active")}</span>}
        </Label>
      </In>
      {/* One W per win, popping in, and the L that ended it */}
      <div className="mt-[3cqw] flex flex-wrap gap-[1cqw]" aria-hidden="true">
        {Array.from({ length: hero.wins }, (_, i) => (
          <motion.span key={i} className="inline-flex size-[5.6cqw] items-center justify-center rounded-full bg-white font-mono text-[3cqw] font-bold text-red-700" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.8 + i * 0.06 }}>
            W
          </motion.span>
        ))}
        {hero.endedBy && (
          <motion.span className="inline-flex size-[5.6cqw] items-center justify-center rounded-full border-2 border-white font-mono text-[3cqw] font-bold" initial={{ scale: 0 }} animate={{ scale: [0, 1.4, 1] }} transition={{ duration: 0.5, delay: 0.9 + hero.wins * 0.06 }}>
            L
          </motion.span>
        )}
      </div>
      {hero.endedBy && (
        <In d={1.2 + hero.wins * 0.06} className="mt-[2cqw]">
          <p className={`${TEXT} font-semibold`}>{ended(hero.endedBy, "dayMonthLong")}</p>
          <p className="text-[max(14px,3.8cqw)] leading-snug">
            <span className="font-mono font-semibold">{hero.endedBy.score}</span> · {hero.endedBy.event}
          </p>
        </In>
      )}
      <div className="mt-auto pt-[3cqw]">
        <In d={2.2}>
          <Label>{t("year.streaks.others")}</Label>
        </In>
        {s.streaks.slice(1, 4).map((x, i) => (
          <Row key={`${x.player.id}-${x.pool}`} d={2.3 + i * 0.1} value={x.wins} className={i >= 2 ? TALL_ONLY : ""} sub={x.endedBy && ended(x.endedBy, "dayMonth")}>
            <span className="mr-[2cqw] font-mono text-[0.85em] font-semibold">{poolCodes[x.pool]}</span>
            <Who p={x.player} />
            {x.active && <span className="ml-[2cqw] whitespace-nowrap rounded-full bg-white px-[1.6cqw] font-mono text-[0.75em] font-semibold uppercase text-red-700">{t("year.streaks.active")}</span>}
          </Row>
        ))}
        <In d={2.7} className={TALL_ONLY}>
          <p className="border-t-2 border-white/40 pt-[2cqw] text-[max(14px,3.8cqw)] leading-snug">{t("year.streaks.note")}</p>
        </In>
      </div>
    </Body>
  );
}

function Pairs({ s }: { s: YearStory }) {
  const { t, pools } = useI18n();
  return (
    <>
      {/* Two rings, overlapping, at the top right (above the pairs) */}
      <div className="pointer-events-none absolute -right-[20cqw] top-[10%] flex" aria-hidden="true">
        <motion.div className="size-[60cqw] rounded-full border-[3cqw] border-white/15" initial={{ x: 60 }} animate={{ x: 0 }} transition={{ duration: 1.2, ease: EASE }} />
        <motion.div className="-ml-[25cqw] size-[60cqw] rounded-full border-[3cqw] border-amber-300/30" initial={{ x: -60 }} animate={{ x: 0 }} transition={{ duration: 1.2, ease: EASE }} />
      </div>
      <Body>
        <In>
          <Label>{t("year.pairs.kicker")}</Label>
          <h2 className="mt-[2cqw] text-[12cqw] font-bold leading-[0.95]">{t("year.pairs.title")}</h2>
        </In>
        <div className="mt-auto flex flex-col gap-[5cqw]">
          {s.pairs.map((x, i) => {
            const best = x.list[0];
            return (
              <In key={x.pool} d={0.4 + i * 0.35}>
                <Label className="text-amber-200">{pools[x.pool]}</Label>
                <div className="mt-[1cqw] flex items-end justify-between gap-3">
                  <p className="min-w-0 text-[max(17px,5.4cqw)] font-semibold leading-tight">
                    {best.players[0].name}
                    <span className="font-normal italic"> & </span>
                    {best.players[1].name}
                  </p>
                  <p className="shrink-0 font-mono text-[9cqw] font-bold leading-none tabular-nums">{t("year.pairs.record", { wins: best.wins, losses: best.losses })}</p>
                </div>
                <p className="text-[max(14px,4cqw)]">{[...new Set(best.players.map((p) => p.club))].join(" / ")}</p>
              </In>
            );
          })}
        </div>
      </Body>
    </>
  );
}

function Rivalry({ s }: { s: YearStory }) {
  const { t, plural } = useI18n();
  const r = s.rivalries.mostSingles[0];
  return (
    <>
      {/* The two sides, split on a slant */}
      <motion.div className="absolute inset-0 bg-blue-700" style={{ clipPath: "polygon(0 0, 100% 0, 100% 42%, 0 58%)" }} initial={{ x: "-100%" }} animate={{ x: 0 }} transition={{ duration: 0.8, ease: EASE }} aria-hidden="true" />
      <motion.div className="absolute inset-0 bg-red-700" style={{ clipPath: "polygon(0 58%, 100% 42%, 100% 100%, 0 100%)" }} initial={{ x: "100%" }} animate={{ x: 0 }} transition={{ duration: 0.8, ease: EASE }} aria-hidden="true" />
      <Body>
        <In>
          <Label>{t("year.rivalries.kicker")}</Label>
        </In>
        <In d={0.4} className="mt-[6cqw]">
          <p className="text-[10cqw] font-bold leading-[0.95]">{r.players[0].name}</p>
          <p className={TEXT}>{r.players[0].club}</p>
          <p className="mt-[2cqw] font-mono text-[22cqw] font-bold leading-none tabular-nums">{r.wins[0]}</p>
        </In>
        <motion.div className="absolute left-1/2 top-1/2 z-20 flex size-[20cqw] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[8cqw] font-bold italic text-black shadow-2xl" initial={{ scale: 0, rotate: -180 }} animate={{ scale: 1, rotate: -8 }} transition={{ type: "spring", stiffness: 200, damping: 12, delay: 0.9 }}>
          vs
        </motion.div>
        <In d={0.7} className="mt-auto text-right">
          <p className="font-mono text-[22cqw] font-bold leading-none tabular-nums">{r.wins[1]}</p>
          <p className="mt-[2cqw] text-[10cqw] font-bold leading-[0.95]">{r.players[1].name}</p>
          <p className={TEXT}>{r.players[1].club}</p>
        </In>
        <In d={1.3} className="mt-[4cqw]">
          <SplitBar chance={r.wins[0] / r.meetings} className="!h-2.5" />
          <p className="mt-[1.5cqw] flex justify-between font-mono text-[max(13px,3.8cqw)] font-semibold">
            <span>{plural("year.rivalries.meetings", r.meetings)}</span>
            <span>{t("year.rivalries.points", { a: r.points[0], b: r.points[1] })}</span>
          </p>
        </In>
      </Body>
    </>
  );
}

/** The players who met most often, in every discipline: the head-to-head of each, the most meetings first */
function MetMost({ s }: { s: YearStory }) {
  const { t } = useI18n();
  const [hero, ...rest] = s.rivalries.most;
  const pair = (r: Rivalry) => (
    <>
      <span className="font-semibold">{r.players[0].name}</span> <span className="whitespace-nowrap font-mono font-semibold">{r.wins[0]}–{r.wins[1]}</span> <span className="font-semibold">{r.players[1].name}</span>
    </>
  );
  return (
    <Body>
      <In>
        <Label>{t("year.metMost.kicker")}</Label>
        <h2 className="mt-[2cqw] text-[11cqw] font-bold leading-[0.95]">{t("year.metMost.title")}</h2>
      </In>
      <In d={0.4} className="mt-[6cqw]">
        <p className="flex items-baseline gap-[3cqw]">
          <span className="text-[30cqw] font-bold leading-[0.8] tabular-nums">
            <CountUp value={hero.meetings} duration={1.4} />
          </span>
          <span className="text-[max(18px,6cqw)] italic">{t("year.metMost.meetings")}</span>
        </p>
        <p className={`mt-[3cqw] text-[max(18px,5.6cqw)] leading-tight`}>{pair(hero)}</p>
      </In>
      <div className="mt-auto pt-[4cqw]">
        {rest.slice(0, 4).map((r, i) => (
          <Row key={r.players.map((p) => p.id).join("-")} d={1 + i * 0.1} value={r.meetings}>
            {pair(r)}
          </Row>
        ))}
        <In d={1.5}>
          <p className="border-t-2 border-white/40 pt-[2cqw] text-[max(14px,3.8cqw)] leading-snug">{t("year.metMost.note")}</p>
        </In>
      </div>
    </Body>
  );
}

function Upsets({ s }: { s: YearStory }) {
  const { t, pct } = useI18n();
  const u = s.upsets[0];
  return (
    <Body>
      <In>
        <Label>{t("year.upsets.kicker")}</Label>
      </In>
      <motion.p className="mt-[4cqw] font-bold leading-[0.8] tracking-tighter text-[36cqw]" initial={{ scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1, x: [0, -6, 6, -4, 4, 0] }} transition={{ duration: 0.7, ease: EASE, delay: 0.4, x: { delay: 1.1, duration: 0.5 } }}>
        {pct(u.chance, 1)}
      </motion.p>
      <In d={0.6}>
        <p className="text-[max(16px,5cqw)] italic">{t("year.upsets.chance")}</p>
      </In>
      {/* Hazard tape across, edge to edge, between the chance and who it was: nothing written on it */}
      <motion.div className="-mx-[12cqw] my-[5cqw] h-[5cqw] shrink-0 -rotate-2 bg-[repeating-linear-gradient(45deg,#000_0_4cqw,transparent_4cqw_8cqw)]" initial={{ x: "-110%" }} animate={{ x: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 0.9 }} aria-hidden="true" />
      <In d={1.2}>
        <p className="text-[max(18px,6.2cqw)] font-bold leading-tight">{u.winners.map((p) => `${p.name} (${p.rating})`).join(" & ")}</p>
        <p className="text-[max(16px,5cqw)] italic leading-tight">{t("year.upsets.beat")}</p>
        <p className="text-[max(18px,6.2cqw)] font-bold leading-tight">{u.losers.map((p) => `${p.name} (${p.rating})`).join(" & ")}</p>
        <p className="mt-[2cqw] font-mono text-[max(15px,4.6cqw)] font-semibold">{u.score}</p>
        <p className={TEXT}>{u.event}</p>
      </In>
      <div className="mt-auto">
        <In d={1.8}>
          <Label>{t("year.upsets.others")}</Label>
        </In>
        {s.upsets.slice(1, 3).map((x, i) => (
          <Row key={`${x.day}-${i}`} d={1.9 + i * 0.1} value={pct(x.chance, 1)} className={i >= 1 ? TALL_ONLY : ""}>
            <span className="font-semibold">{x.winners.map((p) => p.name).join(" & ")}</span> <span className="italic">{t("year.upsets.beat")}</span> <span className="font-semibold">{x.losers.map((p) => p.name).join(" & ")}</span>
          </Row>
        ))}
      </div>
    </Body>
  );
}

/** "1 in 2,000" as a field of that many dots, one of them lit */
function OneIn({ n }: { n: number }) {
  const cols = 50;
  const rows = Math.ceil(n / cols);
  const lit = Math.floor(n * 0.62);
  const [cx, cy] = [(lit % cols) + 0.5, Math.floor(lit / cols) + 0.5];
  return (
    <svg viewBox={`0 0 ${cols} ${rows}`} className="h-full max-h-[80cqw] w-full" preserveAspectRatio="xMinYMid meet" aria-hidden="true">
      <defs>
        <pattern id="dot" width="1" height="1" patternUnits="userSpaceOnUse">
          <circle cx="0.5" cy="0.5" r="0.24" fill="#94a3b8" />
        </pattern>
      </defs>
      <motion.rect width={cols} height={rows} fill="url(#dot)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2, delay: 0.4 }} />
      {/* The one: a dot several times the others', ringed in white, with a halo that stays and a ripple that repeats */}
      <motion.g style={{ transformOrigin: `${cx}px ${cy}px` }} initial={{ scale: 0 }} animate={{ scale: [0, 1.6, 1] }} transition={{ duration: 0.9, delay: 1.6 }}>
        <circle cx={cx} cy={cy} r={3.2} fill={ACCENT} fillOpacity={0.22} stroke={ACCENT} strokeWidth={0.3} />
        <circle cx={cx} cy={cy} r={1.1} fill={ACCENT} stroke="white" strokeWidth={0.35} />
      </motion.g>
      <motion.circle cx={cx} cy={cy} r={1.1} fill="none" stroke={ACCENT} strokeWidth={0.3} initial={{ scale: 1, opacity: 0 }} animate={{ scale: [1, 6], opacity: [1, 0] }} transition={{ duration: 1.8, delay: 2.4, repeat: Infinity }} style={{ transformOrigin: `${cx}px ${cy}px` }} />
    </svg>
  );
}

function Hardest({ s }: { s: YearStory }) {
  const { t, num, pools } = useI18n();
  const h = s.hardest[0];
  const oneIn = (chance: number) => (chance < 0.0005 ? t("year.hardest.underOneIn", { n: num(2000) }) : t("year.hardest.oneIn", { n: num(Math.round(1 / chance)) }));
  return (
    <Body>
      <In>
        <Label>{t("year.hardest.kicker")}</Label>
        <p className={`mt-[3cqw] ${TEXT}`}>{t("year.hardest.lead")}</p>
      </In>
      <In d={0.3} className="mt-[3cqw]">
        <p className="text-[14cqw] font-bold leading-[0.9] text-orange-400">{oneIn(h.chance)}</p>
      </In>
      {/* The field takes the height that's left (less on a short screen), never pushing the list off */}
      <div className="mt-[4cqw] min-h-[10cqw] flex-1">
        <OneIn n={2000} />
      </div>
      <In d={2} className="mt-[4cqw]">
        <p className="text-[max(18px,6.2cqw)] font-bold leading-tight">{h.players.map((p) => p.name).join(" & ")}</p>
        <p className={TEXT}>
          {h.tournament} · {h.className} {pools[h.pool].toLowerCase()}
        </p>
      </In>
      <div className="mt-[3cqw]">
        <In d={2.4}>
          <Label className="text-orange-300">{t("year.hardest.others")}</Label>
        </In>
        {s.hardest.slice(1, 3).map((x, i) => (
          <Row key={i} d={2.5 + i * 0.1} value={oneIn(x.chance)}>
            <span className="font-semibold">{x.players.map((p) => p.name).join(" & ")}</span>
          </Row>
        ))}
        <In d={2.8}>
          <p className="border-t-2 border-white/40 pt-[2cqw] text-[max(14px,3.8cqw)] leading-snug">{t("year.hardest.note")}</p>
        </In>
      </div>
    </Body>
  );
}

/** A four-leaf clover, slowly turning, in the top corner */
const Clover = () => (
  <motion.svg viewBox="0 0 100 100" className="absolute -right-[22cqw] -top-[10cqw] w-[60cqw] fill-amber-300/10" animate={{ rotate: 360 }} transition={{ duration: 60, repeat: Infinity, ease: "linear" }} aria-hidden="true">
    {[0, 90, 180, 270].map((angle) => (
      <path key={angle} transform={`rotate(${angle} 50 50)`} d="M50 50 C 30 45, 22 20, 38 14 C 46 11, 50 20, 50 26 C 50 20, 54 11, 62 14 C 78 20, 70 45, 50 50 Z" />
    ))}
  </motion.svg>
);

/** Who drew it, and where: the players, then the tournament and event */
function DrawWho({ draw, big = false }: { draw: Draw; big?: boolean }) {
  return (
    <>
      <p className={`${big ? "text-[max(17px,5.4cqw)]" : "text-[max(15px,4.6cqw)]"} font-semibold leading-tight`}>{draw.players.map((p) => p.name).join(" & ")}</p>
      <p className={TEXT}>
        {drawWhere(draw)}
      </p>
    </>
  );
}

/** Where a draw was: the tournament and the event */
const drawWhere = (draw: Draw) => `${withoutClass(draw.tournament)} · ${draw.event}`;

/** The year's three luckiest and three toughest draws */
function LuckDraws({ s }: { s: YearStory }) {
  const { t, signed } = useI18n();
  const lists = [
    ["luckiestDraw", s.luck.luckiest, "text-amber-300"],
    ["unluckiestDraw", s.luck.unluckiest, "text-rose-300"],
  ] as const;
  return (
    <>
      <Clover />
      <Body>
        <In>
          <Label>{t("year.luck.kicker")}</Label>
        </In>
        <div className="mt-[4cqw] flex flex-col gap-[5cqw]">
          {lists.map(([key, list, color], g) => (
            <div key={key}>
              <In d={0.3 + g * 0.6}>
                <Label className={`mb-[1cqw] ${color}`}>{t(`year.luck.${key}`)}</Label>
              </In>
              {/* The first's figure big, in the section's colour */}
              {list.slice(0, 3).map((x, i) => (
                <Row key={i} d={0.4 + g * 0.6 + i * 0.1} value={i === 0 ? <span className={`text-[8cqw] leading-none ${color}`}>{signed(x.luck)}</span> : signed(x.luck)} sub={drawWhere(x)}>
                  <span className="font-semibold">{x.players.map((p) => p.name).join(" & ")}</span>
                </Row>
              ))}
            </div>
          ))}
        </div>
        <In d={1.6} className={`mt-auto ${TALL_ONLY}`}>
          <p className="border-t-2 border-white/40 pt-[2cqw] text-[max(14px,3.8cqw)] leading-snug">{t("year.luck.explain")}</p>
        </In>
      </Body>
    </>
  );
}

/** The unluckiest draws that still won the event */
function LuckBeat({ s }: { s: YearStory }) {
  const { t, num, signed } = useI18n();
  const [hero, ...rest] = s.luck.beat;
  return (
    <>
      <Clover />
      <Body>
        <In>
          <Label>{t("year.luck.beatKicker")}</Label>
          <h2 className="mt-[2cqw] text-[10cqw] font-bold leading-[0.95]">{t("year.luck.beatTitle")}</h2>
        </In>
        <In d={0.4} className="mt-[6cqw]">
          <p className="text-[18cqw] font-bold leading-[0.85] text-rose-300 tabular-nums">{signed(hero.luck)}</p>
          <p className={`mt-[1cqw] ${TEXT} italic`}>{t("year.luck.beatText", { value: num(hero.luck, 2) })}</p>
          <div className="mt-[3cqw]">
            <DrawWho draw={hero} big />
          </div>
        </In>
        <div className="mt-auto pt-[4cqw]">
          <In d={1}>
            <Label className="text-amber-300">{t("year.luck.beatOthers")}</Label>
          </In>
          {rest.slice(0, 3).map((x, i) => (
            <Row key={i} d={1.1 + i * 0.1} value={signed(x.luck)} className={i >= 2 ? TALL_ONLY : ""} sub={drawWhere(x)}>
              <span className="font-semibold">{x.players.map((p) => p.name).join(" & ")}</span>
            </Row>
          ))}
          <In d={1.5}>
            <p className="border-t-2 border-white/40 pt-[2cqw] text-[max(14px,3.8cqw)] leading-snug">{t("year.luck.beatNote")}</p>
          </In>
        </div>
      </Body>
    </>
  );
}

/** The luck of the whole year: the luckiest and unluckiest, all draws added up */
function LuckYear({ s }: { s: YearStory }) {
  const { t, num, signed } = useI18n();
  const lists = [
    ["luckiestYear", s.luck.luckiestYear, "text-amber-300"],
    ["unluckiestYear", s.luck.unluckiestYear, "text-rose-300"],
  ] as const;
  return (
    <>
      <Clover />
      <Body>
        <In>
          <Label>{t("year.luck.yearKicker")}</Label>
        </In>
        <div className="mt-[4cqw] flex flex-col gap-[6cqw]">
          {lists.map(([key, list, color], g) => (
            <div key={key}>
              <In d={0.3 + g * 0.5}>
                <Label className={color}>{t(`year.luck.${key}`)}</Label>
                <div className="mt-[1cqw] flex items-baseline justify-between gap-3">
                  <Who p={list[0].player} className="min-w-0 text-[max(18px,5.6cqw)] leading-tight" />
                  <span className={`shrink-0 font-mono text-[9cqw] font-bold ${color}`}>{signed(list[0].luck)}</span>
                </div>
              </In>
              <div className="mt-[1cqw]">
                {list.slice(1, 3).map((x, i) => (
                  <Row key={x.player.id} d={0.5 + g * 0.5 + i * 0.1} value={signed(x.luck)}>
                    <Who p={x.player} />
                  </Row>
                ))}
              </div>
            </div>
          ))}
        </div>
        <In d={1.6} className="mt-auto">
          <p className="pt-[3cqw] text-[max(14px,3.8cqw)] leading-snug">{t("year.luck.yearNote")}</p>
          <p className={`mt-[2cqw] border-t-2 border-white/40 pt-[3cqw] ${TEXT} italic`}>{t("year.luck.favourites", { won: num(s.favourites.won), events: num(s.favourites.events), expected: num(s.favourites.expected) })}</p>
        </In>
      </Body>
    </>
  );
}

/** The tournaments' slides: a front page, a masthead (the year, or `title` in italics) and then the headlines */
function FrontPage({ s, children, note, title }: { s: YearStory; children: ReactNode; note?: ReactNode; title?: string }) {
  const { t } = useI18n();
  return (
    <Body>
      <In className="border-b-4 border-double border-black pb-[2cqw] text-center">
        <Label>{title ? `${t("year.tournaments.kicker")} ${s.year}` : t("year.tournaments.kicker")}</Label>
        <p className={`mt-[1cqw] text-[10cqw] font-bold leading-none tracking-tight ${title ? "italic" : ""}`}>{title ?? s.year}</p>
      </In>
      <div className="mt-[4cqw] flex flex-col gap-[4cqw]">{children}</div>
      {note && (
        <In d={1.6} className="mt-auto">
          <p className="pt-[2cqw] text-[max(14px,3.8cqw)] leading-snug">{note}</p>
        </In>
      )}
    </Body>
  );
}

/** A headline on the front page and its list; rows from `short` on are left out on a short frame */
function Headline({ title, rows, d, short = 3 }: { title: string; rows: { key: string; name: ReactNode; sub?: ReactNode; value: ReactNode }[]; d: number; short?: number }) {
  return (
    <div>
      <In d={d}>
        <Label className="text-[#9a3412]">{title}</Label>
      </In>
      <div className="mt-[1cqw]">
        {rows.map((row, j) => (
          <Row key={row.key} d={d + 0.1 + j * 0.08} value={row.value} className={j >= short ? TALL_ONLY : ""} sub={row.sub}>
            <span className="mr-[2cqw] font-mono text-[0.85em] font-semibold">{j + 1}.</span>
            <span className="font-semibold">{row.name}</span>
          </Row>
        ))}
      </div>
    </div>
  );
}

/** A row of choices as small round chips, the picked one filled */
function Chips<T extends string>({ options, picked, onPick, label, d }: { options: { value: T; label: string }[]; picked: T; onPick: (value: T) => void; label: string; d: number }) {
  return (
    <In d={d} className="flex flex-wrap gap-[1.4cqw]">
      <span className="sr-only">{label}</span>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onPick(o.value)}
          aria-pressed={o.value === picked}
          className={`min-w-[9cqw] rounded-full border-2 border-black px-[2.4cqw] py-[0.8cqw] font-mono text-[max(13px,3.6cqw)] font-semibold transition-colors cursor-pointer ${o.value === picked ? "bg-black text-[#f5efe1]" : "hover:bg-black/10"}`}
        >
          {o.label}
        </button>
      ))}
    </In>
  );
}

/**
 * The strongest fields, a group (Elite, the senior classes, U19, local tournaments) and a discipline at a time: a tap
 * on the chips shows that top 4 (3 on a short frame), with the class each was played in.
 */
function Fields({ s }: { s: YearStory }) {
  const { t, num, pools, poolCodes } = useI18n();
  const groups = s.fields;
  const [picked, setPicked] = useState(groups[0]?.key ?? "");
  const [pool, setPool] = useState<Pool>("men");
  const field = groups.find((f) => f.key === picked) ?? groups[0];
  if (!field) return null;
  /** The group's key in the messages: "E" → "e", "U19" → "u19" */
  const key = field.key.toLowerCase() as "e" | "x" | "a" | "b" | "c" | "d" | "u19" | "local";
  const list = field[pool];
  const doubles = pool !== "men" && pool !== "women";
  return (
    <FrontPage s={s} note={t("year.tournaments.fieldsNote")}>
      <div className="flex flex-col gap-[2cqw]">
        <In d={0.2}>
          <Label className="text-[#9a3412]">{t("year.tournaments.strongest")}</Label>
        </In>
        <Chips label={t("year.tournaments.strongest")} d={0.3} picked={field.key} onPick={setPicked} options={groups.map((f) => ({ value: f.key, label: t(`year.tournaments.groups.${f.key.toLowerCase() as typeof key}`) }))} />
        <Chips label={pools[pool]} d={0.4} picked={pool} onPick={setPool} options={(Object.keys(poolCodes) as Pool[]).map((p) => ({ value: p, label: poolCodes[p] }))} />
        <In d={0.5} key={`text-${field.key}-${pool}`}>
          <p className="text-[max(14px,3.8cqw)] leading-snug">
            <span className="font-semibold">{pools[pool]}</span> · <span className="italic">{t(`year.tournaments.groupText.${key}`)}</span>
          </p>
        </In>
      </div>
      <div key={`${field.key}-${pool}`}>
        {list.length ? (
          list.slice(0, 4).map((x, j) => (
            <Row key={`${x.tournament}-${x.className}`} d={0.6 + j * 0.08} value={num(x.rating)} className={j >= 3 ? TALL_ONLY : ""} sub={`${x.className} · ${t(doubles ? "year.tournaments.pairs" : "year.tournaments.players", { count: num(x.entries) })}`}>
              <span className="mr-[2cqw] font-mono text-[0.85em] font-semibold">{j + 1}.</span>
              <span className="font-semibold">{x.tournament}</span>
            </Row>
          ))
        ) : (
          <In d={0.6}>
            <p className={`border-t-2 border-current/25 pt-[2cqw] ${TEXT} italic`}>{t("year.tournaments.none")}</p>
          </In>
        )}
      </div>
    </FrontPage>
  );
}

/** The biggest tournaments: the most players, top 5 */
function Biggest({ s }: { s: YearStory }) {
  const { t, num } = useI18n();
  return (
    <FrontPage s={s}>
      <Headline
        title={t("year.tournaments.biggest")}
        d={0.3}
        short={5}
        rows={s.tournaments.biggest.slice(0, 5).map((x) => ({ key: x.name, name: x.name, sub: t("year.tournaments.matches", { count: num(x.matches) }), value: t("year.tournaments.players", { count: num(x.players) }) }))}
      />
    </FrontPage>
  );
}

/** The most dramatic tournaments: the most upsets and the most three-setters, top 3 (5 on a tall frame) */
function Drama({ s }: { s: YearStory }) {
  const { t, pct } = useI18n();
  return (
    <FrontPage s={s} note={t("year.tournaments.note")} title={t("year.tournaments.upsetsTitle")}>
      <Headline title={t("year.tournaments.upsets")} d={0.3} rows={s.tournaments.upsets.slice(0, 5).map((x) => ({ key: x.name, name: x.name, value: pct(x.share, 1) }))} />
      <Headline title={t("year.tournaments.threeSetters")} d={0.7} rows={s.tournaments.threeSetters.slice(0, 5).map((x) => ({ key: x.name, name: x.name, value: pct(x.share, 1) }))} />
    </FrontPage>
  );
}

/** The regions' shades on the map, by rank: the strongest lightest */
const RANK_SHADES = ["#f0f9ff", "#e0f2fe", "#bae6fd", "#7dd3fc", "#38bdf8", "#0ea5e9", "#0284c7", "#0369a1", "#075985"];

/**
 * The strongest regions on a map of Norway: each region shaded by its rank, its rank on it. A tap on a region (or its
 * number) shows it below: its rating, where it was in January and its year (players, matches, newcomers).
 */
function Regions({ s }: { s: YearStory }) {
  const { t, num } = useI18n();
  const list = s.regions.strongest;
  const [picked, setPicked] = useState(list[0].name);
  const index = Math.max(0, list.findIndex((r) => r.name === picked));
  const region = list[index];
  const moved = region.rankBefore - (index + 1);
  const year = s.regions.performance.find((r) => r.name === region.name);
  return (
    <Body>
      <In>
        <Label>{t("year.regions.kicker")}</Label>
        <h2 className="mt-[2cqw] text-[10cqw] font-bold leading-[0.95]">{t("year.regions.title")}</h2>
      </In>
      {/* The map takes the height that's left, as wide as its shape allows */}
      <In d={0.3} className="mt-[3cqw] min-h-[40cqw] flex-1">
        <NorwayMap
          regions={list.map((r, i) => ({ name: r.name, fill: RANK_SHADES[i] }))}
          picked={region.name}
          onPick={setPicked}
          appear={0.4}
          badge={(r, i, on) => (
            /* Each region's rank, on it */
            <motion.button
              type="button"
              onClick={() => setPicked(r.name)}
              aria-label={`${i + 1}. ${regionKey(r.name)}`}
              className={`flex size-[max(20px,6cqw)] items-center justify-center rounded-full font-mono text-[max(12px,3.4cqw)] font-bold shadow-md cursor-pointer ${on ? "bg-black text-amber-300" : "bg-white text-black"}`}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 16, delay: 1.2 + i * 0.08 }}
            >
              {i + 1}
            </motion.button>
          )}
        />
      </In>
      {/* The region picked */}
      <In d={1} className="mt-[3cqw]">
        <div className="rounded-2xl bg-white px-[4cqw] py-[3cqw] text-black" aria-live="polite">
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 text-[max(17px,5.4cqw)] font-bold leading-tight">
              {index + 1}. {regionKey(region.name)}
              {moved !== 0 && <span className={`ml-[2cqw] font-mono text-[0.8em] ${moved > 0 ? "text-green-700" : "text-red-700"}`}>{moved > 0 ? `▲${moved}` : `▼${-moved}`}</span>}
            </p>
            <p className="shrink-0 font-mono text-[max(17px,5.4cqw)] font-bold tabular-nums">{num(region.rating)}</p>
          </div>
          {region.clubs.length > 0 && <p className="text-[max(14px,3.8cqw)] font-semibold leading-snug">{t("year.regions.clubs", { names: region.clubs.join(", ") })}</p>}
          <p className="text-[max(14px,3.8cqw)] leading-snug">
            {t("year.regions.since", { rank: region.rankBefore })}
            {year && ` · ${t("year.regions.players", { count: num(year.players) })} · ${t("year.regions.matchesEach", { count: num(year.matchesEach, 1) })} · ${t("year.regions.newcomers", { count: num(year.newcomers) })}`}
          </p>
        </div>
      </In>
      <In d={1.3}>
        <p className="mt-[2cqw] text-[max(13px,3.6cqw)] leading-snug">{t("year.regions.note")}</p>
        <p className="mt-[1cqw] text-right font-mono text-[max(11px,3cqw)]">{t("year.regions.credit")}</p>
      </In>
    </Body>
  );
}

/** The busiest clubs: the matches their players played, together */
function ClubsBusiest({ s }: { s: YearStory }) {
  const { t, num, locale } = useI18n();
  const [hero, ...rest] = s.clubs.busiest;
  return (
    <Body>
      <In>
        <Label>{t("year.clubs.kicker")}</Label>
        <h2 className="mt-[2cqw] text-[10cqw] font-bold leading-[0.95]">{t("year.clubs.busiestTitle")}</h2>
      </In>
      <In d={0.3} className="mt-[6cqw]">
        <p className="text-[22cqw] font-bold leading-[0.85] tabular-nums">
          <CountUp value={hero.value} locale={locale} duration={1.6} />
        </p>
        <p className={`mt-[1cqw] ${TEXT} italic`}>{t("year.clubs.busiestUnit")}</p>
        <p className="mt-[2cqw] text-[max(20px,7cqw)] font-bold leading-tight">{hero.name}</p>
      </In>
      <div className="mt-auto pt-[4cqw]">
        {rest.slice(0, 4).map((c, i) => (
          <Row key={c.name} d={0.9 + i * 0.1} value={num(c.value)}>
            <span className="mr-[2cqw] font-mono text-[0.85em] font-semibold">{i + 2}.</span>
            <span className="font-semibold">{c.name}</span>
          </Row>
        ))}
        <In d={1.4}>
          <p className={`border-t-2 border-white/40 pt-[2cqw] ${TEXT}`}>
            {t("year.clubs.mostPlayers", { name: s.clubs.players[0].name, count: num(s.clubs.players[0].value) })} {t("year.clubs.mostNewcomers", { name: s.clubs.newcomers[0].name, count: num(s.clubs.newcomers[0].value) })}
          </p>
        </In>
      </div>
    </Body>
  );
}

/** The clubs whose singles players climbed the most, on average */
function ClubsImproved({ s }: { s: YearStory }) {
  const { t, num } = useI18n();
  const [hero, ...rest] = s.clubs.improved;
  return (
    <Body>
      <In>
        <Label>{t("year.clubs.kicker")}</Label>
        <h2 className="mt-[2cqw] text-[10cqw] font-bold leading-[0.95]">{t("year.clubs.improvedTitle")}</h2>
      </In>
      <In d={0.3} className="mt-[6cqw]">
        <p className="text-[22cqw] font-bold leading-[0.85] text-lime-300 tabular-nums">
          +<CountUp value={hero.value} duration={1.6} />
        </p>
        <p className={`mt-[1cqw] ${TEXT} italic`}>{t("year.clubs.improvedUnit")}</p>
        <p className="mt-[2cqw] text-[max(20px,7cqw)] font-bold leading-tight">{hero.name}</p>
        <p className={TEXT}>{t("year.clubs.players", { count: num(hero.players) })}</p>
      </In>
      <div className="mt-auto pt-[4cqw]">
        {rest.slice(0, 4).map((c, i) => (
          <Row key={c.name} d={0.9 + i * 0.1} value={`+${c.value}`}>
            <span className="mr-[2cqw] font-mono text-[0.85em] font-semibold">{i + 2}.</span>
            <span className="font-semibold">{c.name}</span>
            <span> · {t("year.clubs.players", { count: num(c.players) })}</span>
          </Row>
        ))}
        <In d={1.4}>
          <p className="border-t-2 border-white/40 pt-[2cqw] text-[max(14px,3.8cqw)] leading-snug">{t("year.clubs.improvedNote")}</p>
        </In>
      </div>
    </Body>
  );
}

/** A crown dropping in (left out on a short frame, for the list's room) */
const Crown = () => (
  <motion.svg viewBox="0 0 64 40" className={`w-[20cqw] shrink-0 fill-amber-400 ${TALL_ONLY}`} initial={{ y: -80, rotate: -20, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 120, damping: 9, delay: 0.3 }} aria-hidden="true">
    <path d="M4 36 L0 8 L18 20 L32 0 L46 20 L64 8 L60 36 Z" />
    <rect x="4" y="36" width="56" height="4" rx="1" />
  </motion.svg>
);

/** Each discipline's number one through the year (mixed doubles for men and for women): weeks on top, the lead now */
function NumberOne({ s }: { s: YearStory }) {
  const { t, pools } = useI18n();
  return (
    <>
      {/* Rays turning behind the crown only, fading out before the title and the list */}
      <div className="absolute inset-0 [mask-image:radial-gradient(circle_at_50%_18%,black_0,black_12%,transparent_32%)]" aria-hidden="true">
        <motion.div className="absolute left-1/2 top-[18%] size-[220cqw] -translate-x-1/2 -translate-y-1/2 bg-[repeating-conic-gradient(rgba(251,191,36,0.3)_0deg_8deg,transparent_8deg_20deg)]" animate={{ rotate: 360 }} transition={{ duration: 80, repeat: Infinity, ease: "linear" }} />
      </div>
      <Body>
        <div className="flex flex-col items-center text-center">
          <Crown />
          <In d={0.6} className="mt-[3cqw]">
            <Label className="text-amber-300">{t("year.numberOne.kicker")}</Label>
            <h2 className="mt-[1.5cqw] text-[8cqw] font-bold leading-[0.95] text-amber-300">{t("year.numberOne.title")}</h2>
          </In>
        </div>
        <div className="mt-auto flex flex-col gap-[2.4cqw] pt-[3cqw]">
          {/* Over the numbers on the right: what they are */}
          <In d={0.9}>
            <p className={`${LABEL} text-right`}>{t("year.numberOne.leadHeader")}</p>
          </In>
          {s.numberOne.map((x, i) => {
            const weeks = x.reigns.reduce((sum, r) => sum + r.weeks, 0);
            // The number one now (the lead is now), and who they took over from, if anyone
            const king = x.reigns[x.reigns.length - 1];
            const before = x.reigns[x.reigns.length - 2];
            return (
              <In key={`${x.pool}-${x.gender ?? ""}`} d={1 + i * 0.18} y={16}>
                <div className="flex items-baseline justify-between gap-3">
                  <Label className="text-amber-300">{x.gender ? t(`year.numberOne.mixed.${x.gender}`) : pools[x.pool]}</Label>
                  <span className="shrink-0 font-mono text-[max(12px,3.4cqw)] font-semibold">{t("year.numberOne.weeks", { weeks: king.weeks, count: weeks })}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 text-[max(17px,5.2cqw)] font-semibold leading-tight">{king.player.name}</p>
                  <span className="shrink-0 font-mono text-[max(17px,5.4cqw)] font-bold text-amber-300 tabular-nums">{t("year.numberOne.lead", { lead: x.lead })}</span>
                </div>
                {before && <p className="text-[max(13px,3.6cqw)] italic leading-snug">{t("year.numberOne.took", { weeks: before.weeks, name: before.player.name })}</p>}
                {/* The year's weeks, each reign its share: the earlier ones faint, the number one now's in gold, at the end */}
                <div className="mt-[1cqw] flex h-[1.2cqw] gap-[0.6cqw] overflow-hidden rounded-full bg-white/20">
                  {x.reigns.map((r, j) => (
                    <motion.div
                      key={j}
                      className={`h-full rounded-full ${r === king ? "bg-amber-400" : "bg-white/50"}`}
                      initial={{ width: 0 }}
                      animate={{ width: `${(r.weeks / weeks) * 100}%` }}
                      transition={{ duration: 1.2, ease: EASE, delay: 1.1 + i * 0.18 }}
                    />
                  ))}
                </div>
              </In>
            );
          })}
        </div>
      </Body>
    </>
  );
}

/** A fixed pseudo-random number in [0, 1) from an index, so the server and browser draw the same */
const hash = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Confetti falling and fluttering, each piece its own size, speed, sway and start */
function Confetti({ count = 60 }: { count?: number }) {
  const colors = ["#fde047", "#ffffff", "#000000", "#22d3ee", ACCENT];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const sway = (hash(i, 3) - 0.5) * 24;
        return (
          <motion.span
            key={i}
            className="absolute top-0 block rounded-[1px]"
            style={{ left: `${hash(i, 1) * 100}%`, width: `${1 + hash(i, 2) * 1.4}cqw`, height: `${2 + hash(i, 4) * 2.4}cqw`, background: colors[i % colors.length] }}
            initial={{ y: "-10cqw", x: 0, rotate: 0 }}
            animate={{ y: "210cqw", x: [0, sway, -sway / 2, sway / 3], rotate: (hash(i, 5) > 0.5 ? 1 : -1) * (360 + hash(i, 6) * 540) }}
            transition={{ duration: 3 + hash(i, 7) * 3.5, delay: hash(i, 8) * 4, repeat: Infinity, ease: "linear" }}
          />
        );
      })}
    </div>
  );
}

function Outro({ s, path }: { s: YearStory; path: string }) {
  const { t } = useI18n();
  const title = t("year.name", { year: s.year });
  const { share, copied } = useShare(path, title);
  return (
    <>
      <Confetti />
      <Body className="justify-center text-center">
        <In>
          <h2 className="text-[15cqw] font-bold leading-[0.9]">{t("year.outro.title", { year: s.year })}</h2>
          <p className="mt-[3cqw] text-[max(18px,6cqw)] italic">{t("year.outro.lead", { next: s.year + 1 })}</p>
        </In>
        {/* Your own year: the main thing to do next */}
        <In d={0.5} className="mt-[7cqw]">
          <PersonalPrompt year={s.year} size="large" />
        </In>
        <In d={0.9} className="mt-[6cqw] flex items-center justify-center gap-[5cqw]">
          <button type="button" onClick={share} className="inline-flex items-center gap-2 rounded-full border-2 border-black bg-black/0 px-[6cqw] py-[2.4cqw] text-[max(15px,4.6cqw)] font-semibold transition hover:bg-black hover:text-white active:scale-95 cursor-pointer">
            {copied ? <Check /> : <Share />} {copied ? t("common.share.copied") : t("year.outro.share")}
          </button>
          <Link href={`${path}?s=1`} className={`${TEXT} font-semibold underline decoration-2 underline-offset-4`}>
            {t("year.outro.again")}
          </Link>
          <span role="status" className="sr-only">
            {copied ? t("common.share.copied") : ""}
          </span>
        </In>
      </Body>
    </>
  );
}

// ---------------------------------------------------------------- the order

// Backgrounds shared by the slides of one topic, which flow on from one to the next
const BLUE = "bg-[radial-gradient(circle_at_20%_10%,#2a44b8,#18257a_55%,#0b1140)] text-white";
const GREEN = "bg-[radial-gradient(circle_at_30%_20%,#14532d,#052e16)] text-white";
const OCEAN = "bg-[radial-gradient(circle_at_70%_10%,#075985,#0c4a6e_50%,#082f49)] text-white";

/** The story's slides, in order; `path` is the story's own address (without the language) */
export function yearSlides(s: YearStory, path: string): Slide[] {
  return [
    { key: "intro", className: "bg-black text-white", content: <Intro s={s} /> },
    { key: "numbers", className: "bg-[#f97316] text-black", content: <Numbers s={s} /> },
    { key: "missing", className: "bg-[#334155] text-white", content: <Missing s={s} /> },
    { key: "moments", className: BLUE, content: <Moments s={s} /> },
    { key: "longest", className: BLUE, content: <Longest s={s} part="spring" /> },
    { key: "longest-15", className: BLUE, content: <Longest s={s} part="autumn" /> },
    { key: "busiest", className: "bg-[#00703f] text-white", content: <Busiest s={s} metric="matches" /> },
    { key: "tournaments-played", className: "bg-[#00703f] text-white", content: <Busiest s={s} metric="tournaments" /> },
    { key: "improved-seniors", className: "bg-[#0a0a0a] text-white", content: <Improved s={s} group="seniors" /> },
    { key: "improved-juniors", className: "bg-[#a3e635] text-[#0a1a05]", content: <Improved s={s} group="juniors" /> },
    { key: "newcomers", className: "bg-[radial-gradient(circle_at_80%_0%,#9333ea,#5b21b6_50%,#2e1065)] text-white", content: <Newcomers s={s} /> },
    { key: "streaks", className: "bg-linear-to-br from-[#b91c1c] via-[#c2410c] to-[#b45309] text-white", content: <Streaks s={s} /> },
    { key: "pairs", className: "bg-[#0f5f59] text-white", content: <Pairs s={s} /> },
    { key: "rivalry", className: "bg-black text-white", content: <Rivalry s={s} /> },
    { key: "met-most", className: "bg-linear-to-b from-[#1d4ed8] to-[#b91c1c] text-white", content: <MetMost s={s} /> },
    { key: "upsets", className: "bg-[#facc15] text-black", content: <Upsets s={s} /> },
    { key: "hardest", className: "bg-[#0b1020] text-white", content: <Hardest s={s} /> },
    { key: "luck-draws", className: GREEN, content: <LuckDraws s={s} /> },
    { key: "luck-beat", className: GREEN, content: <LuckBeat s={s} /> },
    { key: "luck-year", className: GREEN, content: <LuckYear s={s} /> },
    { key: "fields", className: "bg-[#f5efe1] text-black", content: <Fields s={s} /> },
    { key: "biggest-tournaments", className: "bg-[#f5efe1] text-black", content: <Biggest s={s} /> },
    { key: "drama", className: "bg-[#f5efe1] text-black", content: <Drama s={s} /> },
    { key: "regions", className: OCEAN, content: <Regions s={s} /> },
    { key: "clubs-busiest", className: OCEAN, content: <ClubsBusiest s={s} /> },
    { key: "clubs-improved", className: OCEAN, content: <ClubsImproved s={s} /> },
    { key: "number-one", className: "bg-[#0a0a0a] text-white", content: <NumberOne s={s} /> },
    { key: "outro", className: "bg-linear-to-b from-[#f97316] to-[#ec4899] text-black", content: <Outro s={s} path={path} /> },
  ];
}

/** The year's story, playing; closing it goes to the front page */
export default function YearInReview({ story, path }: { story: YearStory; path: string }) {
  const { t, href } = useI18n();
  return <Story slides={yearSlides(story, path)} closeHref={href("/")} label={t("year.name", { year: story.year })} />;
}
