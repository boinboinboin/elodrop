"use client";

// The front page's card for the year in review (utils/yearInReview.ts): until it opens, a countdown to the minute it
// does, ticking each second, each digit popping in as it changes; then "open now". Fireworks go off over it, in the
// theme's chart colours: rockets rising and bursting (rays, and glitter that falls), big faint ones behind the whole
// card and sparks twinkling across it (CSS only: the front page doesn't load the motion library). The page is static,
// so the time is the browser's: before it's known (the first paint) the countdown shows dashes, and after the card's
// last day it goes. The card is a night sky (.night-sky in globals.css) in every theme. Below the countdown, the
// tournaments the story still waits for the results of (the pipeline's list, pipeline/site/year-story.mjs), or, once
// there are none, a word from the site's maker; and a nudge to sign up and choose yourself beforehand, so your own year
// is ready (GetReady). Once open: a way to the
// story, and to your own year. The countdown, the fireworks and the list are also the story's page until it opens
// (components/year-in-review/YearGate.tsx).
import { useEffect, useState } from "react";
import { useAccount } from "@/components/account/AccountProvider";
import HomeCard from "@/components/home/HomeCard";
import { ArrowRight } from "@/components/SVG";
import type { YearWaiting } from "@/components/year-in-review/types";
import Link from "@/components/ui/Link";
import StatCard from "@/components/ui/StatCard";
import { BUTTON, ROW } from "@/components/ui/styles";
import { useI18n } from "@/messages/client";
import { PALETTE } from "@/utils/chart";
import { YEAR_REVIEW, yearReviewOpen, yearReviewShown } from "@/utils/yearInReview";

const UNITS = [
  ["days", 86400],
  ["hours", 3600],
  ["minutes", 60],
  ["seconds", 1],
] as const;

/** Rounded, so the server's and the browser's numbers are the same text */
const at = (v: number) => Math.round(v * 100) / 100;
/** A fixed pseudo-random number in [0, 1) from an index, so the server and browser draw the same */
const hash = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

type BurstProps = { x: number; y: number; r: number; color: string; glitter: string; delay: number; rise?: number; faint?: boolean };

/** The bursts beside the countdown: where (in the drawing's units), how big, their colours and when each goes off */
const BURSTS: BurstProps[] = [
  { x: 44, y: 40, r: 28, color: PALETTE[0], glitter: PALETTE[3], delay: 0 },
  { x: 122, y: 70, r: 22, color: PALETTE[3], glitter: PALETTE[1], delay: 0.8 },
  { x: 186, y: 34, r: 30, color: PALETTE[1], glitter: PALETTE[4], delay: 1.5 },
  { x: 254, y: 72, r: 20, color: PALETTE[4], glitter: PALETTE[0], delay: 0.4 },
  { x: 288, y: 28, r: 16, color: PALETTE[2], glitter: PALETTE[5], delay: 2.1 },
  { x: 88, y: 22, r: 14, color: PALETTE[5], glitter: PALETTE[2], delay: 2.6 },
  { x: 226, y: 104, r: 12, color: PALETTE[6], glitter: PALETTE[3], delay: 1.1 },
];

/** A rocket rising to where it bursts, then the burst: long and short rays flying out, glitter on a ring that falls */
function Burst({ x, y, r, color, glitter, delay, rise = 70, faint = false }: BurstProps) {
  const rays = 16;
  const style = { animationDelay: `${delay}s` };
  return (
    <g opacity={faint ? 0.22 : 1}>
      {!faint && <line className="firework-rocket" style={{ ...style, ["--rise" as string]: `${rise}px` }} x1={x} y1={y + 4} x2={x} y2={y + 16} stroke={color} strokeWidth={2} strokeLinecap="round" />}
      <g className="firework-fall" style={style}>
        <g className="firework" style={style} stroke={color} fill={glitter} strokeWidth={faint ? 3 : 2} strokeLinecap="round">
          {Array.from({ length: rays }, (_, i) => {
            const a = (i / rays) * Math.PI * 2;
            const [c, s] = [Math.cos(a), Math.sin(a)];
            const end = i % 2 ? 0.8 : 1;
            return <line key={i} x1={at(x + c * r * 0.45)} y1={at(y + s * r * 0.45)} x2={at(x + c * r * end)} y2={at(y + s * r * end)} />;
          })}
          {Array.from({ length: 10 }, (_, i) => {
            const a = ((i + 0.5) / 10) * Math.PI * 2;
            return <circle key={i} cx={at(x + Math.cos(a) * r * 1.18)} cy={at(y + Math.sin(a) * r * 1.18)} r={faint ? 2.4 : 1.6} stroke="none" />;
          })}
          <circle cx={x} cy={y} r={2.5} stroke="none" fill={color} />
        </g>
      </g>
    </g>
  );
}

