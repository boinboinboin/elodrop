import { AbsoluteFill, Sequence, interpolate, useVideoConfig } from "remotion";
import { contributorsAt, contributorsText, partnersText, poolRanksText, surname } from "./contributors";
import { Mark } from "./Logo";
import { Outro } from "./Outro";
import { COLORS, ClubLogo, FADE_SECONDS, GRID, INK, LOSS, MUTED, RACES, ROWS, type RaceProps, clamp, dateOf, lerp, niceStep, show, useFont, useRaceCore } from "./Race";
import { fitSize, textWidth } from "./text";
import { TitleCard } from "./TitleCard";

// The club races (v2) as a line chart race, portrait: the clubs' strength over the last three years, drawn up to the
// week shown. The top 10 are drawn in colour, each line ending in its club's logo; a club that drops out of the top 10
// stays on the chart as a faint grey line, without its logo. Under the chart the top 10 as a list, with the players or
// pairs counted in each club's strength that week (the combined race: its rank in each of the five pools). The places,
// the values and the timing are the bar race's (useRaceCore).
// The U19 races (u19-*) the same way, with players: each line ends in the player's first initial and surname in its
// colour ("M. Barth"), the list shows each player's club, and the header the birth years ranked.
const WINDOW = 156; // weeks on the chart: three years
const DOT = 14;
const HEAD = 72; // the logo at a line's end
const NAME_W = 210; // the room for a player's initial and surname at a line's end
const NAME_H = 34;
const LEADER = 26; // the gap from a line's end to its logo, bridged by a thin grey leader line
const OUT = "#d1d5db"; // the line of a club outside the top 10

