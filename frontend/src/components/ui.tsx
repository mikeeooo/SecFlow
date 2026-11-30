import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function Card({
  children,
  className,
  as: Tag = "section",
  ...rest
}: HTMLAttributes<HTMLElement> & { children: ReactNode; className?: string; as?: "section" | "div" | "article" }) {
  return (
    <Tag {...rest} className={cx("glass rounded-[24px]", className)}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5 pb-3 lg:flex-nowrap">
      <div className="min-w-0 lg:flex-1">
        <h2 className="text-[17px] font-normal tracking-[-0.01em] text-navy">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-[13px] text-label-2">{subtitle}</p> : null}
      </div>
      {action ? <div className="lg:shrink-0">{action}</div> : null}
    </header>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div data-page-header className="mb-7 flex flex-wrap items-end justify-between gap-4 lg:flex-nowrap">
      <div className="min-w-0 lg:flex-1">
        <h1 className="font-display text-[32px] leading-[1.05] font-light tracking-[-0.03em] text-navy sm:text-[40px]">{title}</h1>
        {subtitle ? <p className="mt-2 max-w-3xl text-[15px] text-label-2">{subtitle}</p> : null}
      </div>
      {action ? <div className="lg:shrink-0">{action}</div> : null}
    </div>
  );
}

type Variant = "primary" | "secondary" | "plain" | "destructive";

export function Button({ variant = "secondary", className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const styles: Record<Variant, string> = {
    primary:
      "bg-navy text-white shadow-[0_8px_20px_-10px_rgb(39_59_105/0.8)] hover:bg-navy-800 disabled:opacity-50",
    secondary: "glass-pill text-navy hover:bg-white disabled:opacity-50",
    plain: "text-accent hover:bg-accent-soft disabled:opacity-50",
    destructive:
      "bg-block-strong text-white shadow-[0_8px_20px_-10px_rgb(196_55_43/0.8)] hover:brightness-110 disabled:opacity-50",
  };
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-4.5 text-[14px] font-medium transition-[background-color,filter] disabled:cursor-not-allowed",
        styles[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = "md",
  stretch = false,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  size?: "sm" | "md";
  stretch?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx("max-w-full overflow-x-auto rounded-full bg-surface-2 p-1", stretch ? "flex w-full" : "inline-flex")}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cx(
              "shrink-0 rounded-full font-medium whitespace-nowrap transition-colors",
              stretch && "flex-1",
              size === "sm" ? "min-h-7 px-3 text-[13px]" : "min-h-8 px-3.5 text-[14px]",
              selected ? "bg-white text-navy shadow-[0_2px_8px_-2px_rgb(39_59_105/0.25)]" : "text-label-2 hover:text-navy",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Large light figure in navy, as in Payno. Status is carried by a small coloured dot beside the label
 * rather than by colouring the number, so the figures stay calm and readable.
 */
export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "permit" | "verify" | "block" | "evidence" }) {
  const dot = tone ? { permit: "bg-permit", verify: "bg-verify", block: "bg-block", evidence: "bg-evidence" }[tone] : null;
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[13px] text-label-2">
        {dot ? <span aria-hidden className={cx("size-2 shrink-0 rounded-full", dot)} /> : null}
        {label}
      </div>
      <div className="tabular mt-2 font-display text-[30px] leading-none font-light tracking-[-0.03em] text-navy">{value}</div>
      {hint ? <div className="mt-1.5 text-[12px] text-label-2">{hint}</div> : null}
    </div>
  );
}

export function KeyValue({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <div className="@container">
    <dl className="grid grid-cols-1 gap-x-6 @lg:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className="flex items-baseline justify-between gap-4 border-b border-separator py-2.5 last:border-0 @lg:[&:nth-last-child(2)]:border-0">
          <dt className="text-[13px] text-label-2">{item.label}</dt>
          <dd className="tabular min-w-0 truncate text-right text-[14px] font-medium">{item.value}</dd>
        </div>
      ))}
    </dl>
    </div>
  );
}

export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "verify" | "block" | "evidence" | "permit" }) {
  const tones = {
    neutral: "bg-white/70 text-label-2 shadow-[0_0_0_1px_var(--sf-separator)]",
    accent: "bg-accent-soft text-accent",
    verify: "bg-verify-soft text-verify-ink",
    block: "bg-block-soft text-block-ink",
    evidence: "bg-evidence-soft text-evidence",
    permit: "bg-permit-soft text-permit-ink",
  };
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium", tones[tone])}>{children}</span>;
}

export const inputClass =
  "min-h-11 w-full rounded-[14px] border border-white/90 bg-white/70 px-3.5 text-[15px] text-label shadow-[0_1px_2px_rgb(39_59_105/0.06)] placeholder:text-label-2 focus:border-navy-800 focus:bg-white focus:outline-none focus-visible:outline-2 focus-visible:outline-accent";

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] text-label-2">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="mt-1 text-[13px] text-block-ink">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-[12px] text-label-2">{hint}</p>
      ) : null}
    </div>
  );
}
