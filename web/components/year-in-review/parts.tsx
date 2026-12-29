"use client";

// The year in review's building blocks, shared by the public story (Slides.tsx) and the personal one
// (PersonalSlides.tsx): sizes in container units (cqw) with floors in pixels, text that enters once its slide is shown,
// rows of a list, a rating's line through the year, and the decorations.
import { motion } from "motion/react";
import { type ReactNode, useId } from "react";
import { EASE } from "@/components/ui/Motion";
import { useI18n } from "@/messages/client";
import { ACCENT, MARK } from "@/utils/logo";
import type { StoryPlayer } from "./types";

/**
 * How much a number changed since the year before, as a share of it: "▲ 6 %", "▼ 3 %", "≈" under half a percent;
 * nothing without a year before to compare with (or one at 0)
 */
export function Change({ now, before, className = "" }: { now: number; before: number | null | undefined; className?: string }) {
  const { pct } = useI18n();
  if (!before) return null;
  const change = now / before - 1;
  return <span className={`whitespace-nowrap font-mono font-semibold tabular-nums ${className}`}>{Math.abs(change) < 0.005 ? "≈" : `${change > 0 ? "▲" : "▼"} ${pct(Math.abs(change))}`}</span>;
}

/** Small capitals over a part: a label */
export const LABEL = "font-mono text-[max(12px,3.4cqw)] font-semibold uppercase tracking-[0.14em] leading-tight";
/** Running text */
export const TEXT = "text-[max(15px,4.6cqw)] leading-snug";
/**
 * Left out when the frame is short for its width (a small phone, or the phone-shaped frame on a wide screen): the last
 * rows of a long list, so the rest fits. Shown in a frame over twice as tall as it's wide, as on most phones.
 */
export const TALL_ONLY = "[@container_(min-aspect-ratio:1/2)]:hidden";
/** Left out only on a phone's short screen (with the browser's bars showing): a slide's closing remark, when the rest just fits */
export const NOT_SHORT = "[@container_(min-aspect-ratio:1/2)_and_(max-height:665px)]:hidden";

// Backgrounds shared by the slides of one topic, which flow on from one to the next
export const BLUE = "bg-[radial-gradient(circle_at_20%_10%,#2a44b8,#18257a_55%,#0b1140)] text-white";
export const GREEN = "bg-[radial-gradient(circle_at_30%_20%,#14532d,#052e16)] text-white";
export const OCEAN = "bg-[radial-gradient(circle_at_70%_10%,#075985,#0c4a6e_50%,#082f49)] text-white";
export const PURPLE = "bg-[radial-gradient(circle_at_80%_0%,#9333ea,#5b21b6_50%,#2e1065)] text-white";
/** A Picker's lines on a blue slide: the picked one white */
export const PICKED_BLUE = "border-white bg-white text-[#101a5c]";
export const IDLE_BLUE = "border-white/40 bg-white/10 hover:bg-white/20";
export const STREAK ="bg-linear-to-br from-[#b91c1c] via-[#c2410c] to-[#b45309] text-white";

/** Fades and rises in, `d` seconds after the slide's own entrance */
export function In({ children, d = 0, className = "", y = 28 }: { children: ReactNode; d?: number; className?: string; y?: number }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE, delay: 0.3 + d }}>
      {children}
    </motion.div>
  );
}

/** A slide's content: below the bars, padded */
export const Body = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`relative z-10 flex h-full flex-col px-[7cqw] pt-24 pb-[8cqw] ${className}`}>{children}</div>;

export const Label = ({ children, className = "" }: { children: ReactNode; className?: string }) => <p className={`${LABEL} ${className}`}>{children}</p>;