/** The time, known only in the browser (null before): ticking each second, until it opens */
export function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      setNow(Date.now());
      if (yearReviewOpen(Date.now())) clearInterval(timer);
    };
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Days, hours, minutes and seconds until it opens (dashes until the time is known), and when that is */
export function Countdown({ now }: { now: number | null }) {
  const { t, plural, dateTime } = useI18n();
  const left = now === null ? null : Math.max(0, Math.floor((Date.parse(YEAR_REVIEW.opens) - now) / 1000));
  return (
    <>
      <p className="text-sm text-gray-600 mb-2">{t("home.yearReview.opensIn")}</p>
      <dl className="grid grid-cols-4 gap-px bg-gray-200 border border-gray-200" aria-live="off">
        {UNITS.map(([unit, seconds], i) => {
          const value = left === null ? null : Math.floor((i === 0 ? left : left % UNITS[i - 1][1]) / seconds);
          const text = value === null ? "–" : String(value).padStart(i === 0 ? 1 : 2, "0");
          return (
            <StatCard key={unit} label={plural(`home.yearReview.units.${unit}`, value ?? 2)}>
              {/* A new key each change, so the digits pop in again */}
              <span key={text} className="countdown-tick font-mono" style={{ color: PALETTE[[0, 3, 1, 4][i]] }}>
                {text}
              </span>
            </StatCard>
          );
        })}
      </dl>
      <p className="text-sm text-gray-600 mt-2">{t("home.yearReview.opens", { when: dateTime(YEAR_REVIEW.opens) })}</p>
    </>
  );
}

/** The bursts beside the countdown */
export const Fireworks = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 310 130" className={`w-full max-w-md shrink-0 overflow-visible ${className}`} aria-hidden="true">
    {BURSTS.map((b) => (
      <Burst key={`${b.x}-${b.y}`} {...b} />
    ))}
  </svg>
);

/** Behind the whole card: a few big faint bursts, and sparks twinkling all over */
export const FireworksBackdrop = () => (
  <>
    {/* The sparks: placed in percentages of the card, each its size in pixels, however wide the card */}
    <svg className="absolute inset-0 size-full" aria-hidden="true">
      {Array.from({ length: 40 }, (_, i) => (
        <circle key={i} className="firework-spark" style={{ animationDelay: `${at(hash(i, 3) * 2)}s` }} cx={`${at(hash(i, 1) * 100)}%`} cy={`${at(hash(i, 2) * 100)}%`} r={at(0.8 + hash(i, 4) * 1.4)} fill={PALETTE[i % 6]} />
      ))}
    </svg>
    {/* Big faint bursts, cut by the card's corners */}
    <svg viewBox="0 0 200 200" className="absolute -right-16 -top-16 w-64" aria-hidden="true">
      <Burst x={100} y={100} r={80} color={PALETTE[1]} glitter={PALETTE[4]} delay={0.6} faint />
    </svg>
    <svg viewBox="0 0 200 200" className="absolute -bottom-20 -left-16 w-56" aria-hidden="true">
      <Burst x={100} y={100} r={80} color={PALETTE[3]} glitter={PALETTE[0]} delay={1.9} faint />
    </svg>
    <svg viewBox="0 0 200 200" className="absolute -bottom-14 right-1/3 hidden w-48 sm:block" aria-hidden="true">
      <Burst x={100} y={100} r={80} color={PALETTE[0]} glitter={PALETTE[2]} delay={2.8} faint />
    </svg>
  </>
);

