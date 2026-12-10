import { useMemo, useState } from "react";
import { AbsoluteFill, Img, Sequence, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Mark } from "./Logo";
import { contributorsAt, contributorsText } from "./contributors";
import { fitSize, textWidth } from "./text";
import { Outro } from "./Outro";
import { TITLE_OUT_SECONDS, TITLE_SECONDS, TitleCard } from "./TitleCard";

const RATING = "Topp 10 i Norge etter Elo-rating";
const U19 = "Topp 10 under 19 år i Norge, Elo-rating fra alle kamper";
/** Each race's title and what it shows: the ranking lists, combined, U19 and clubs */
export const RACES: Record<string, { title: string; subtitle: string }> = {
  men: { title: "Herresingle", subtitle: RATING },
  women: { title: "Damesingle", subtitle: RATING },
  mensDoubles: { title: "Herredouble", subtitle: RATING },
  womensDoubles: { title: "Damedouble", subtitle: RATING },
  "mixedDoubles-men": { title: "Mixdouble – herrer", subtitle: RATING },
  "mixedDoubles-women": { title: "Mixdouble – damer", subtitle: RATING },
  "combined-men": { title: "Samlet – herrer", subtitle: "Topp 10 i Norge, tre disipliner samlet" },
  "combined-women": { title: "Samlet – damer", subtitle: "Topp 10 i Norge, tre disipliner samlet" },
  // U19 from every match: everyone's rankings with the juniors only (the site's "U19 only" switch)
  "u19-men": { title: "Herresingle U19", subtitle: U19 },
  "u19-women": { title: "Damesingle U19", subtitle: U19 },
  "u19-mensDoubles": { title: "Herredouble U19", subtitle: U19 },
  "u19-womensDoubles": { title: "Damedouble U19", subtitle: U19 },
  "u19-mixedDoubles-men": { title: "Mixdouble U19 – herrer", subtitle: U19 },
  "u19-mixedDoubles-women": { title: "Mixdouble U19 – damer", subtitle: U19 },
  "u19-combined-men": { title: "Samlet U19 – herrer", subtitle: "Topp 10 under 19 år, tre disipliner samlet, alle kamper" },
  "u19-combined-women": { title: "Samlet U19 – damer", subtitle: "Topp 10 under 19 år, tre disipliner samlet, alle kamper" },
  "clubs-men": { title: "Klubber – herresingle", subtitle: "Topp 10 klubber etter klubbstyrke" },
  "clubs-women": { title: "Klubber – damesingle", subtitle: "Topp 10 klubber etter klubbstyrke" },
  "clubs-mensDoubles": { title: "Klubber – herredouble", subtitle: "Topp 10 klubber etter klubbstyrke" },
  "clubs-womensDoubles": { title: "Klubber – damedouble", subtitle: "Topp 10 klubber etter klubbstyrke" },
  "clubs-mixedDoubles": { title: "Klubber – mixdouble", subtitle: "Topp 10 klubber etter klubbstyrke" },
  "clubs-combined": { title: "Klubber – samlet", subtitle: "Topp 10 klubber, fem disipliner samlet" },
};

export interface RacePlayer {
  /** A player's id, or a club's number in this race */
  id: number;
  /** The player's or club's name */
  name: string;
  /** Rating (club: strength) at the end of each week, null while not ranked; combined scores in hundredths */
  values: (number | null)[];
  /** The club played for, as periods [firstWeek, club]; a club's own name */
  clubs: [number, string][];
  /** The U19 races: the birth year */
  born?: number | null;
}
export interface RaceData {
  list: string;
  /** The races of export-races.mjs: combined, u19 (the juniors, U19) or clubs; none for the ranking lists */
  group?: "combined" | "u19" | "clubs";
  /** 2: the values are combined scores in hundredths, shown with two decimals */
  decimals?: number;
  /** Each week's last day (Sunday) */
  weeks: string[];
  players: RacePlayer[];
  /** Each week's top 10 ids, best first */
  top: number[][];
  /** Club name -> logo file in public/ */
  logos: Record<string, string>;
  /** A club race of one pool: each club's players or pairs counted (by its id here), as periods [firstWeek, slots] */
  contributors?: Record<string, [number, number[][]][]>;
  /** The names of the players in contributors, by id */
  names?: Record<string, string>;
  /** The combined club race: each club's rank in the five pools; a juniors' combined race: each player's place in their three disciplines (men, women, mensDoubles, womensDoubles, mixedDoubles), as periods [firstWeek, ranks] */
  poolRanks?: Record<string, [number, (number | null)[] | null][]>;
  /** The juniors' doubles races: each player's most common partner in the 12 months up to the week, [[name, matches]], as periods [firstWeek, partners] */
  partners?: Record<string, [number, [string, number][]][]>;
  /** The juniors' combined races: the short names of poolRanks' disciplines (["HS", "HD", "MD"]); the clubs': all five */
  poolLabels?: string[];
}
export type RaceProps = {
  list: string;
  /** The first week shown (a date; the week ending on or after it) */
  from: string;
  /** Video frames per week (30 fps): 5 is a week in about 0.17 s, about 2¾ minutes from autumn 2009 */
  framesPerWeek: number;
  data: RaceData | null;
  /** v2 club races: under each club's name, the players or pairs counted in its strength that week */
  contributors?: boolean;
};