export function LineRace(props: RaceProps) {
  useFont();
  const { width, height, fps } = useVideoConfig();
  const { d, times, start, last, frame, tw, w0, w1, f, axis, rows } = useRaceCore(props);
  const decimals = d.decimals ?? 0;
  const clubs = d.group === "clubs";
  const headW = clubs ? HEAD : NAME_W;
  const headH = clubs ? HEAD : NAME_H;

  const pad = 48;
  const chartTop = clubs ? 186 : 220; // (juniors: room for the birth years under the title)
  const chartBottom = 1000;
  const axisW = 76; // the value labels left of the chart
  const chartLeft = pad + axisW;
  const chartRight = width - pad - headW - LEADER;
  const chartW = chartRight - chartLeft;
  const chartH = chartBottom - chartTop;

  // The window: fixed while the race's first three years fill it, then scrolling with the week shown
  const from = Math.max(start, tw - WINDOW);
  const x = (w: number) => chartLeft + ((w - from) / WINDOW) * chartW;
  // The values: the window's lowest 10th and highest leader (smoothed as the bar race's axis), with some room
  let lo = Infinity, hi = -Infinity;
  for (let w = Math.ceil(from); w <= Math.floor(tw); w++) (lo = Math.min(lo, axis.lo[w])), (hi = Math.max(hi, axis.hi[w]));
  lo = Math.min(lo, lerp(axis.lo[w0], axis.lo[w1], f));
  hi = Math.max(hi, lerp(axis.hi[w0], axis.hi[w1], f));
  const yMin = lo - (hi - lo) * 0.15 - 20;
  const yMax = hi + (hi - lo) * 0.06 + 10;
  const y = (v: number) => chartBottom - ((v - yMin) / (yMax - yMin)) * chartH;

  // Every club ever in the top 10: its weeks in the window with a value (broken where it had none: outside the top 30),
  // ending at the week shown; how much it is in the top 10 now (1 in it, 0 out, between while it moves in or out)
  const onScreen = new Map(rows.map((r) => [r.p.id, r]));
  const lines = d.players
    .map((p) => {
      const r = onScreen.get(p.id);
      const top = r ? Math.min(clamp(ROWS - r.pos, 0, 1), r.present) : 0;
      const segments: string[] = [];
      let current: string[] = [];
      for (let w = Math.ceil(from); w <= w0; w++) {
        const v = p.values[w];
        if (v == null) {
          if (current.length > 1) segments.push(current.join(" "));
          current = [];
        } else current.push(`${x(w).toFixed(1)},${y(v).toFixed(1)}`);
      }
      const a = p.values[w0], b = p.values[w1];
      const head = a != null ? lerp(a, b ?? a, f) : null;
      if (head != null) current.push(`${x(tw).toFixed(1)},${y(head).toFixed(1)}`);
      if (current.length > 1) segments.push(current.join(" "));
      return { p, r, top, segments, headY: head == null ? null : clamp(y(head), chartTop, chartBottom), color: r?.color ?? COLORS[0] };
    })
    .filter((l) => l.segments.length || l.headY != null);
  // Drawn: the grey lines first, then the top 10, the worst first so the leaders are on top
  lines.sort((a, b) => (a.r ? ROWS - a.r.pos : -1) - (b.r ? ROWS - b.r.pos : -1));

  // The top 10's logos at their lines' ends, moved apart where they would overlap, within the chart's height: pushed
  // down from the top one, then back up from the bottom one, each only as far as it must
  const heads = lines
    .filter((l) => l.r && l.top > 0 && l.headY != null)
    .sort((a, b) => a.headY! - b.headY!)
    .map((l) => ({ id: l.p.id, y: l.headY! }));
  const gap = headH + 2;
  const headTop = chartTop + headH / 2 - (clubs ? 24 : 10);
  const headBottom = chartBottom + 10;
  heads.forEach((h, i) => (h.y = Math.max(h.y, i ? heads[i - 1].y + gap : headTop)));
  for (let i = heads.length - 1; i >= 0; i--) heads[i].y = Math.min(heads[i].y, i < heads.length - 1 ? heads[i + 1].y - gap : headBottom);
  const headAt = new Map(heads.map((h) => [h.id, h.y]));
  // A player's label: the first initial and the surname ("M. Barth")
  const label = (name: string) => `${name.trim()[0]}. ${surname(name)}`;

  const step = niceStep(yMax - yMin);
  const ticks = [];
  for (let v = Math.ceil(yMin / step) * step; v <= yMax; v += step) ticks.push(v);
  // A line at each new year in the window
  const years: { w: number; year: string }[] = [];
  for (let w = Math.max(1, Math.ceil(from)); w <= Math.min(last, from + WINDOW); w++)
    if (d.weeks[w].slice(0, 4) !== d.weeks[w - 1].slice(0, 4)) years.push({ w, year: d.weeks[w].slice(0, 4) });

  // The list: ten rows under the chart, gliding between places as the bars do
  const listTop = 1056;
  const rowH = 70;
  const rankW = 44;
  const swatch = 10;
  const logoSize = 60;
  const gapX = 14;
  const nameLeft = pad + rankW + 12 + swatch + gapX + logoSize + gapX;
  const valueW = 130;
  // The U19 races: a tag before the value with the seasons left as a junior ("2 år igjen", "siste år")
  const juniors = d.group === "u19";
  const tagW = juniors ? 150 : 0;
  const room = width - pad - valueW - nameLeft - (juniors ? tagW + gapX : 0);

  const { date, month, year, week } = dateOf(d, tw);
  const { title, subtitle } = RACES[d.list];
  // Juniors: everyone under 19 in the season (from July), so the oldest drop out each summer (as in the bar race)
  const season = date.getUTCMonth() >= 6 ? year : year - 1;

  return (
    <AbsoluteFill style={{ background: "#fff", fontFamily: "Redaction, Georgia, serif", color: INK }}>
      {/* Header */}
      <div style={{ position: "absolute", left: pad, right: pad, top: 60 }}>
        {/* (the title card says what it shows: the title alone here, to give the chart the room) */}
        <div style={{ fontSize: fitSize(title, 68, 700, width - 2 * pad), fontWeight: 700, lineHeight: 1, whiteSpace: "nowrap" }}>{title}</div>
        {d.group === "u19" && <div style={{ fontSize: 32, color: MUTED, marginTop: 12 }}>Født {season - 18} eller senere</div>}
      </div>

      {/* Grid: values left, a line at each new year */}
      {ticks.map((v) => (
        <div key={v} style={{ position: "absolute", left: chartLeft, width: chartW, top: y(v), borderTop: `2px solid ${GRID}` }}>
          <div style={{ position: "absolute", right: chartW + 12, top: -16, fontSize: 24, color: MUTED, fontVariantNumeric: "tabular-nums" }}>{show(v, decimals, false)}</div>
        </div>
      ))}
      {years.map(({ w, year }) => (
        <div key={year} style={{ position: "absolute", left: x(w), top: chartTop, height: chartH, borderLeft: `2px dashed ${GRID}` }}>
          <div style={{ position: "absolute", left: 8, top: chartH + 6, fontSize: 24, color: MUTED }}>{year}</div>
        </div>
      ))}

      <svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0 }}>
        <defs>
          <clipPath id="chart">
            <rect x={chartLeft} y={chartTop - 10} width={chartW + DOT} height={chartH + 20} />
          </clipPath>
        </defs>
        <g clipPath="url(#chart)">
          {/* Each line in grey, and over it in its colour as much as it is in the top 10 */}
          {lines.map((l) =>
            l.segments.map((points, i) => (
              <g key={`${l.p.id}-${i}`}>
                {l.top < 1 && <polyline points={points} fill="none" stroke={OUT} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />}
                {l.top > 0 && <polyline points={points} fill="none" stroke={l.color} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" opacity={l.top} />}
              </g>
            )),
          )}
          {lines.map((l) =>
            l.headY == null ? null : (
              <g key={l.p.id}>
                {l.top < 1 && <circle cx={x(tw)} cy={l.headY} r={DOT / 2 - 2} fill={OUT} />}
                {l.top > 0 && <circle cx={x(tw)} cy={l.headY} r={DOT / 2} fill={l.color} opacity={l.top} />}
              </g>
            ),
          )}
        </g>
        {/* From each top 10 line's end to its logo (moved apart where they would overlap): thin and grey, so it doesn't read as data */}
        {lines.map((l) =>
          headAt.has(l.p.id) ? <line key={l.p.id} x1={x(tw) + DOT / 2 + 3} y1={l.headY!} x2={x(tw) + LEADER - 2} y2={headAt.get(l.p.id)!} stroke="#9ca3af" strokeWidth={2} opacity={l.top * 0.8} /> : null,
        )}
      </svg>
      {lines.map((l) =>
        headAt.has(l.p.id) ? (
          <div key={l.p.id} style={{ position: "absolute", left: x(tw) + LEADER, top: headAt.get(l.p.id)! - headH / 2, opacity: l.top }}>
            {clubs ? (
              <ClubLogo club={l.r!.club} logo={d.logos[l.r!.club]} size={HEAD} plain />
            ) : (
              <div style={{ height: NAME_H, display: "flex", alignItems: "center", fontSize: Math.max(20, fitSize(label(l.p.name), 28, 700, NAME_W)), fontWeight: 700, color: l.color, whiteSpace: "nowrap" }}>
                {label(l.p.name)}
              </div>
            )}
          </div>
        ) : null,
      )}

      {/* Fixed rank numbers */}
      {Array.from({ length: ROWS }, (_, i) => (
        <div key={i} style={{ position: "absolute", left: pad, width: rankW, top: listTop + i * rowH, height: rowH, display: "flex", alignItems: "center", justifyContent: "flex-end", fontSize: 32, fontWeight: 700, color: MUTED }}>
          {i + 1}
        </div>
      ))}
      {/* The list */}
      <div style={{ position: "absolute", left: 0, right: 0, top: listTop, height: ROWS * rowH, overflow: "hidden" }}>
        {rows.map((r) => {
          // A club: the players counted; a player: the club (doubles: and their most common partners); combined: the place in
          // each pool or discipline
          const partners = partnersText(d, r.p.id, Math.round(tw));
          const text = poolRanksText(d, r.p.id, Math.round(tw)) ?? (clubs ? contributorsText(d, contributorsAt(d, r.p.id, Math.round(tw)) ?? []) : partners ? `${r.club} · ${partners}` : r.club);
          const nameSize = Math.min(34, fitSize(r.p.name, 34, 700, room));
          const small = Math.max(19, Math.min(24, (24 * room * 0.94) / textWidth(text, 24, 400)));
          return (
            <div key={r.p.id} style={{ position: "absolute", left: pad + rankW + 12, right: pad, top: r.pos * rowH, height: rowH, display: "flex", alignItems: "center", gap: gapX, opacity: Math.min(clamp(ROWS - r.pos, 0, 1), r.present) }}>
              <div style={{ width: swatch, height: rowH * 0.7, borderRadius: swatch / 2, background: r.color, flexShrink: 0 }} />
              <ClubLogo club={r.club} logo={d.logos[r.club]} size={logoSize} plain />
              <div style={{ width: room, display: "flex", flexDirection: "column", justifyContent: "center", whiteSpace: "nowrap", overflow: "hidden" }}>
                <div style={{ fontSize: nameSize, fontWeight: 700, lineHeight: 1.1 }}>{r.p.name}</div>
                <div style={{ fontSize: small, lineHeight: 1.2, color: MUTED, overflow: "hidden", textOverflow: "ellipsis" }}>{text}</div>
              </div>
              {juniors && <SeasonsLeft born={r.p.born} season={season} width={tagW} />}
              <div style={{ marginLeft: "auto", fontSize: 36, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{show(r.value, decimals)}</div>
            </div>
          );
        })}
      </div>

      {/* Footer: the site left, the date right */}
      <div style={{ position: "absolute", left: pad, right: pad, bottom: 44, display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Mark size={52} />
          <div style={{ fontSize: 36, fontWeight: 700 }}>elodrop.no</div>
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 16, lineHeight: 1 }}>
          <div style={{ fontSize: 34, color: MUTED, fontVariantNumeric: "tabular-nums" }}>
            {month}
            <span style={{ color: "#9ca3af", fontSize: "0.8em" }}> · uke {week}</span>
          </div>
          <div style={{ fontSize: 72, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{year}</div>
        </div>
      </div>

      {/* The ending and the opening, as in the bar race */}
      <Sequence from={times.intro + times.outro}>
        <AbsoluteFill style={{ opacity: interpolate(frame - times.outro, [0, FADE_SECONDS * fps], [0, 1], { extrapolateRight: "clamp" }) }}>
          <Sequence from={Math.round(FADE_SECONDS * fps * 0.6)}>
            <Outro />
          </Sequence>
        </AbsoluteFill>
      </Sequence>
      <Sequence durationInFrames={times.intro}>
        <TitleCard title={title} subtitle={subtitle} years={`${d.weeks[start].slice(0, 4)}–${d.weeks[last].slice(0, 4)}`} />
      </Sequence>
    </AbsoluteFill>
  );
}

// A junior's seasons left as a junior after this one: under 19 in the season by birth year, so the last is the one
// starting the year they turn 18 ("siste år", in red); none without a birth year or once aged out. As the site's Badge
// (web/components/ui/Badge.tsx): an outlined monospace label, grey or red, scaled up for the video
function SeasonsLeft({ born, season, width }: { born?: number | null; season: number; width: number }) {
  const left = born == null ? -1 : born + 18 - season;
  return (
    <div style={{ width, flexShrink: 0, display: "flex", justifyContent: "flex-end" }}>
      {left >= 0 && (
        <div
          style={{
            fontFamily: "'Geist Mono', ui-monospace, monospace",
            fontSize: 22,
            lineHeight: 1.3,
            padding: "3px 10px",
            border: "2px solid",
            borderRadius: 6,
            whiteSpace: "nowrap",
            // the site's red-700, else gray-500 and gray-700
            ...(left === 0 ? { borderColor: LOSS, color: LOSS } : { borderColor: "#6b7280", color: "#374151" }),
          }}
        >
          {left === 0 ? "siste år" : `${left} år igjen`}
        </div>
      )}
    </div>
  );
}
