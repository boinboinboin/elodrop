"use client";

// A story (the year in review): full-screen slides, one after another, as on a phone's stories. On a phone it fills
// the screen; wider, it's a phone-sized frame over a blurred copy of the slide's colours, with arrows beside it. A
// slide stays until it's moved on (no timer: there's time to read): a tap on the right two thirds goes on, on the left
// third back; the arrow keys and space step, Escape closes. A finger pulling it down takes the story with it, rounding
// into a blob: let go far enough down (or with a flick) it shrinks away and closes, otherwise it springs back. The bars at the top show where in the story it is. The
// slide is in the address (?s=3, from 1), so a slide can be linked to and survives a reload.
import { AnimatePresence, animate, motion, MotionConfig, type PanInfo, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useRouter } from "next/navigation";
import { parseAsInteger, useQueryState } from "nuqs";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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

/** Letting go closes the story past this many pixels down, or at this speed (pixels a second) */
const CLOSE_DISTANCE = 100;
const CLOSE_SPEED = 300;
/** The spring back when it's let go too early: a little wobble */
const BACK = { type: "spring", stiffness: 420, damping: 26 } as const;

export default function Story({ slides, closeHref, label }: { slides: Slide[]; closeHref: string; label: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [param, setParam] = useQueryState("s", parseAsInteger.withDefault(1).withOptions({ history: "replace", scroll: false }));
  const index = Math.min(Math.max(param, 1), slides.length) - 1;
  const slide = slides[index];
  const [direction, setDirection] = useState(1);

  // Pulling the story down: where the finger has taken it, how much of a blob it is (0 the full frame, 1 a circle) and
  // its size on the way out. Motion values only, so nothing renders while it's pulled; at rest they change nothing
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const blob = useMotionValue(0);
  const size = useMotionValue(1);
  const frame = useRef<HTMLDivElement>(null);
  const pulling = useRef(false);
  const pulledAt = useRef(0);
  const closing = useRef(false);
  const reduced = useReducedMotion();
  const scale = useTransform(() => size.get() * (1 - 0.4 * Math.max(blob.get(), 0)));
  const clipPath = useTransform(blob, (b) => {
    const el = frame.current;
    if (!el || b <= 0) return "none";
    // Rounds quickly at first, then draws in to a circle as wide as the frame
    return `inset(${(b * Math.max(el.offsetHeight - el.offsetWidth, 0)) / 2}px 0px round ${Math.min(b * 2.5, 1) * (el.offsetWidth / 2)}px)`;
  });
  const around = useTransform(() => Math.min(size.get(), 1) * (1 - 0.6 * Math.min(Math.max(blob.get(), 0), 1)));

  const go = useCallback(
    (step: number) => {
      const next = index + step;
      if (closing.current || next < 0 || next >= slides.length) return;
      setDirection(step);
      void setParam(next + 1);
    },
    [index, slides.length, setParam],
  );
  const close = useCallback(() => router.push(closeHref), [router, closeHref]);

  // Next keeps a page that's been left, hidden, and shows the same one when it's come back to (its effects run again):
  // the story's then whole again, not the blob it closed as
  useLayoutEffect(() => {
    closing.current = pulling.current = false;
    for (const value of [x, y, blob]) value.jump(0);
    size.jump(1);
  }, [x, y, blob, size]);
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

  // Touch and pen only (a mouse has the close button), and only a pull that starts downwards
  const onPan = (e: PointerEvent, { offset }: PanInfo) => {
    if (e.pointerType === "mouse" || closing.current) return;
    if (!pulling.current) {
      if (offset.y < 8 || offset.y <= Math.abs(offset.x)) return;
      pulling.current = true;
      router.prefetch(closeHref);
    }
    if (reduced) return;
    const down = Math.max(offset.y, 0);
    x.set(offset.x);
    y.set(down);
    blob.set(Math.min(down / ((frame.current?.offsetHeight || 1) * 0.55), 1));
  };
  const onPanEnd = (e: PointerEvent, { offset, velocity }: PanInfo) => {
    if (!pulling.current) return;
    pulling.current = false;
    pulledAt.current = e.timeStamp;
    // Pushed back up at the end: it stays open, however far down it was
    const out = e.type !== "pointercancel" && velocity.y > -CLOSE_SPEED && (offset.y > CLOSE_DISTANCE || velocity.y > CLOSE_SPEED);
    if (!out) {
      for (const value of [x, y, blob]) void animate(value, 0, BACK);
      return;
    }
    closing.current = true;
    if (reduced) return close();
    // The rest of the way into a circle, a small swell, and gone
    void animate(blob, 1, { duration: 0.22, ease: EASE });
    void animate(size, [1, 1.06, 0], { duration: 0.42, times: [0, 0.35, 1], ease: ["easeOut", "easeIn"], onComplete: close });
  };
  // The click a pull may end in presses nothing
  const onClickCapture = (e: React.MouseEvent) => {
    if (!closing.current && (!pulledAt.current || e.timeStamp - pulledAt.current > 100)) return;
    e.stopPropagation();
    e.preventDefault();
  };

  // A tap steps by where it landed; buttons and links in a slide (anything with a button's role too, such as a map's
  // regions) are their own
  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("a,button,[role=button]")) return;
    const box = e.currentTarget.getBoundingClientRect();
    go(e.clientX - box.left < box.width / 3 ? -1 : 1);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="fixed-palette fixed inset-0 z-[100] flex items-center justify-center" role="dialog" aria-modal="true" aria-label={label}>
        {/* Black behind the frame, which lets the page through as the story's pulled down; on wide screens the slide's
            colours over it, blurred */}
        <motion.div className="absolute inset-0 overflow-hidden bg-black" style={{ opacity: around }} aria-hidden="true">
          <div className={`absolute inset-0 hidden sm:block scale-125 blur-3xl opacity-60 transition-colors duration-700 ${slide.className}`} />
        </motion.div>
        <button type="button" onClick={() => go(-1)} disabled={index === 0} aria-label={t("year.controls.previous")} className={`${ROUND_BUTTON} mr-6`}>
          <ArrowLeft />
        </button>
        <motion.div
          ref={frame}
          onPan={onPan}
          onPanEnd={onPanEnd}
          onClickCapture={onClickCapture}
          onClick={onClick}
          style={{ x, y, scale, clipPath }}
          className="relative h-dvh w-full [container-type:size] overflow-hidden select-none [touch-action:pinch-zoom] sm:h-[min(92dvh,880px)] sm:w-auto sm:aspect-[9/16] sm:rounded-[2rem] sm:shadow-2xl"
        >
          <AnimatePresence initial={false} custom={direction}>
            <motion.section
              key={slide.key}
              custom={direction}
              className={`absolute inset-0 overflow-hidden ${slide.className}`}
              variants={{
                enter: (d: number) => ({ opacity: 0, scale: 1.08, x: d > 0 ? "8%" : "-8%" }),
                center: { opacity: 1, scale: 1, x: 0 },
                exit: (d: number) => ({ opacity: 0, scale: 0.94, x: d > 0 ? "-6%" : "6%" }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.55, ease: EASE }}
              aria-label={t("year.controls.slide", { n: index + 1, count: slides.length })}
            >
              {slide.content}
            </motion.section>
          </AnimatePresence>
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