// The site's chart colours (web/app/globals.css), and two more so ten bars can all differ
export const COLORS = ["#3061d8", "#ca5956", "#129495", "#a7951e", "#e761cc", "#008300", "#6250d6", "#e34948", "#b45309", "#334155"];
export const INK = "#111827";
export const MUTED = "#6b7280";
export const GRID = "#e7e5e4";
export const ROWS = 10;
// Weeks either side averaged for the axis, so it glides instead of jumping with each result
const AXIS_SMOOTHING = 12;
// Places and ratings change over this many weeks (11 frames a week: about 0.9 s with the week itself), sampled this often
const SWAP_WEEKS = 1.5;
const SWAP_SAMPLES = 16;
// A rating's gain or loss shows beside it for this many frames (popping in, fading out at the end)
export const DELTA_FRAMES = 50;
export const GAIN = "#15803d"; // the site's green-700 and red-700, for good and bad
export const LOSS = "#b91c1c";

// The ending: the race runs on until every bar has settled, the final standings hold, then fade into the logo
const SETTLE_WEEKS = SWAP_WEEKS + 1;
const HOLD_SECONDS = 5;
export const FADE_SECONDS = 0.8;
const OUTRO_SECONDS = 4.5;

/**
 * The first week shown; the frames of the title card (the race starts as it has faded); and, counted from the race's
 * start, the frames of the race (to the end of settling) and the outro's start; and the whole video's frames
 */
export function timeline(data: RaceData, { from, framesPerWeek }: Pick<RaceProps, "from" | "framesPerWeek">, fps: number) {
  const start = Math.max(0, data.weeks.findIndex((w) => w >= from));
  const intro = Math.round((TITLE_SECONDS + TITLE_OUT_SECONDS) * fps);
  const race = Math.ceil((data.weeks.length - 1 - start + SETTLE_WEEKS) * framesPerWeek);
  const outro = race + Math.round(HOLD_SECONDS * fps);
  return { start, intro, race, outro, total: intro + outro + Math.round((FADE_SECONDS + OUTRO_SECONDS) * fps) };
}

// A value as shown: a rating or strength whole, a combined score with two decimals as on the site (2,35)
const formatter = (decimals: number, fixed: boolean) =>
  new Intl.NumberFormat("nb-NO", { minimumFractionDigits: fixed ? decimals : 0, maximumFractionDigits: decimals });
export const show = (value: number, decimals: number, fixed = true) => formatter(decimals, fixed).format(Math.round(value) / 10 ** decimals || 0);

export const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
export const ease = (f: number) => f * f * (3 - 2 * f);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function useFont() {
  const [handle] = useState(() => delayRender("Loading Redaction"));
  useState(() => {
    const faces = [
      new FontFace("Redaction", `url(${staticFile("fonts/Redaction-Regular.woff2")})`, { weight: "400" }),
      new FontFace("Redaction", `url(${staticFile("fonts/Redaction-Bold.woff2")})`, { weight: "700" }),
      new FontFace("Geist Mono", `url(${staticFile("fonts/GeistMono-latin.woff2")})`, { weight: "100 900" }),
    ];
    Promise.all(faces.map((f) => f.load()))
      .then((loaded) => loaded.forEach((f) => (document.fonts as unknown as Set<FontFace>).add(f)))
      .finally(() => continueRender(handle));
  });
}

