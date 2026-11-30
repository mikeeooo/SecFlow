import "@fontsource/plus-jakarta-sans/latin-700.css";
import { gsap } from "gsap";
import { useEffect, useRef } from "react";

/** The pulse symbol (same path as lucide's Activity icon), drawn as a single stroke. */
const PULSE =
  "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2";
const NAME = "SecFlow";

/** Colours the name passes through while it "reads": faded label, then a bright blue, then navy. */
const FADED = "#5f6b85";
const READ_BLUE = "#4d7fe0";
const INK = "#273b69";

const prefersReducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;

/**
 * Entrance animation, the same as the Investcomplast logo (motion/logo-animation.tsx there):
 * 1. the symbol is written with a brush (0.65 s, power3.inOut), left to right;
 * 2. from 0.5 s the name "reads": each letter goes faded (30%) -> blue at 30% of its time ->
 *    ink, 0.5 s per letter, one after another.
 * The last frame is the static logo: inline styles and stroke attributes are removed at the end,
 * so a failed or interrupted animation still leaves a normal logo.
 */
export function playWordmark(root: HTMLElement): gsap.core.Timeline {
  const brush = root.querySelector<SVGPathElement>("[data-brush]");
  const letters = Array.from(root.querySelectorAll<HTMLElement>("[data-letter]"));

  const finish = () => {
    brush?.removeAttribute("pathLength");
    brush?.removeAttribute("stroke-dasharray");
    brush?.removeAttribute("stroke-dashoffset");
    letters.forEach((l) => l.removeAttribute("style"));
  };

  // Start state is set at once (not on the first frame) so the full logo never flashes first.
  if (brush) {
    brush.setAttribute("pathLength", "1");
    brush.setAttribute("stroke-dasharray", "1");
    brush.setAttribute("stroke-dashoffset", "-1"); // negative: the stroke grows from the left end
  }
  gsap.set(letters, { opacity: 0.3, color: FADED });

  const tl = gsap.timeline({ onComplete: finish, onInterrupt: finish });
  if (brush) tl.to(brush, { attr: { "stroke-dashoffset": 0 }, duration: 0.65, ease: "power3.inOut" }, 0);
  tl.to(
    letters,
    {
      keyframes: {
        "0%": { opacity: 0.3, color: FADED },
        "30%": { opacity: 1, color: READ_BLUE },
        "100%": { opacity: 1, color: INK },
      },
      duration: 0.5,
      ease: "none",
      stagger: 0.045,
    },
    0.5,
  );
  return tl;
}

/**
 * SecFlow logo: the pulse symbol on a quiet frosted tile, then the name. Plays the entrance
 * animation once when it mounts; with reduced motion it stays static.
 */
export function Wordmark({ rail = false }: { rail?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || prefersReducedMotion()) return;
    let tl: gsap.core.Timeline | null = null;
    try {
      tl = playWordmark(root);
    } catch (error) {
      console.error("Logo animation did not start:", error);
    }
    return () => {
      tl?.progress(1).kill();
    };
  }, []);

  return (
    <span ref={ref} className="flex items-center gap-3">
      <span aria-hidden className={rail ? "grid size-12 shrink-0 place-items-center rounded-full bg-navy/[0.07] text-navy" : "grid size-11 place-items-center rounded-[14px] bg-navy/[0.07] text-navy"}>
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path data-brush d={PULSE} />
        </svg>
      </span>
      <span
        className={
          rail
            ? "font-brand text-[23px] leading-none font-bold tracking-[-0.035em] whitespace-nowrap text-navy opacity-0 transition-opacity duration-200 group-hover/aside:opacity-100 group-hover/aside:delay-100 group-has-[:focus-visible]/aside:opacity-100"
            : "font-brand text-[23px] leading-none font-bold tracking-[-0.035em] text-navy"
        }
      >
        <span className="sr-only">{NAME}</span>
        <span aria-hidden>
          {[...NAME].map((ch, i) => (
            <span key={i} data-letter className="inline-block">
              {ch}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