/** A player's name, the club after it in the normal weight */
export function Who({ p, className = "" }: { p: StoryPlayer; className?: string }) {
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
export function Row({ children, value, d, label, sub, className = "" }: { children: ReactNode; value: ReactNode; d: number; label?: ReactNode; sub?: ReactNode; className?: string }) {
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

/**
 * A Row comparing a number with the year before's: the label above, the change on the left (unless `change` is false:
 * a share's change in percent of itself reads oddly), "before → now" on the right, each as `show` writes it
 */
export function VsRow({ label, now, before, show, d, change = true, sub, className }: { label: ReactNode; now: number; before: number; show: (value: number) => string; d: number; change?: boolean; sub?: ReactNode; className?: string }) {
  return (
    <Row
      d={d}
      label={label}
      sub={sub}
      className={className}
      value={
        <>
          <span className="font-normal opacity-70">{show(before)} →</span> {show(now)}
        </>
      }
    >
      {change && <Change now={now} before={before} />}
    </Row>
  );
}

/** An event's name without the class in brackets */
export const withoutClass = (event: string) => event.replace(/\s*\([^)]*\)$/, "");

/** The logo's line, its two flat ends run far out, so it reaches both edges of the slide (which cuts it) however wide it's drawn */
export const EDGE_TO_EDGE = MARK.line.replace(/^M-1 9/, "M-30 9").replace(/H33$/, "H60");

/**
 * The logo's drop line, edge to edge, drawn across; the cork falls into the dip. On a short screen it gives up height
 * (narrowing to keep its shape), so the rest fits; `className` its height and space
 */
export const DropLine = ({ className }: { className: string }) => (
  <svg viewBox="0 6.5 28.5 20" className={`-mx-[7cqw] min-h-[30cqw] w-[100cqw] max-w-none shrink overflow-visible ${className}`} aria-hidden="true">
    <motion.path d={EDGE_TO_EDGE} fill="none" stroke="white" strokeWidth={1.1} strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.8, ease: EASE, delay: 0.2 }} />
    <motion.path d={MARK.cork} fill={ACCENT} initial={{ y: -40, opacity: 0, rotate: -25 }} animate={{ y: 0, opacity: 1, rotate: 0 }} style={{ transformOrigin: "18px 22px" }} transition={{ type: "spring", stiffness: 150, damping: 10, delay: 1.4 }} />
  </svg>
);

/** A finger tapping, a ring rippling out from it: "tap these" */
export const TapHint = () => (
  <span className="relative inline-flex size-[max(16px,4.6cqw)] shrink-0 items-center justify-center" aria-hidden="true">
    <motion.span className="absolute inset-0 rounded-full border-2 border-current" initial={{ scale: 0.6, opacity: 1 }} animate={{ scale: 1.6, opacity: 0 }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }} />
    <span className="size-[45%] rounded-full bg-current" />
  </span>
);

/**
 * A list to pick from, each line a button as a button looks (a box with an arrow), under a "tap one" hint: the second
 * nudges once, to invite a tap. `left` wraps, `right` doesn't; lines from `short` on are left out on a short frame.
 */
export function Picker({ hint, hintClass = "", items, picked, onPick, d, pickedClass, idleClass, short = 3 }: { hint: string; hintClass?: string; items: { key: string; left: ReactNode; right: ReactNode }[]; picked: number; onPick: (i: number) => void; d: number; pickedClass: string; idleClass: string; short?: number }) {
  return (
    <>
      <In d={d}>
        <p className={`mb-[1.5cqw] flex items-center gap-[2cqw] ${LABEL} ${hintClass}`}>
          <TapHint />
          {hint}
        </p>
      </In>
      <div className="flex flex-col gap-[1cqw]">
        {items.map((x, i) => (
          <In key={x.key} d={d + 0.1 + i * 0.08} y={12} className={i >= short ? TALL_ONLY : ""}>
            <motion.button
              type="button"
              onClick={() => onPick(i)}
              aria-pressed={i === picked}
              animate={i === 1 && picked === 0 ? { x: [0, 8, -4, 0] } : { x: 0 }}
              transition={{ duration: 0.6, delay: d + 1.1 }}
              className={`flex w-full items-center gap-[3cqw] rounded-xl border-2 px-[3cqw] py-[1.4cqw] text-left text-[max(15px,4.4cqw)] leading-tight transition-colors cursor-pointer ${i === picked ? pickedClass : idleClass}`}
            >
              <span className="min-w-0 flex-1">{x.left}</span>
              <span className="shrink-0 font-mono text-[0.85em]">{x.right}</span>
              <span className="shrink-0 text-[1.2em] leading-none" aria-hidden="true">
                ›
              </span>
            </motion.button>
          </In>
        ))}
      </div>
    </>
  );
}

