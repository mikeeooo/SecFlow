import { gsap } from "gsap";
import { useLayoutEffect, type RefObject } from "react";

/** What rises into place: page titles, frosted cards, and panels that opt in with data-reveal. */
const TARGETS = "[data-page-header], .glass, [data-reveal]";
const STEP = 0.045; // seconds between items
const MAX_STAGGER = 0.45; // long pages still finish quickly
const MAX_ANIMATED = 14; // below the fold nothing animates; it is simply there

const reducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Only the outermost target animates; a card inside a card rides along with its parent. */
function outermost(nodes: Element[], root: Element): HTMLElement[] {
  const set = new Set(nodes);
  return nodes.filter((node) => {
    for (let p = node.parentElement; p && p !== root; p = p.parentElement) if (set.has(p)) return false;
    return true;
  }) as HTMLElement[];
}

function inView(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return true; // not laid out yet (or a test DOM): animate it
  return r.top < window.innerHeight && r.bottom > 0;
}

/**
 * Rise animation, built to stay on the GPU and to never break the glass:
 * - Frosted cards (.glass) never change opacity. Opacity below 1 makes a backdrop-filter blur only
 *   its own (empty) layer, so the card would look clear and then snap to frosted at the end: that
 *   was the Safari glitch. The card's frame only slides up (transform); its content fades in.
 * - Other targets (titles, the navy panel) slide and fade.
 * Only transform and opacity animate, inline styles are cleared at the end, and anything off
 * screen is left alone.
 */
function rise(elements: HTMLElement[]) {
  const visible = elements.filter(inView).slice(0, MAX_ANIMATED);
  if (!visible.length) return;
  const each = Math.min(STEP, MAX_STAGGER / visible.length);
  visible.forEach((el, i) => {
    const delay = i * each;
    if (el.classList.contains("glass")) {
      gsap.fromTo(el, { y: 22 }, { y: 0, duration: 0.55, delay, ease: "power3.out", force3D: true, clearProps: "transform", overwrite: "auto" });
      const content = Array.from(el.children).filter((c) => !c.classList.contains("glass")) as HTMLElement[];
      if (content.length) {
        gsap.fromTo(
          content,
          { opacity: 0, y: 8 },
          { opacity: 1, y: 0, duration: 0.45, delay: delay + 0.08, ease: "power2.out", force3D: true, clearProps: "opacity,transform", overwrite: "auto" },
        );
      }
    } else {
      gsap.fromTo(
        el,
        { opacity: 0, y: 16 },
        { opacity: 1, y: 0, duration: 0.5, delay, ease: "power3.out", force3D: true, clearProps: "opacity,transform", overwrite: "auto" },
      );
    }
  });
}

/**
 * Entrance animation for every page. On each route change the title and cards rise in one after
 * another. Most pages render their cards only when the API answers, so a MutationObserver also
 * animates targets that mount later (each batch staggers from its own start). The start state is
 * set before the browser paints, so nothing flashes; reduced motion turns it all off.
 */
export function usePageReveal(rootRef: RefObject<HTMLElement | null>, routeKey: string) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || reducedMotion()) return;
    const seen = new WeakSet<Element>();

    const collect = (scope: ParentNode): HTMLElement[] => {
      const found: Element[] = [];
      if (scope instanceof Element && scope.matches(TARGETS)) found.push(scope);
      scope.querySelectorAll(TARGETS).forEach((el) => found.push(el));
      const fresh = found.filter((el) => !seen.has(el) && root.contains(el));
      fresh.forEach((el) => seen.add(el));
      return outermost(fresh, root);
    };

    rise(collect(root));

    const observer = new MutationObserver((mutations) => {
      const batch: HTMLElement[] = [];
      for (const m of mutations) m.addedNodes.forEach((node) => node instanceof Element && batch.push(...collect(node)));
      rise(outermost(batch, root));
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [rootRef, routeKey]);
}
