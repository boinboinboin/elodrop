"use client";

// A story (the year in review): full-screen slides, one after another, as on a phone's stories. On a phone it fills
// the screen; wider, it's a phone-sized frame over a blurred copy of the slide's colours, with arrows beside it. A
// slide stays until it's moved on (no timer: there's time to read): a tap on the right two thirds goes on, on the left
// third back; the arrow keys and space step, Escape closes. A finger swiping sideways turns the slides as the faces of a
// cube, following it: let go past a third (or with a flick) it turns on, otherwise back. The bars at the top show where in the story it is. The
// slide is in the address (?s=3, from 1), so a slide can be linked to and survives a reload.
import { AnimatePresence, animate, motion, MotionConfig, type MotionValue, type PanInfo, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useRouter } from "next/navigation";
import { parseAsInteger, useQueryState } from "nuqs";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Cross } from "@/components/SVG";
import { EASE } from "@/components/ui/Motion";
import { useI18n } from "@/messages/client";

export type Slide = {
  key: string;
  /** The slide's background and text colour, also behind the frame on wide screens */
  className: string;
  content: ReactNode;
};

// Film grain over every slide: SVG noise, blended in lightly (enough to feel printed, not enough to blur text)
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const ROUND_BUTTON = "relative z-10 hidden sm:inline-flex size-12 items-center justify-center rounded-full bg-white/20 text-white text-xl backdrop-blur transition hover:bg-white/35 disabled:opacity-0 cursor-pointer";

/** Letting go turns to the next slide past this share of the width, or at this speed (pixels a second) */
const TURN_SHARE = 0.33;
const TURN_SPEED = 400;

/**
 * A slide's place on the cube: `place` its number in the story, `at` where the story is turned to (between two slides
 * while turning). One slide off is a quarter turn, around the edge the two share. Flat when it isn't `turning`.
 */
function Face({ place, at, turning, children }: { place: number; at: MotionValue<number>; turning: boolean; children: ReactNode }) {
  const off = (v: number) => Math.min(Math.max(place - v, -1), 1);
  const transform = useTransform(at, (v) => `translateX(${off(v) * 100}%) rotateY(${off(v) * 90}deg)`);
  const transformOrigin = useTransform(at, (v) => (off(v) < 0 ? "100% 50%" : "0% 50%"));
  const shade = useTransform(at, (v) => Math.abs(off(v)) * 0.6);
  return (
    <motion.div className="absolute inset-0" style={turning ? { transform, transformOrigin } : { transform: "none" }}>
      {children}
      {turning && <motion.div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: shade }} aria-hidden="true" />}
    </motion.div>
  );
}

