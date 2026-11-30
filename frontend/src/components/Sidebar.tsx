import { gsap } from "gsap";
import { BarChart3, ChevronRight, FlaskConical, History, LayoutDashboard, ListFilter, Radio, Users, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { useStreamStatus } from "../api/hooks";
import { cx } from "./ui";

interface NavEntry {
  to: string;
  label: string;
  Icon: LucideIcon;
  end?: boolean;
  live?: boolean;
}

/** Navigation grouped by what the analyst is doing; every page stays where it was. */
export const NAV_GROUPS: { title: string; items: NavEntry[] }[] = [
  {
    title: "Monitor",
    items: [
      { to: "/", label: "Overview", Icon: LayoutDashboard, end: true },
      { to: "/live", label: "Live Transfers", Icon: Radio, live: true },
      { to: "/transactions", label: "Transactions", Icon: ListFilter },
    ],
  },
  {
    title: "Investigate",
    items: [
      { to: "/accounts", label: "Accounts", Icon: Users },
      { to: "/history", label: "Review History", Icon: History },
    ],
  },
  {
    title: "Model",
    items: [
      { to: "/simulator", label: "Simulator", Icon: FlaskConical },
      { to: "/algorithms", label: "Algorithm Results", Icon: BarChart3 },
    ],
  },
];

export const NAV = NAV_GROUPS.flatMap((g) => g.items);

const reducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function isActive(entry: NavEntry, pathname: string): boolean {
  if (entry.end) return pathname === entry.to;
  return pathname === entry.to || pathname.startsWith(`${entry.to}/`);
}

/** A small pulse when the backend stream is producing; still when it is stopped. */
function LivePulse({ running }: { running: boolean }) {
  return (
    <span aria-hidden className="relative grid size-2.5 place-items-center">
      {running ? <span className="absolute inset-0 animate-ping rounded-full bg-permit/60" /> : null}
      <span className={cx("relative size-2 rounded-full", running ? "bg-permit" : "bg-label-2/50")} />
    </span>
  );
}

/**
 * Grouped navigation with a frosted indicator that glides (with a slight elastic overshoot) to the
 * active page. Icons, labels and the trailing chevron sit on fixed columns, so every row is
 * symmetric. Rows slide in once on load (GSAP); reduced motion skips both animations.
 */
export function NavItems({ onNavigate, animateIn = false, rail = false }: { onNavigate?: () => void; animateIn?: boolean; rail?: boolean }) {
  const { pathname } = useLocation();
  const wrap = useRef<HTMLDivElement>(null);
  const links = useRef(new Map<string, HTMLAnchorElement>());
  const [pill, setPill] = useState<{ top: number; height: number } | null>(null);
  const [ready, setReady] = useState(false);
  const stream = useStreamStatus();
  const running = stream.data?.running ?? false;

  const active = NAV.find((entry) => isActive(entry, pathname));

  const measure = useCallback(() => {
    const box = wrap.current;
    const el = active ? links.current.get(active.to) : undefined;
    if (!box || !el) return setPill(null);
    const a = box.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    setPill({ top: b.top - a.top, height: b.height });
  }, [active]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const box = wrap.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(box);
    // Let the first position land without a glide; later route changes animate.
    const id = window.requestAnimationFrame(() => setReady(true));
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(id);
    };
  }, [measure]);

  useEffect(() => {
    const box = wrap.current;
    if (!animateIn || !box || reducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-nav-reveal]", {
        x: -16,
        opacity: 0,
        duration: 0.55,
        ease: "power3.out",
        stagger: 0.05,
        delay: 0.35,
        clearProps: "transform,opacity",
      });
    }, box);
    return () => ctx.revert();
  }, [animateIn]);

  // Rail mode (desktop): a narrow column of circles that widens while the sidebar is hovered or
  // focused. Labels fade in with the width; the gliding indicator follows the row it sits on.
  const reveal = rail
    ? "opacity-0 -translate-x-2 transition-[opacity,transform] duration-200 group-hover/aside:translate-x-0 group-hover/aside:opacity-100 group-hover/aside:delay-100 group-has-[:focus-visible]/aside:translate-x-0 group-has-[:focus-visible]/aside:opacity-100"
    : "";

  return (
    <div ref={wrap} className="relative">
      {pill ? (
        <span
          aria-hidden
          className={cx(
            "pointer-events-none absolute inset-x-0 top-0 bg-white/85 shadow-[inset_0_1px_0_rgb(255_255_255),0_0_0_1px_rgb(255_255_255/0.95),0_12px_26px_-14px_rgb(39_59_105/0.55)]",
            rail ? "rounded-full" : "rounded-[18px]",
            ready && "transition-[transform,height] duration-500 ease-[cubic-bezier(0.34,1.4,0.5,1)] motion-reduce:transition-none",
          )}
          style={{ transform: `translateY(${pill.top}px)`, height: pill.height }}
        />
      ) : null}
      {NAV_GROUPS.map((group, gi) => (
        <div key={group.title} className={cx(gi > 0 && "mt-5")}>
          <ul className="space-y-1.5">
            {group.items.map((entry) => {
              const on = entry === active;
              const live = entry.live ? <LivePulse running={running} /> : null;
              return (
                <li key={entry.to} data-nav-reveal>
                  <NavLink
                    to={entry.to}
                    end={entry.end}
                    onClick={onNavigate}
                    title={rail ? entry.label : undefined}
                    ref={(el) => {
                      if (el) links.current.set(entry.to, el);
                      else links.current.delete(entry.to);
                    }}
                    className={cx(
                      "group relative flex min-h-12 items-center gap-3 overflow-hidden text-[15px] transition-colors",
                      rail ? "rounded-full pr-4" : "rounded-[18px] pr-3 pl-1.5",
                      on ? "font-medium text-navy" : "text-label-2 hover:bg-white/35 hover:text-navy",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cx(
                        "relative grid shrink-0 place-items-center rounded-full transition-[background-color,color,box-shadow,transform] duration-300",
                        rail ? "size-12" : "size-9",
                        on
                          ? rail
                            ? "text-navy"
                            : "bg-navy text-white shadow-[0_8px_16px_-8px_rgb(39_59_105/0.9)]"
                          : rail
                            ? "glass-pill text-label-2 group-hover:scale-105 group-hover:text-navy"
                            : "bg-navy/[0.06] text-navy group-hover:scale-105 group-hover:bg-white/70",
                      )}
                    >
                      <entry.Icon
                        className={cx("transition-transform duration-300 group-hover:-rotate-6", rail ? "size-5" : "size-[18px]")}
                        strokeWidth={on ? 2.2 : 1.8}
                        fill={on && rail ? "currentColor" : "none"}
                        fillOpacity={on && rail ? 0.12 : 0}
                      />
                      {rail && live ? <span className="absolute top-1.5 right-1.5">{live}</span> : null}
                    </span>
                    <span className={cx("min-w-0 flex-1 truncate whitespace-nowrap", reveal)}>{entry.label}</span>
                    <span aria-hidden className={cx("grid w-4 shrink-0 place-items-center", reveal)}>
                      {entry.live && !rail ? (
                        live
                      ) : (
                        <ChevronRight
                          className={cx(
                            "size-4 transition-[opacity,transform] duration-300",
                            on ? "translate-x-0 opacity-70" : "-translate-x-1.5 opacity-0 group-hover:translate-x-0 group-hover:opacity-50",
                          )}
                        />
                      )}
                    </span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/**
 * Bottom capsule: the live stream at a glance. In the rail it is a circle with a small equaliser
 * that moves while the stream runs; the text slides in when the sidebar widens.
 */
export function StreamCapsule({ rail = false }: { rail?: boolean }) {
  const stream = useStreamStatus();
  const status = stream.data;
  const running = status?.running ?? false;
  const reveal = rail
    ? "opacity-0 -translate-x-2 transition-[opacity,transform] duration-200 group-hover/aside:translate-x-0 group-hover/aside:opacity-100 group-hover/aside:delay-100 group-has-[:focus-visible]/aside:translate-x-0 group-has-[:focus-visible]/aside:opacity-100"
    : "";
  return (
    <Link
      to="/live"
      title={rail ? (running ? "Stream running" : "Stream paused") : undefined}
      className={cx(
        "group flex items-center gap-3 overflow-hidden transition-colors",
        rail ? "rounded-full pr-3 hover:bg-white/45" : "rounded-[18px] bg-white/45 px-3 py-2.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.9),0_0_0_1px_rgb(255_255_255/0.7)] hover:bg-white/70",
      )}
    >
      <span aria-hidden className={cx("flex shrink-0 items-end justify-center gap-[3px]", rail ? "glass-pill size-12 rounded-full pb-[15px]" : "h-5")}>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cx("w-[3px] rounded-full", running ? "sf-eq bg-navy-800" : "h-1.5 bg-label-2/40")}
            style={running ? { animationDelay: `${i * 0.15}s` } : undefined}
          />
        ))}
      </span>
      <span className={cx("min-w-0 flex-1 whitespace-nowrap", reveal)}>
        <span className="block text-[13px] font-medium text-navy">{status ? (running ? "Stream running" : "Stream paused") : "Stream status"}</span>
        <span className="tabular block truncate text-[12px] text-label-2">
          {status ? `${status.produced.toLocaleString("en-IE")} simulated` : "Connecting…"}
        </span>
      </span>
      <ChevronRight aria-hidden className={cx("size-4 shrink-0 text-label-2 transition-transform group-hover:translate-x-0.5", reveal)} />
    </Link>
  );
}
