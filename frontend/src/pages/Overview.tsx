import { ArrowRight, ArrowUpRight, ChevronRight, FlaskConical, Gauge, History, Info, Radio, ShieldCheck, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { useOverview } from "../api/hooks";
import type { Overview } from "../api/types";
import { AssessmentRow } from "../components/AssessmentRow";
import { ColumnChart, LineChart } from "../components/charts";
import { StreamControls } from "../components/StreamControls";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { Card, CardHeader, PageHeader, cx } from "../components/ui";
import { formatCompactMoney, formatDateTime, formatDay, formatInt, formatMoney } from "../lib/format";

function share(part: number, total: number): string {
  return total ? `${((part / total) * 100).toFixed(1)}%` : "0%";
}

/** Round frosted action, as in Payno's "Quick Actions". Each one opens an existing page. */
function QuickAction({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  return (
    <Link to={to} className="group flex flex-col items-center gap-2 text-center text-[13px] text-label-2 hover:text-navy">
      <span className="glass-pill grid size-14 place-items-center rounded-full text-navy transition-transform group-hover:-translate-y-0.5">
        {children}
      </span>
      {label}
    </Link>
  );
}

/** Small figure card in the style of Payno's "Total Revenue / Monthly Expense" tiles. */
function MiniStat({ label, value, chip, chipTone, hint, dot }: {
  label: string;
  value: string;
  chip: string;
  chipTone: "permit" | "verify" | "block" | "evidence";
  hint?: string;
  dot: string;
}) {
  const tones = {
    permit: "bg-permit-soft text-permit-ink",
    verify: "bg-verify-soft text-verify-ink",
    block: "bg-block-soft text-block-ink",
    evidence: "bg-evidence-soft text-evidence",
  };
  return (
    <Card className="flex min-h-[132px] flex-col justify-between p-5">
      <div className="flex items-center gap-1.5 text-[13px] text-label-2">
        <span aria-hidden className={cx("size-2 shrink-0 rounded-full", dot)} />
        {label}
      </div>
      <div>
        <div className="flex items-end justify-between gap-2">
          <span className="tabular font-display text-[30px] leading-none font-light tracking-[-0.03em] text-navy">{value}</span>
          <span className={cx("tabular rounded-full px-2 py-0.5 text-[11px] font-medium", tones[chipTone])}>{chip}</span>
        </div>
        {hint ? <p className="mt-1.5 text-[12px] text-label-2">{hint}</p> : null}
      </div>
    </Card>
  );
}

/** Navy panel echoing Payno's card visual; carries the same four decision counts and shares. */
function DecisionMixPanel({ totals }: { totals: Overview["totals"] }) {
  const parts = [
    { key: "p", label: "Permitted", value: totals.permitted, swatch: "bg-[#7fd6a4]" },
    { key: "v", label: "Needs verification", value: totals.needs_verification, swatch: "bg-[#ffc46b]" },
    { key: "b", label: "Preventive block", value: totals.preventive_blocks, swatch: "bg-[#ff8a80]" },
    { key: "e", label: "Confirmed evidence", value: totals.confirmed_evidence_blocks, swatch: "bg-white" },
  ];
  const total = parts.reduce((sum, p) => sum + p.value, 0) || 1;
  return (
    <section
      data-reveal
      aria-labelledby="decision-mix-title"
      className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#5a73a3] via-[#34497a] to-[#1d2c52] p-6 text-white shadow-[0_24px_48px_-24px_rgb(39_59_105/0.9),0_0_0_1px_rgb(255_255_255/0.25)]"
    >
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-white/15 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-10 size-56 rounded-full bg-[#9fb3da]/25 blur-3xl" />
      <div className="relative">
        <div className="flex items-start justify-between">
          <h2 id="decision-mix-title" className="text-[17px] font-normal">Decision mix</h2>
          <ShieldCheck aria-hidden className="size-6 text-white/70" strokeWidth={1.6} />
        </div>
        <p className="mt-5 text-[13px] text-white/70">Permitted share</p>
        <p className="tabular font-display text-[40px] leading-none font-light tracking-[-0.03em]">{share(totals.permitted, total)}</p>
        <div
          role="img"
          aria-label={parts.map((p) => `${p.label} ${p.value}`).join(", ")}
          className="mt-5 flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-white/15"
        >
          {parts.map((p) => (p.value ? <div key={p.key} className={p.swatch} style={{ width: `${(p.value / total) * 100}%`, minWidth: 3 }} /> : null))}
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5">
          {parts.map((p) => (
            <li key={p.key} className="min-w-0 text-[13px]">
              <div className="flex items-center gap-1.5 leading-tight text-white/75">
                <span aria-hidden className={cx("size-2 shrink-0 rounded-full", p.swatch)} />
                <span>{p.label}</span>
              </div>
              <div className="tabular mt-0.5 font-medium">
                {p.value.toLocaleString("en-IE")} <span className="font-normal text-white/65">· {((p.value / total) * 100).toFixed(1)}%</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function VolumeTile({ label, value, exact, dot, hint }: { label: string; value: string; exact?: string; dot: string; hint?: string }) {
  return (
    <div className="rounded-[18px] bg-white/55 px-4 py-3.5 shadow-[0_0_0_1px_rgb(255_255_255/0.85)]">
      <div className="flex items-center gap-1.5 text-[13px] text-label-2">
        <span aria-hidden className={cx("size-2 shrink-0 rounded-full", dot)} />
        {label}
      </div>
      <div className="tabular mt-1.5 font-display text-[28px] leading-none font-light tracking-[-0.03em] text-navy">{value}</div>
      {exact || hint ? <p className="tabular mt-1 text-[12px] text-label-2">{exact ?? hint}</p> : null}
    </div>
  );
}

export function OverviewPage() {
  const { data, error, isPending, refetch } = useOverview();
  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={data ? `Simulation time ${formatDateTime(data.simulation_time)}` : "Assessments, decisions, and the review queue"}
        action={<StreamControls compact />}
      />
      {isPending ? (
        <Card><LoadingState rows={6} /></Card>
      ) : error ? (
        <Card><ErrorState error={error} onRetry={() => void refetch()} /></Card>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-5 xl:grid-cols-12">
            {/* Hero: the headline figure and quick actions, like Payno's "Available Balance". */}
            <Card className="flex flex-col p-6 xl:col-span-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 text-[14px] text-label-2">
                  <span className="glass-pill grid size-9 place-items-center rounded-full text-navy">
                    <Gauge aria-hidden className="size-[18px]" strokeWidth={1.8} />
                  </span>
                  Assessed requests
                </div>
                <Link
                  to="/transactions"
                  aria-label="Open all transactions"
                  className="grid size-10 place-items-center rounded-full bg-navy text-white shadow-[0_8px_18px_-8px_rgb(39_59_105/0.9)] hover:bg-navy-800"
                >
                  <ArrowUpRight aria-hidden className="size-[18px]" />
                </Link>
              </div>
              <p className="tabular mt-7 font-display text-[56px] leading-none font-light tracking-[-0.04em] text-navy">
                {formatInt(data.totals.assessed)}
              </p>
              <Link
                to="/live"
                className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/60 px-3 py-1.5 text-[12px] text-label-2 shadow-[0_0_0_1px_rgb(255_255_255/0.9)] hover:text-navy"
              >
                <Info aria-hidden className="size-3.5 shrink-0" />
                <span>
                  {formatInt(data.totals.baseline)} history ·{" "}
                  <span className="font-medium text-navy">{formatInt(data.totals.simulations)} simulated this session</span>
                </span>
                <ChevronRight aria-hidden className="size-3.5 shrink-0" />
              </Link>
              <div className="mt-auto pt-8">
              <p className="mb-4 text-[14px] text-navy">Quick actions</p>
              <div className="grid grid-cols-4 gap-2">
                <QuickAction to="/simulator" label="Simulate"><FlaskConical aria-hidden className="size-5" strokeWidth={1.7} /></QuickAction>
                <QuickAction to="/live" label="Live feed"><Radio aria-hidden className="size-5" strokeWidth={1.7} /></QuickAction>
                <QuickAction to="/transactions?review_status=pending&sort=risk_desc" label="Review"><History aria-hidden className="size-5" strokeWidth={1.7} /></QuickAction>
                <QuickAction to="/accounts" label="Accounts"><Users aria-hidden className="size-5" strokeWidth={1.7} /></QuickAction>
              </div>
              </div>
            </Card>

            {/* Four decision tiles. */}
            <div className="grid grid-cols-2 gap-5 xl:col-span-4">
              <MiniStat label="Permitted" value={formatInt(data.totals.permitted)} chip={share(data.totals.permitted, data.totals.assessed)} chipTone="permit" dot="bg-permit" />
              <MiniStat
                label="Needs verification"
                value={formatInt(data.totals.needs_verification)}
                chip={share(data.totals.needs_verification, data.totals.assessed)}
                chipTone="verify"
                dot="bg-verify"
                hint={`${formatInt(data.totals.awaiting_review)} awaiting review`}
              />
              <MiniStat label="Preventive risk blocks" value={formatInt(data.totals.preventive_blocks)} chip={share(data.totals.preventive_blocks, data.totals.assessed)} chipTone="block" dot="bg-block" />
              <MiniStat label="Confirmed-evidence blocks" value={formatInt(data.totals.confirmed_evidence_blocks)} chip={share(data.totals.confirmed_evidence_blocks, data.totals.assessed)} chipTone="evidence" dot="bg-evidence" />
            </div>

            {/* Payment volume, laid out like Payno's "Send Money" panel. */}
            <Card className="flex flex-col xl:col-span-3">
              <CardHeader title="Payment volume" subtitle="Simulated outcomes only; no funds move" />
              <div className="flex flex-1 flex-col gap-3 px-5 pb-5">
                <VolumeTile label="Completed (permitted or approved)" value={formatCompactMoney(data.volumes.completed)} exact={formatMoney(data.volumes.completed)} dot="bg-permit" />
                <VolumeTile label="Held for verification" value={formatCompactMoney(data.volumes.pending_verification)} dot="bg-verify" />
                <VolumeTile label="Blocked or rejected attempts" value={formatCompactMoney(data.volumes.blocked_attempts)} hint="Excluded from completed totals" dot="bg-block" />
              </div>
            </Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-12">
            <Card className="xl:col-span-6">
              <CardHeader title="Daily verifications and blocks" subtitle="Requests per day that were not simply permitted" />
              <div className="px-6 pb-6">
                <ColumnChart
                  title="Verifications and blocks per day"
                  columns={data.trend.map((d) => ({ label: formatDay(d.date), values: { verify: d.verify, block: d.block } }))}
                  series={[
                    { key: "verify", label: "Needs verification", swatch: "bg-verify" },
                    { key: "block", label: "Blocked", swatch: "bg-block" },
                  ]}
                  xLabels={data.trend.length ? [formatDay(data.trend[0].date), formatDay(data.trend[data.trend.length - 1].date)] : undefined}
                />
              </div>
            </Card>
            <Card className="xl:col-span-3">
              <CardHeader title="Mean anomaly risk per day" subtitle="Average 0–100 index across assessed requests" />
              <div className="px-6 pb-6">
                <LineChart
                  title="Mean anomaly risk per day"
                  points={data.trend.map((d) => ({ label: formatDay(d.date), value: d.mean_risk }))}
                  yMax={100}
                  xLabels={data.trend.length ? [formatDay(data.trend[0].date), formatDay(data.trend[data.trend.length - 1].date)] : undefined}
                />
              </div>
            </Card>
            <div className="xl:col-span-3">
              <DecisionMixPanel totals={data.totals} />
            </div>
          </div>

          <div className="grid gap-5 xl:grid-cols-12">
            <Card className="xl:col-span-6">
              <CardHeader
                title="Review queue"
                subtitle="Highest-risk requests awaiting an analyst"
                action={<Link className="inline-flex items-center gap-1 text-[13px] text-label-2 hover:text-navy" to="/transactions?review_status=pending&sort=risk_desc">All pending <ArrowRight aria-hidden className="size-3.5" /></Link>}
              />
              {data.review_queue.length ? (
                <ul>{data.review_queue.map((item) => <AssessmentRow key={item.request_id} item={item} compact />)}</ul>
              ) : (
                <EmptyState title="Nothing to review">Requests that need verification will appear here.</EmptyState>
              )}
            </Card>
            <Card className="xl:col-span-6">
              <CardHeader
                title="Recent activity"
                action={<Link className="inline-flex items-center gap-1 text-[13px] text-label-2 hover:text-navy" to="/live">Live transfers <ArrowRight aria-hidden className="size-3.5" /></Link>}
              />
              <ul>{data.recent.map((item) => <AssessmentRow key={item.request_id} item={item} compact />)}</ul>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
