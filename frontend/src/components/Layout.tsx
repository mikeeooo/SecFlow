import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import { NavItems, StreamCapsule } from "./Sidebar";
import { usePageReveal } from "./usePageReveal";
import { Wordmark } from "./Wordmark";

export function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const closeRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  usePageReveal(mainRef, location.pathname);

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-dvh overflow-x-clip lg:py-4 lg:pr-4 lg:pl-[116px]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      {/*
        Payno-style rail: a column of circles that widens on hover (or keyboard focus) to show the
        labels. The rail itself is fixed (cheap to widen); the page's left margin grows by the same
        180px with the same timing, so the content narrows and moves right with it. Headers and
        toolbars are built not to wrap at desktop widths, so controls keep their row while it does.
      */}
      <aside className="group/aside peer/aside glass fixed top-4 bottom-4 left-4 z-40 hidden w-[84px] flex-col overflow-hidden rounded-[30px] px-[18px] py-5 transition-[width] delay-150 duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] [contain:layout_paint] has-[:focus-visible]:w-[264px] hover:w-[264px] hover:delay-75 motion-reduce:transition-none lg:flex">
        <Wordmark rail />
        <div aria-hidden className="mt-5 mb-4 h-px bg-gradient-to-r from-transparent via-navy/15 to-transparent" />
        <nav aria-label="Main" className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
          <NavItems animateIn rail />
        </nav>
        <div className="pt-4">
          <StreamCapsule rail />
        </div>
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

      <main id="main" className="min-w-0 px-4 py-6 transition-[margin-left] delay-150 duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] sm:px-6 motion-reduce:transition-none lg:px-6 lg:py-3 lg:peer-hover/aside:ml-[180px] lg:peer-hover/aside:delay-75 lg:peer-has-[:focus-visible]/aside:ml-[180px]">
        <div ref={mainRef} className="mx-auto max-w-[1240px]">{children}</div>
      </main>
    </div>
  );
}
