import {
  Activity,
  BarChart3,
  FlaskConical,
  History,
  LayoutDashboard,
  ListFilter,
  Menu,
  Radio,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router";
import { cx } from "./ui";

export const NAV = [
  { to: "/", label: "Overview", Icon: LayoutDashboard, end: true },
  { to: "/live", label: "Live Transfers", Icon: Radio },
  { to: "/transactions", label: "Transactions", Icon: ListFilter },
  { to: "/accounts", label: "Accounts", Icon: Users },
  { to: "/history", label: "Review History", Icon: History },
  { to: "/simulator", label: "Simulator", Icon: FlaskConical },
  { to: "/algorithms", label: "Algorithm Results", Icon: BarChart3 },
];

function Wordmark() {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden
        className="grid size-11 place-items-center rounded-full bg-gradient-to-br from-[#4a6494] via-navy to-[#1b2a4f] text-white shadow-[0_0_0_3px_rgb(255_255_255/0.85),0_10px_22px_-8px_rgb(39_59_105/0.75)]"
      >
        <Activity className="size-5" strokeWidth={2.2} />
      </span>
      <span className="font-display text-[25px] font-light tracking-[-0.03em] text-navy">SecFlow</span>
    </div>
  );
}

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ul className="space-y-1.5">
      {NAV.map(({ to, label, Icon, end }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cx(
                "group flex min-h-12 items-center gap-3 rounded-full py-1.5 pr-4 pl-1.5 text-[15px] transition-colors",
                isActive
                  ? "bg-white/75 font-medium text-navy shadow-[0_0_0_1px_rgb(255_255_255/0.9),0_8px_20px_-12px_rgb(39_59_105/0.45)]"
                  : "text-label-2 hover:bg-white/45 hover:text-navy",
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  aria-hidden
                  className={cx(
                    "grid size-9 shrink-0 place-items-center rounded-full transition-colors",
                    isActive ? "bg-navy text-white shadow-[0_6px_14px_-6px_rgb(39_59_105/0.8)]" : "glass-pill text-navy",
                  )}
                >
                  <Icon className="size-[17px]" strokeWidth={1.9} />
                </span>
                {label}
              </>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[272px_1fr] lg:gap-2 lg:p-4">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <aside className="glass sticky top-4 hidden h-[calc(100dvh-2rem)] flex-col rounded-[30px] px-4 py-6 lg:flex">
        <div className="px-2 pb-8">
          <Wordmark />
        </div>
        <nav aria-label="Main">
          <NavItems />
        </nav>
        <p className="mt-auto rounded-[18px] bg-white/45 px-4 py-3 text-[12px] leading-snug text-label-2 shadow-[0_0_0_1px_rgb(255_255_255/0.8)]">
          Simulated payments only.
          <br />
          No real funds move.
        </p>
      </aside>

      <header className="glass sticky top-0 z-30 flex items-center justify-between rounded-b-[22px] px-4 py-2.5 lg:hidden">
        <Wordmark />
        <button
          type="button"
          aria-label="Open navigation"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="glass-pill grid size-11 place-items-center rounded-full text-navy"
        >
          <Menu aria-hidden className="size-6" />
        </button>
      </header>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button type="button" aria-label="Close navigation" className="absolute inset-0 bg-[#1c2a4a]/25 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <nav aria-label="Main" className="absolute inset-x-0 top-0 rounded-b-[26px] bg-surface-solid/95 px-3 pt-3 pb-5 shadow-xl backdrop-blur-2xl">
            <div className="mb-3 flex items-center justify-between px-1">
              <Wordmark />
              <button ref={closeRef} type="button" aria-label="Close navigation" onClick={() => setOpen(false)} className="glass-pill grid size-11 place-items-center rounded-full text-navy">
                <X aria-hidden className="size-6" />
              </button>
            </div>
            <NavItems onNavigate={() => setOpen(false)} />
          </nav>
        </div>
      ) : null}

      <main id="main" className="min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
        <div className="mx-auto max-w-[1240px]">{children}</div>
      </main>
    </div>
  );
}