/** The night sky behind the card: its gradient, then the fireworks */
export const NightSky = () => (
  <>
    <div className="night-sky-bg absolute inset-0" />
    <FireworksBackdrop />
  </>
);

/**
 * What the story still waits for: the year's tournaments without results on the site yet (played or still to be
 * played), each with its days; none left: the maker at work. Nothing without the pipeline's list.
 */
export function Waiting({ waiting }: { waiting: YearWaiting | null }) {
  const { t, date, dateRange } = useI18n();
  if (!waiting) return null;
  if (!waiting.tournaments.length)
    return (
      <div className="mt-6 border-l-4 border-black pl-4">
        <p className="text-xl font-semibold">{t("home.yearReview.patience.title")}</p>
        <p className="text-gray-700 mt-1">{t("home.yearReview.patience.text")}</p>
      </div>
    );
  return (
    <div className="mt-6 max-w-2xl">
      <p className="text-sm text-gray-600 mb-1">{t("home.yearReview.waiting")}</p>
      <ul>
        {waiting.tournaments.map((x) => (
          <li key={`${x.name}-${x.endDate}`} className={`${ROW} flex items-baseline justify-between gap-3 py-1.5`}>
            <span className="min-w-0">{x.name}</span>
            <span className="shrink-0 text-sm text-gray-600 tabular-nums">{x.startDate ? dateRange(x.startDate, x.endDate) : date(x.endDate)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Before it opens: a nudge to have an account and "This is me" ready, so one's own year is there the moment it opens
 * (the account page leads back to it after: ?next=). Known in the browser only; nothing where the site has no accounts.
 */
export function GetReady() {
  const { t } = useI18n();
  const { status, profile } = useAccount();
  if (status === "off" || status === "loading") return null;
  const state = status !== "ready" ? "signIn" : profile?.player_id == null ? "choose" : "ready";
  return (
    <div className="mt-6 flex flex-col gap-3 border-t border-gray-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="min-w-0 text-gray-700">{t(`home.yearReview.ready.${state}`, { year: YEAR_REVIEW.year })}</p>
      {state !== "ready" && (
        <Link href={`/account?next=${encodeURIComponent(`/year/${YEAR_REVIEW.year}/me`)}`} className={`${BUTTON} shrink-0 self-start sm:self-center inline-flex items-center gap-2 px-4 py-2 font-semibold`}>
          {t(`home.yearReview.ready.${state}Button`)} <ArrowRight />
        </Link>
      )}
    </div>
  );
}

export default function YearReviewCard({ waiting }: { waiting: YearWaiting | null }) {
  const { t } = useI18n();
  const now = useNow();
  if (now !== null && !yearReviewShown(now)) return null;
  const open = now !== null && yearReviewOpen(now);
  const name = t("year.name", { year: YEAR_REVIEW.year });
  return (
    <HomeCard href={`/year/${YEAR_REVIEW.year}`} title={name} description={t("home.yearReview.description")} link={t("home.yearReview.link", { name })} colors={[PALETTE[0], PALETTE[3], PALETTE[1], PALETTE[4]]} backdrop={<NightSky />} className="night-sky">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          {open ? (
            <>
              <p className="text-4xl font-semibold">{t("home.yearReview.open")}</p>
              <Link href={`/year/${YEAR_REVIEW.year}/me`} className={`${BUTTON} mt-4 inline-flex items-center gap-2 px-4 py-2 font-semibold`}>
                {t("home.yearReview.mine", { year: YEAR_REVIEW.year })} <ArrowRight />
              </Link>
            </>
          ) : (
            <Countdown now={now} />
          )}
        </div>
        <Fireworks className="sm:w-96" />
      </div>
      {!open && (
        <>
          <Waiting waiting={waiting} />
          <GetReady />
        </>
      )}
    </HomeCard>
  );
}