/** A club's logo in a white circle, or its initials; `plain`: the logo alone, without the circle (the line races) */
export function ClubLogo({ club, logo, size, plain }: { club: string; logo?: string; size: number; plain?: boolean }) {
  const box = plain
    ? { width: size, height: size, flexShrink: 0 }
    : { width: size, height: size, borderRadius: size / 2, flexShrink: 0, background: "#fff", border: `2px solid ${GRID}` };
  if (logo)
    return (
      <div style={{ ...box, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <Img src={staticFile(logo)} style={{ width: plain ? "100%" : "78%", height: plain ? "100%" : "78%", objectFit: "contain" }} />
      </div>
    );
  const initials = club.replace(/[^\p{L} ]/gu, "").split(" ").filter(Boolean).map((w) => w[0]).join("").slice(0, 3) || "?";
  return (
    <div style={{ ...box, display: "flex", alignItems: "center", justifyContent: "center", color: MUTED, fontSize: size * 0.34, fontWeight: 700 }}>
      {initials.toUpperCase()}
    </div>
  );
}

export function niceStep(range: number) {
  for (const step of [25, 50, 100, 200, 250, 500, 1000]) if (range / step <= 5) return step;
  return 1000;
}

/** The week shown as a date: its month, year and ISO week number */
export function dateOf(d: RaceData, tw: number) {
  const date = new Date(d.weeks[Math.round(tw)] + "T12:00:00Z");
  const month = date.toLocaleDateString("nb-NO", { month: "long", timeZone: "UTC" });
  const year = date.getUTCFullYear();
  // The ISO week number (the week's Thursday decides its year), so the clock visibly moves in quiet weeks too
  const thursday = new Date(date.getTime() - 3 * 86400000);
  const week = 1 + Math.floor((thursday.getTime() - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / (7 * 86400000));
  return { date, month, year, week };
}

/**
 * A race's state at the current frame, shared by the bar races and the line races (LineRace.tsx): the week shown, the
 * axis (the 10th's and the leader's values, smoothed), and the rows on screen with their place, value and colour
 */
export function useRaceCore({ data, from, framesPerWeek }: RaceProps) {
  const { fps } = useVideoConfig();
  const d = data!;
  const last = d.weeks.length - 1;
  const times = timeline(d, { from, framesPerWeek }, fps);
  const start = times.start;
  // The race's own frame: it waits on its first week under the title card
  const frame = Math.max(0, useCurrentFrame() - times.intro);

  // Per week: the 10th's and the leader's rating, smoothed for the axis
  const axis = useMemo(() => {
    // (the junior lists have no one in their first weeks of 2008, before any race starts)
    const value = (id: number | undefined, w: number) => (id === undefined ? 0 : (d.players.find((p) => p.id === id)!.values[w] ?? 0));
    const lo = d.top.map((ids, w) => value(ids[ids.length - 1], w));
    const hi = d.top.map((ids, w) => value(ids[0], w));
    const smooth = (xs: number[]) =>
      xs.map((_, w) => {
        let sum = 0, n = 0;
        for (let i = Math.max(start, w - AXIS_SMOOTHING); i <= Math.min(last, w + AXIS_SMOOTHING); i++) (sum += xs[i]), n++;
        return sum / n;
      });
    return { lo: smooth(lo), hi: smooth(hi) };
  }, [d, start, last]);

  // Colours: players in the top 10 at the same time get different ones where possible (greedy, the
  // longest-staying first, each taking the colour it shares the fewest weeks on screen with)
  const colorOf = useMemo(() => {
    const together = new Map<string, number>();
    const weeksIn = new Map<number, number>();
    for (const ids of d.top.slice(start))
      for (const a of ids) {
        weeksIn.set(a, (weeksIn.get(a) ?? 0) + 1);
        for (const b of ids) if (a < b) together.set(`${a} ${b}`, (together.get(`${a} ${b}`) ?? 0) + 1);
      }
    const overlap = (a: number, b: number) => together.get(a < b ? `${a} ${b}` : `${b} ${a}`) ?? 0;
    const colors = new Map<number, string>();
    for (const id of [...weeksIn.keys()].sort((a, b) => weeksIn.get(b)! - weeksIn.get(a)!)) {
      const clash = COLORS.map((c) => [...colors].reduce((sum, [other, oc]) => sum + (oc === c ? overlap(id, other) : 0), 0));
      colors.set(id, COLORS[clash.indexOf(Math.min(...clash))]);
    }
    return colors;
  }, [d, start]);

  // t runs on past the last week while the bars settle (SETTLE_WEEKS); tw is the week shown
  const t = start + Math.min(frame, times.race) / framesPerWeek;
  const tw = Math.min(last, t);
  const w0 = Math.floor(tw);
  const w1 = Math.min(last, w0 + 1);
  const f = tw - w0;
  const lo = lerp(axis.lo[w0], axis.lo[w1], f);
  const hi = lerp(axis.hi[w0], axis.hi[w1], f);

  const inTop = (w: number, id: number) => d.top[Math.max(start, w)].indexOf(id);
  // Below the top 10: under the last row. No longer ranked at all (aged out of a junior list, or stopped playing):
  // where they last were, to fade out there (present 0) instead of sliding down through the list
  const gone = (w: number, p: RacePlayer) => inTop(w, p.id) < 0 && p.values[w] === null;
  const rankOf = (w: number, p: RacePlayer) => {
    const i = inTop(w, p.id);
    if (i >= 0) return i;
    if (p.values[w] === null)
      for (let back = 1; back <= SWAP_WEEKS + 1; back++) {
        const j = inTop(w - back, p.id);
        if (j >= 0) return j;
      }
    return ROWS + 0.4;
  };
  // A week's value eased into the next, averaged over the last SWAP_WEEKS weeks: places and ratings glide from one
  // week to the next instead of jumping, and come to rest once the last week is reached
  const windowed = (at: (w: number) => number) => {
    let sum = 0;
    for (let k = 0; k <= SWAP_SAMPLES; k++) {
      const tau = clamp(t - (SWAP_WEEKS * k) / SWAP_SAMPLES, start, last);
      const a = Math.floor(tau);
      sum += lerp(at(a), at(Math.min(last, a + 1)), ease(tau - a));
    }
    return sum / (SWAP_SAMPLES + 1);
  };
  // A week without a value: the next week's (coming in), else the last one before it (fading out where they were)
  const valueAt = (p: RacePlayer, w: number) => {
    if (p.values[w] != null || p.values[w + 1] != null) return p.values[w] ?? p.values[w + 1]!;
    for (let back = 1; back <= SWAP_WEEKS + 2; back++) if (p.values[w - back] != null) return p.values[w - back]!;
    return 0;
  };
  // The latest change of rating that started within DELTA_FRAMES: its size and how many frames ago it started. A
  // combined score moves a little every week as the field changes, so only changes of 0,05 or more show there.
  const minChange = (d.decimals ?? 0) > 0 ? 5 : 1;
  const deltaOf = (p: RacePlayer) => {
    for (let a = Math.min(last - 1, Math.floor(t)); a >= start && (t - a) * framesPerWeek <= DELTA_FRAMES; a--) {
      const before = p.values[a], after = p.values[a + 1];
      if (before !== null && after !== null && Math.abs(Math.round(after) - Math.round(before)) >= minChange)
        return { change: Math.round(after) - Math.round(before), age: (t - a) * framesPerWeek };
    }
    return null;
  };
  const rows = d.players
    .map((p) => {
      const pos = windowed((w) => rankOf(w, p));
      const present = windowed((w) => (gone(w, p) ? 0 : 1));
      if (pos >= ROWS || present <= 0) return null;
      const w = f < 0.5 ? w0 : w1;
      const club = [...p.clubs].reverse().find(([from]) => from <= w)?.[1] ?? "";
      return { p, pos, present, value: windowed((w) => valueAt(p, w)), delta: deltaOf(p), club, color: colorOf.get(p.id) ?? COLORS[0] };
    })
    .filter((r) => r !== null)
    .sort((a, b) => b.pos - a.pos);
  return { d, times, start, last, frame, t, tw, w0, w1, f, lo, hi, axis, colorOf, windowed, rankOf, valueAt, rows };
}

export function Race(props: RaceProps) {
  useFont();
  const { width, height, fps } = useVideoConfig();
  const { d, times, start, last, frame, tw, lo, hi, rows } = useRaceCore(props);
  const showContributors = props.contributors && d.contributors;
  // The axis starts below the 10th, so the 10th's bar is about half the leader's
  const axisMin = lo - (hi - lo) * 1.1 - 40;
  const axisMax = hi + (hi - lo) * 0.04 + 10;

  const portrait = height > width;
  const pad = portrait ? 64 : 80;
  const headerH = portrait ? 330 : 250;
  const footerH = portrait ? 260 : 110;
  const chartTop = headerH;
  const chartH = height - headerH - footerH;
  const rowH = chartH / ROWS;
  const barH = rowH * 0.78;
  const rankW = portrait ? 64 : 70;
  const logoSize = barH * 0.92;
  const barLeft = pad + rankW + logoSize + 16;
  const valueW = portrait ? 150 : 150;
  const barMaxW = width - pad - valueW - barLeft;
  const x = (v: number) => clamp(((v - axisMin) / (axisMax - axisMin)) * barMaxW, 0, barMaxW);

  const step = niceStep(axisMax - axisMin);
  const ticks = [];
  for (let v = Math.ceil(axisMin / step) * step; v <= axisMax; v += step) ticks.push(v);

  const { date, month, year, week } = dateOf(d, tw);
  const nameSize = portrait ? barH * 0.34 : barH * 0.4;
  const decimals = d.decimals ?? 0;
  const { title, subtitle } = RACES[d.list];
  // Juniors: everyone under 19 in the season (from July), so the oldest drop out each summer
  const season = date.getUTCMonth() >= 6 ? year : year - 1;
  const heading = d.group === "u19" ? `Topp 10 juniorer, født ${season - 18} eller senere` : subtitle;
  const titleSize = portrait ? 92 : 76;

  return (
    <AbsoluteFill style={{ background: "#fff", fontFamily: "Redaction, Georgia, serif", color: INK }}>
      {/* Header */}
      <div style={{ position: "absolute", left: pad, right: pad, top: portrait ? 110 : 50 }}>
        {/* Shrunk to fit beside the date (landscape) */}
        <div style={{ fontSize: fitSize(title, titleSize, 700, width - 2 * pad - (portrait ? 0 : 420)), fontWeight: 700, lineHeight: 1, whiteSpace: "nowrap" }}>{title}</div>
        <div style={{ fontSize: portrait ? 40 : 32, color: MUTED, marginTop: portrait ? 18 : 10 }}>{heading}</div>
      </div>

      {/* Axis grid and labels */}
      {ticks.map((v) => (
        <div key={v} style={{ position: "absolute", left: barLeft + x(v), top: chartTop - 36, height: chartH + 36, borderLeft: `2px solid ${GRID}` }}>
          <div style={{ position: "absolute", top: 0, left: 8, fontSize: 24, color: MUTED, fontVariantNumeric: "tabular-nums" }}>{show(v, decimals, false)}</div>
        </div>
      ))}

      {/* Fixed rank numbers */}
      {Array.from({ length: ROWS }, (_, i) => (
        <div
          key={i}
          style={{ position: "absolute", left: pad, width: rankW - 12, top: chartTop + i * rowH + (rowH - barH) / 2, height: barH, display: "flex", alignItems: "center", justifyContent: "flex-end", fontSize: barH * 0.4, fontWeight: 700, color: MUTED }}
        >
          {i + 1}
        </div>
      ))}

      {/* Bars */}
      <div style={{ position: "absolute", left: 0, right: 0, top: chartTop, height: chartH, overflow: "hidden" }}>
        {rows.map(({ p, pos, present, value, delta, club, color }) => {
          // The name shrinks to fit its bar (to 70%), and is cut short with … beyond that
          const room = Math.max(x(value), 8) - 36;
          // fitted to 94% of the room: the page lays text out a little wider or narrower than the canvas measures it,
          // and a name fitted exactly would flicker between whole and cut short as the bar's width changes
          const size = Math.max(nameSize * 0.7, Math.min(nameSize, (nameSize * room * 0.94) / textWidth(p.name, nameSize, 700)));
          return (
          <div
            key={p.id}
            style={{ position: "absolute", left: pad + rankW, top: pos * rowH + (rowH - barH) / 2, height: barH, display: "flex", alignItems: "center", gap: 16, opacity: Math.min(clamp(ROWS - pos, 0, 1), present) }}
          >
            <ClubLogo club={club} logo={d.logos[club]} size={logoSize} />
            <div style={{ width: Math.max(x(value), 8), height: barH, background: color, borderRadius: 8, flexShrink: 0 }} />
            <div style={{ fontSize: barH * (portrait ? 0.36 : 0.46), fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{show(value, decimals)}</div>
            {delta && (
              <div
                style={{
                  fontSize: barH * (portrait ? 0.3 : 0.38),
                  fontWeight: 700,
                  fontVariantNumeric: "tabular-nums",
                  color: delta.change > 0 ? GAIN : LOSS,
                  opacity: interpolate(delta.age, [0, 6, DELTA_FRAMES - 15, DELTA_FRAMES], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                  transform: `scale(${interpolate(delta.age, [0, 6, 10], [0.6, 1.12, 1], { extrapolateRight: "clamp" })})`,
                  transformOrigin: "left center",
                }}
              >
                {delta.change > 0 ? "+" : "−"}
                {show(Math.abs(delta.change), decimals)}
              </div>
            )}
            {/* Name and club over the bar (a club's race: its name) */}
            <div style={{ position: "absolute", left: logoSize + 16 + 18, top: 0, width: room, height: barH, display: "flex", flexDirection: "column", justifyContent: "center", color: "#fff", whiteSpace: "nowrap", textShadow: "0 1px 3px rgba(0,0,0,0.35)" }}>
              <div style={{ fontSize: size, fontWeight: 700, lineHeight: 1.1, overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</div>
              {d.group !== "clubs" && <div style={{ fontSize: nameSize * 0.68, lineHeight: 1.15, opacity: 0.92, overflow: "hidden", textOverflow: "ellipsis" }}>{club}</div>}
              {/* v2: the players or pairs counted, shrunk to fit (to 75%) and cut short with … beyond that */}
              {showContributors && (() => {
                const text = contributorsText(d, contributorsAt(d, p.id, Math.round(tw)) ?? []);
                const full = nameSize * 0.7;
                const small = Math.max(full * 0.75, Math.min(full, (full * room * 0.94) / textWidth(text, full, 400)));
                return <div style={{ fontSize: small, lineHeight: 1.2, opacity: 0.95, overflow: "hidden", textOverflow: "ellipsis" }}>{text}</div>;
              })()}
            </div>
          </div>
          );
        })}
      </div>

      {/* Date: in the footer (portrait) or the header (landscape), right-aligned */}
      <div
        style={{ position: "absolute", right: pad, ...(portrait ? { bottom: 96 } : { top: 40 }), display: "flex", flexDirection: "column", alignItems: "flex-end", lineHeight: 1 }}
      >
        <div style={{ fontSize: portrait ? 120 : 104, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{year}</div>
        <div style={{ fontSize: portrait ? 44 : 38, color: MUTED, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
          {month}
          <span style={{ color: "#9ca3af", fontSize: "0.8em" }}> · uke {week}</span>
        </div>
      </div>

      {/* Footer */}
      <div style={{ position: "absolute", left: pad, right: pad, bottom: portrait ? 120 : 36, display: "flex", alignItems: "center", gap: 20 }}>
        <Mark size={portrait ? 72 : 56} />
        <div style={{ fontSize: portrait ? 48 : 40, fontWeight: 700 }}>elodrop.no</div>
      </div>
      {/* The ending: after the hold, the logo animation fades in over the final standings */}
      <Sequence from={times.intro + times.outro}>
        <AbsoluteFill style={{ opacity: interpolate(frame - times.outro, [0, FADE_SECONDS * fps], [0, 1], { extrapolateRight: "clamp" }) }}>
          <Sequence from={Math.round(FADE_SECONDS * fps * 0.6)}>
            <Outro />
          </Sequence>
        </AbsoluteFill>
      </Sequence>
      {/* The opening, over the race's first week */}
      <Sequence durationInFrames={times.intro}>
        <TitleCard title={title} subtitle={subtitle} years={`${d.weeks[start].slice(0, 4)}–${d.weeks[last].slice(0, 4)}`} />
      </Sequence>
    </AbsoluteFill>
  );
}
