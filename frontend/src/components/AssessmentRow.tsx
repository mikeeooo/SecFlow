import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import type { AssessmentSummary } from "../api/types";
import { formatDateTime, formatMoney, formatScheme } from "../lib/format";
import { BadgeSlot, DecisionBadge } from "./DecisionBadge";
import { ComponentMiniBar } from "./RiskComposition";
import { cx } from "./ui";

const AVATAR_TINTS = [
  "from-[#405881] to-[#273b69]",
  "from-[#7b93bd] to-[#405881]",
  "from-[#a9b9d6] to-[#6f86b0]",
  "from-[#5c74a3] to-[#2f467a]",
];

/** Initials in a soft navy disc: gives each row a face, like a banking feed, without inventing photos. */
export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  const tint = AVATAR_TINTS[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_TINTS.length];
  return (
    <span
      aria-hidden
      className={cx(
        "grid shrink-0 place-items-center rounded-full bg-gradient-to-br font-medium text-white shadow-[0_0_0_2px_rgb(255_255_255/0.9),0_6px_14px_-6px_rgb(39_59_105/0.6)]",
        tint,
        size === "lg" ? "size-14 text-[18px]" : "size-10 text-[13px]",
      )}
    >
      {initials}
    </span>
  );
}

/** Two-line list row: who and how much first, then when, risk, and decision. Names lead; IDs are secondary. */
export function AssessmentRow({ item, highlight, compact }: { item: AssessmentSummary; highlight?: boolean; compact?: boolean }) {
  const reviewed =
    item.review_status === "approved" ? " · approved after review" : item.review_status === "rejected" ? " · rejected after review" : "";
  return (
    <li className={cx("border-b border-separator last:border-0", highlight && "sf-arrive")}>
      <Link
        to={`/investigations/${encodeURIComponent(item.request_id)}`}
        className="flex items-center gap-3.5 px-6 py-3.5 transition-colors hover:bg-white/50"
      >
        <Avatar name={item.sender.name} />
        <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
        <p className="truncate text-[15px] font-medium">
          {item.sender.name} <span className="text-label-2">→</span> {item.recipient.name}
        </p>
        <p className="tabular text-right text-[15px] font-medium text-navy">{formatMoney(item.amount)}</p>
        <p className="tabular truncate text-[12px] text-label-2">
          {formatDateTime(item.event_time)}
          {` · ${formatScheme(item.payment_scheme)}`}
          {compact ? "" : ` · ${item.request_id}`}
          {reviewed}
        </p>
        <div className="flex items-center justify-end gap-3">
          {!compact ? (
            <span className="hidden sm:block">
              <ComponentMiniBar contributions={item.contributions} score={item.risk_score} />
            </span>
          ) : null}
          <span className="flex items-center gap-1">
            <BadgeSlot><DecisionBadge label={item.decision_label} size="sm" /></BadgeSlot>
            <ChevronRight aria-hidden className="size-4 text-label-2" />
          </span>
        </div>
        </div>
      </Link>
    </li>
  );
}