export default function Story({ slides, closeHref, label }: { slides: Slide[]; closeHref: string; label: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [param, setParam] = useQueryState("s", parseAsInteger.withDefault(1).withOptions({ history: "replace", scroll: false }));
  const index = Math.min(Math.max(param, 1), slides.length) - 1;
  const slide = slides[index];
  // The way the last step went, for its transition; 0 for a swipe, where the cube is the transition
  const [direction, setDirection] = useState(1);
  // A swipe: the slide it began on and the one it's turning to (the same at the story's ends), until it has settled
  const [turn, setTurn] = useState<{ from: number; to: number } | null>(null);
  const at = useMotionValue(0);
  const frame = useRef<HTMLDivElement>(null);
  /** The swipe under the finger: the slide it began on */
  const swipe = useRef<number | null>(null);
  const swipedAt = useRef(0);
  const reduced = useReducedMotion();

  const go = useCallback(
    (step: number) => {
      const next = index + step;
      if (next < 0 || next >= slides.length) return;
      at.stop();
      setTurn(null);
      setDirection(step);
      void setParam(next + 1);
    },
    [index, slides.length, setParam, at],
  );
  const close = useCallback(() => router.push(closeHref), [router, closeHref]);

  // The page behind doesn't scroll while the story is open, and the phone's browser bar is black above it, whatever the
  // theme (the story's colours are its own: .fixed-palette in globals.css)
  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const barBefore = bar?.content;
    if (bar) bar.content = "#000000";
    return () => {
      html.style.overflow = before;
      if (bar && barBefore !== undefined) bar.content = barBefore;
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "Escape") close();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, close]);

  // A swipe (touch and pen; a mouse has the arrows). It may begin while the last one still turns: that one's then done
  const onPan = (e: PointerEvent, { offset }: PanInfo) => {
    if (e.pointerType === "mouse") return;
    if (swipe.current === null) {
      if (Math.abs(offset.x) < 6 || Math.abs(offset.x) <= Math.abs(offset.y)) return;
      swipe.current = index;
      at.stop();
      at.set(index);
      if (!reduced) setDirection(0);
    }
    if (reduced) return;
    const from = swipe.current;
    const share = Math.min(Math.max(-offset.x / (frame.current?.offsetWidth || 1), -1), 1);
    const next = from + Math.sign(share);
    const to = next < 0 || next >= slides.length ? from : next;
    if (turn?.from !== from || turn.to !== to) setTurn({ from, to });
    // At the story's ends it only gives a little
    at.set(from + (to === from ? share * 0.15 : share));
  };
  const onPanEnd = (e: PointerEvent, { offset, velocity }: PanInfo) => {
    const from = swipe.current;
    if (from === null) return;
    swipe.current = null;
    swipedAt.current = e.timeStamp;
    const way = -Math.sign(offset.x);
    const far = Math.abs(offset.x) > (frame.current?.offsetWidth ?? 0) * TURN_SHARE;
    // A flick back towards the start calls it off, however far it had gone
    const speed = -velocity.x * way;
    const on = e.type !== "pointercancel" && speed > -TURN_SPEED && (far || speed > TURN_SPEED);
    if (reduced) {
      if (on) go(way);
      return;
    }
    const next = from + way;
    const to = on && next >= 0 && next < slides.length ? next : from;
    if (to !== from) void setParam(to + 1);
    void animate(at, to, { duration: 0.35, ease: EASE, onComplete: () => setTurn(null) });
  };
  // The click a swipe may end in presses nothing
  const onClickCapture = (e: React.MouseEvent) => {
    if (e.timeStamp - swipedAt.current > 100 || !swipedAt.current) return;
    e.stopPropagation();
    e.preventDefault();
  };

  // The slides on screen: the one it's at, and while turning both faces of the cube
  const shown = turn ? [...new Set([turn.from, turn.to, index])] : [index];

  // A tap steps by where it landed; buttons and links in a slide (anything with a button's role too, such as a map's
  // regions) are their own
  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("a,button,[role=button]")) return;
    const box = e.currentTarget.getBoundingClientRect();
    go(e.clientX - box.left < box.width / 3 ? -1 : 1);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="fixed-palette fixed inset-0 z-[100] flex items-center justify-center bg-black" role="dialog" aria-modal="true" aria-label={label}>
        {/* Wide screens: the slide's colours, blurred, around the frame */}
        <div className={`absolute inset-0 hidden sm:block scale-125 blur-3xl opacity-60 transition-colors duration-700 ${slide.className}`} aria-hidden="true" />
        <button type="button" onClick={() => go(-1)} disabled={index === 0} aria-label={t("year.controls.previous")} className={`${ROUND_BUTTON} mr-6`}>
          <ArrowLeft />
        </button>
        <motion.div
          ref={frame}
          onPan={onPan}
          onPanEnd={onPanEnd}
          onClickCapture={onClickCapture}
          onClick={onClick}
          className="relative h-dvh w-full [container-type:size] overflow-hidden bg-black select-none [touch-action:pan-y_pinch-zoom] sm:h-[min(92dvh,880px)] sm:w-auto sm:aspect-[9/16] sm:rounded-[2rem] sm:shadow-2xl"
        >
          <div className="absolute inset-0 [perspective:1000px]">
            <AnimatePresence initial={false} custom={direction}>
              {shown.map((i) => (
                <Face key={slides[i].key} place={i} at={at} turning={!!turn}>
                  <motion.section
                    custom={direction}
                    className={`absolute inset-0 overflow-hidden ${slides[i].className}`}
                    variants={{
                      enter: (d: number) => (d ? { opacity: 0, scale: 1.08, x: d > 0 ? "8%" : "-8%" } : { opacity: 1, scale: 1, x: 0 }),
                      center: { opacity: 1, scale: 1, x: 0 },
                      exit: (d: number) => (d ? { opacity: 0, scale: 0.94, x: d > 0 ? "-6%" : "6%" } : { opacity: 0, transition: { duration: 0 } }),
                    }}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.55, ease: EASE }}
                    aria-label={t("year.controls.slide", { n: i + 1, count: slides.length })}
                    aria-hidden={i !== index || undefined}
                  >
                    {slides[i].content}
                  </motion.section>
                </Face>
              ))}
            </AnimatePresence>
          </div>
          <div className="pointer-events-none absolute inset-0 opacity-[0.08] mix-blend-overlay" style={{ backgroundImage: GRAIN }} aria-hidden="true" />
          {/* Where in the story (one bar per slide, the ones seen filled) and the close button, on a shade for contrast */}
          <div className="absolute inset-x-0 top-0 z-20 bg-linear-to-b from-black/50 to-transparent px-3 pt-3 pb-6">
            <div className="flex gap-1" aria-hidden="true">
              {slides.map((s, i) => (
                <div key={s.key} className="h-1 flex-1 overflow-hidden rounded-full bg-white/40">
                  <motion.div className="h-full origin-left rounded-full bg-white" initial={false} animate={{ scaleX: i <= index ? 1 : 0 }} transition={{ duration: 0.4, ease: EASE }} />
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between text-white">
              <span className="font-mono text-xs font-semibold uppercase tracking-[0.18em]">{label}</span>
              <button type="button" onClick={close} aria-label={t("year.controls.close")} className="-mr-1 inline-flex size-10 items-center justify-center rounded-full text-2xl transition hover:bg-white/20 cursor-pointer">
                <Cross />
              </button>
            </div>
          </div>
        </motion.div>
        <button type="button" onClick={() => go(1)} disabled={index === slides.length - 1} aria-label={t("year.controls.next")} className={`${ROUND_BUTTON} ml-6`}>
          <ArrowRight />
        </button>
      </div>
    </MotionConfig>
  );
}