/** The lines of a badminton court, faint, behind the marathoners */
export const Court = () => (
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

/**
 * A player's rating week by week through the year, drawn in from the left: the line as the site's chart has it, the
 * first and last week's ratings at its ends. It stretches to the height it's given (less on a short screen), so the
 * line keeps its width in pixels and the ends are round dots in HTML.
 */
export function RatingCurve({ weeks, color }: { weeks: number[]; color: string }) {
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

/** Stars twinkling, along the slide's edges (none behind the text) */
export function Sparkles({ count = 14 }: { count?: number }) {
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

/** A four-leaf clover, slowly turning, in the top corner */
export const Clover = () => (
  <motion.svg viewBox="0 0 100 100" className="absolute -right-[22cqw] -top-[10cqw] w-[60cqw] fill-amber-300/10" animate={{ rotate: 360 }} transition={{ duration: 60, repeat: Infinity, ease: "linear" }} aria-hidden="true">
    {[0, 90, 180, 270].map((angle) => (
      <path key={angle} transform={`rotate(${angle} 50 50)`} d="M50 50 C 30 45, 22 20, 38 14 C 46 11, 50 20, 50 26 C 50 20, 54 11, 62 14 C 78 20, 70 45, 50 50 Z" />
    ))}
  </motion.svg>
);

/** A row of choices as small round chips, the picked one filled: black on a light slide, white on a dark one (`light`, with the slide's own colour for the picked one's text) */
export function Chips<T extends string>({ options, picked, onPick, label, d, light }: { options: { value: T; label: string }[]; picked: T; onPick: (value: T) => void; label: string; d: number; light?: string }) {
  return (
    <In d={d} className="flex flex-wrap gap-[1.4cqw]">
      <span className="sr-only">{label}</span>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onPick(o.value)}
          aria-pressed={o.value === picked}
          className={`min-w-[9cqw] rounded-full border-2 px-[2.4cqw] py-[0.8cqw] font-mono text-[max(13px,3.6cqw)] font-semibold transition-colors cursor-pointer ${light ? `border-white ${o.value === picked ? `bg-white ${light}` : "hover:bg-white/15"}` : `border-black ${o.value === picked ? "bg-black text-[#f5efe1]" : "hover:bg-black/10"}`}`}
        >
          {o.label}
        </button>
      ))}
    </In>
  );
}

/** A crown dropping in (left out on a short frame, for the list's room) */
export const Crown = () => (
  <motion.svg viewBox="0 0 64 40" className={`w-[20cqw] shrink-0 fill-amber-400 ${TALL_ONLY}`} initial={{ y: -80, rotate: -20, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 120, damping: 9, delay: 0.3 }} aria-hidden="true">
    <path d="M4 36 L0 8 L18 20 L32 0 L46 20 L64 8 L60 36 Z" />
    <rect x="4" y="36" width="56" height="4" rx="1" />
  </motion.svg>
);

/** A fixed pseudo-random number in [0, 1) from an index, so the server and browser draw the same */
export const hash = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Confetti falling and fluttering, each piece its own size, speed, sway and start */
export function Confetti({ count = 60 }: { count?: number }) {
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

/** The story's black screen while it's read (its text pulsing), or, with `after`, why it can't be and what to do */
export function StoryWait({ text, after }: { text: string; after?: ReactNode }) {
  return (
    <div className="fixed-palette fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-black px-6 text-center text-white">
      {after ? (
        <p className={LABEL}>{text}</p>
      ) : (
        <motion.p className={LABEL} animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.6, repeat: Infinity }} role="status">
          {text}
        </motion.p>
      )}
      {after}
    </div>
  );
}

/** A stock chart climbing across the slide, behind the text (the EloStonk slides) */
export const Ticker = () => (
  <svg viewBox="0 0 200 100" className="pointer-events-none absolute inset-x-0 top-[22%] h-[40%] w-full opacity-25" preserveAspectRatio="none" aria-hidden="true">
    <motion.path d="M0 85 L18 78 L30 82 L46 64 L58 70 L74 52 L88 58 L104 40 L118 46 L134 28 L150 34 L166 16 L182 20 L200 4" fill="none" stroke="#4ade80" strokeWidth={2} vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2.2, ease: EASE, delay: 0.2 }} />
  </svg>
);
/** The EloStonk slides' background: a trading screen's dark green */
export const STONK = "bg-[radial-gradient(circle_at_80%_0%,#14532d,#06140c_60%)] text-white";
