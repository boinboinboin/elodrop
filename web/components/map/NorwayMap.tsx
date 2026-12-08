"use client";

// A map of Norway's badminton regions (kretser), each region a button: its own fill, a badge at its label point (its
// rank, say), the picked one drawn on top in its own colours. Sized by its parent (the map keeps its shape, as tall as
// it's given and as wide as that allows). Used by the year in review; meant for a club finder too.
import { motion } from "motion/react";
import type { KeyboardEvent, ReactNode } from "react";
import { NORWAY } from "./norway";

export type RegionKey = keyof typeof NORWAY.regions;

/** A region's key on the map from its full name ("Midtnorsk Badmintonkrets Nord": "Midtnorsk Nord") */
export const regionKey = (name: string) => name.replace(/Badmintonkretsen|Badmintonkrets/g, "").replace(/\s+/g, " ").trim();

export type MapRegion = { name: string; fill: string };

export default function NorwayMap({
  regions,
  picked,
  onPick,
  badge,
  pickedFill = "#fbbf24",
  stroke = "#082f49",
  appear,
}: {
  /** The regions to draw, by full name (any not on the map are left out); the first drawn last when they appear */
  regions: MapRegion[];
  picked?: string;
  onPick?: (name: string) => void;
  /** What's shown on a region (centred on its label point), given its place in `regions` */
  badge?: (region: MapRegion, index: number, on: boolean) => ReactNode;
  pickedFill?: string;
  stroke?: string;
  /** Seconds before the regions fade in, one after another (the last first); left out: no entrance */
  appear?: number;
}) {
  const shown = regions.map((region, i) => ({ region, i, shape: NORWAY.regions[regionKey(region.name) as RegionKey] })).filter((x) => x.shape);
  const keyDown = (name: string) => (e: KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    e.stopPropagation();
    onPick?.(name);
  };
  return (
    <div className="relative mx-auto h-full max-w-full" style={{ aspectRatio: `${NORWAY.width} / ${NORWAY.height}` }}>
      <svg viewBox={`0 0 ${NORWAY.width} ${NORWAY.height}`} className="absolute inset-0 h-full w-full overflow-visible">
        {shown.map(({ region, i, shape }) => {
          const on = region.name === picked;
          return (
            <motion.path
              key={region.name}
              d={shape.d}
              {...(onPick ? { role: "button", tabIndex: 0, "aria-pressed": on, onClick: () => onPick(region.name), onKeyDown: keyDown(region.name) } : {})}
              aria-label={regionKey(region.name)}
              fillRule="evenodd"
              stroke={on ? "#ffffff" : stroke}
              strokeWidth={on ? 3 : 1.2}
              vectorEffect="non-scaling-stroke"
              className={onPick ? "cursor-pointer outline-none" : undefined}
              initial={appear === undefined ? false : { opacity: 0, fill: region.fill }}
              animate={{ opacity: 1, fill: on ? pickedFill : region.fill }}
              transition={{ opacity: { duration: 0.5, delay: (appear ?? 0) + (regions.length - i) * 0.08 }, fill: { duration: 0.3 } }}
            />
          );
        })}
      </svg>
      {badge &&
        shown.map(({ region, i, shape }) => (
          <div key={region.name} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${(shape.x / NORWAY.width) * 100}%`, top: `${(shape.y / NORWAY.height) * 100}%` }}>
            {badge(region, i, region.name === picked)}
          </div>
        ))}
    </div>
  );
}
