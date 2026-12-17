import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, Ref } from 'react';
import { IconSparkle, IconChevronLeft, IconCheck } from './icons';
import type { SaveState } from '@/lib/useSaveAction';
import { useGoBack } from '@/lib/nav';
import { useAnimateChanges } from '@/lib/useArrival';

/* --------------------------------- Button -------------------------------- */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand-500 text-white hover:bg-brand-600 active:bg-brand-700',
  accent: 'bg-accent-500 text-white hover:bg-accent-600',
  secondary: 'surface-sunken hairline border hover:brightness-95',
  ghost: 'hover:surface-sunken',
  danger: 'bg-red-600 text-white hover:bg-red-700',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  full?: boolean;
  size?: 'sm' | 'md' | 'lg';
  /** React 19 takes a ref as an ordinary prop — no forwardRef wrapper needed. */
  ref?: Ref<HTMLButtonElement>;
}

export function Button({
  variant = 'primary',
  full,
  size = 'md',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const sizes = {
    sm: 'px-3 py-1.5 text-[13px] rounded-lg',
    md: 'px-4 py-2.5 text-sm rounded-xl',
    lg: 'px-5 py-3.5 text-[15px] rounded-2xl',
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-150 enabled:active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-45 ${VARIANTS[variant]} ${sizes[size]} ${full ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * A Button that answers the save it started.
 *
 * The label, a spinner and a "✓ Saved" tick are stacked in one grid cell and
 * cross-faded, so the button keeps its width through every state instead of
 * jumping as the text changes. Pair it with `useSaveAction`:
 *
 *   const save = useSaveAction(() => setWeight(...));
 *   <SaveButton state={save.state} onClick={() => save.run()}>Save</SaveButton>
 *
 * While the tick shows, the button stays green even if the caller disables it
 * (the value now matches what was saved) — a confirmation that greys itself
 * out reads as a failure.
 */
export function SaveButton({
  state,
  savedLabel = 'Saved',
  children,
  disabled,
  onClick,
  className = '',
  ...rest
}: ButtonProps & { state: SaveState; savedLabel?: string }) {
  const saved = state === 'saved';
  const layer = 'col-start-1 row-start-1 flex items-center justify-center gap-2 transition-[opacity,transform] duration-200';
  const shown = 'opacity-100 scale-100';
  const hidden = 'opacity-0 scale-75';
  return (
    <Button
      {...rest}
      data-save-state={state}
      aria-busy={state === 'saving'}
      disabled={state === 'saving' || (disabled && !saved)}
      onClick={saved ? undefined : onClick}
      className={`save-btn ${className}`}
    >
      <span className="grid">
        <span className={`${layer} ${state === 'idle' || state === 'error' ? shown : hidden}`}>
          {children}
        </span>
        <span className={`${layer} ${state === 'saving' ? shown : hidden}`} aria-hidden>
          <span className="save-spinner" />
        </span>
        <span className={`${layer} ${saved ? shown : hidden}`} aria-hidden>
          <span className="save-tick">
            {saved && <IconCheck width={13} height={13} strokeWidth={3.25} className="animate-check-draw" />}
          </span>
          {savedLabel}
        </span>
      </span>
      <span className="sr-only" aria-live="polite">
        {saved ? savedLabel : state === 'error' ? 'Not saved' : ''}
      </span>
    </Button>
  );
}

/**
 * The quiet "✓ Saved" that fades in beside a setting after it saves itself.
 * Settings don't earn a toast: the change is right there on screen.
 */
export function SavedHint({ state }: { state: SaveState }) {
  return (
    <span
      aria-live="polite"
      className={`inline-flex items-center gap-1 text-[12.5px] font-bold text-brand-600 transition-opacity duration-300 ${
        state === 'saved' ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {state === 'saved' && (
        <>
          <IconCheck width={13} height={13} strokeWidth={3} className="animate-check-draw" />
          Saved
        </>
      )}
    </span>
  );
}

/* ---------------------------------- Card --------------------------------- */

export function Card({
  children,
  className = '',
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return <div className={`surface-card ${padded ? 'p-4' : ''} ${className}`}>{children}</div>;
}

/**
 * Every "Today", "Meals", "Trackers" heading in the app.
 *
 * Set in condensed uppercase rather than at 15px bold, which is the single
 * change that does most of the work in making a stack of sections read as a
 * hierarchy instead of as bold body copy. The reference app sets all of its
 * section headings this way, and because the app's typeface is variable on
 * the width axis the condensed cut is the same font file as the body text —
 * so the whole treatment costs nothing to ship. See `.display` in
 * styles/index.css.
 *
 * Smaller than what it replaces, on purpose: uppercase reads about two points
 * larger than mixed case at the same size, so 13px here sits at roughly the
 * weight 15px bold did while leaving more air above the content.
 */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-3">
      <h2 className="display text-[13px] leading-tight">{children}</h2>
      {action}
    </div>
  );
}

/* ---------------------------------- Input -------------------------------- */

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  suffix?: string;
  error?: string;
}

export function Field({ label, hint, suffix, error, className = '', ...rest }: FieldProps) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-[13px] font-medium text-secondary">{label}</span>}
      <span className="relative block">
        <input
          className={`hairline w-full rounded-xl border bg-transparent px-3.5 py-2.5 text-[15px] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-brand-500 ${suffix ? 'pr-12' : ''} ${error ? 'border-red-500' : ''} ${className}`}
          {...rest}
        />
        {suffix && (
          <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-[13px] text-muted">
            {suffix}
          </span>
        )}
      </span>
      {error ? (
        <span className="mt-1 block text-[12px] text-red-600">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[12px] text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

/* --------------------------------- Chips --------------------------------- */

export function Chip({
  children,
  active,
  onClick,
  icon,
}: {
  children: ReactNode;
  active?: boolean;
  onClick?: () => void;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`hairline inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors ${
        active ? 'border-brand-500 tint-soft tint-brand' : 'hover:surface-sunken'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

/** Small ✨ badge marking anything the AI produced. */
export function AIBadge({ label = 'AI' }: { label?: string }) {
  return (
    <span className="accent-pill inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold">
      <IconSparkle width={11} height={11} />
      {label}
    </span>
  );
}

/**
 * A passive status label — "Completed", "Over target" — for a header or a
 * card top, not a control. `tint-soft` carries its own fill and foreground,
 * so unlike `AIBadge` this needs no tinted ancestor (a page header sits on
 * plain canvas, not a coloured card).
 */
export function StatusPill({
  children,
  tone = 'brand',
  icon,
}: {
  children: ReactNode;
  tone?: 'brand' | 'amber' | 'danger';
  icon?: ReactNode;
}) {
  return (
    <span
      className={`tint-soft tint-${tone} inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold`}
    >
      {icon}
      {children}
    </span>
  );
}

/* ------------------------------ Empty states ----------------------------- */

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      {icon && (
        <div className="surface-sunken mb-3 flex h-14 w-14 items-center justify-center rounded-full text-[var(--text-muted)]">
          {icon}
        </div>
      )}
      <p className="text-[15px] font-semibold">{title}</p>
      {body && <p className="mt-1 max-w-xs text-[13px] text-secondary">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ------------------------------- Page header ----------------------------- */

export function PageHeader({
  title,
  back = '/',
  action,
  subtitle,
}: {
  title: string;
  /** A path, -1 for "where the user came from" (falls back to Home), or a handler. */
  back?: string | -1 | (() => void);
  action?: ReactNode;
  subtitle?: string;
}) {
  // Back pops history when the screen behind is where back leads, rather than
  // pushing a fresh copy of it — so the stack doesn't grow, the system back
  // gesture stays truthful, and the transition slides the right way.
  const goBack = useGoBack();
  return (
    <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-[var(--surface-border)] chrome-canvas px-3 pt-safe pb-2">
      <button
        type="button"
        onClick={() => (typeof back === 'function' ? back() : goBack(back))}
        aria-label="Back"
        className="rounded-full p-2 hover:surface-sunken"
      >
        <IconChevronLeft width={22} height={22} />
      </button>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[17px] font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="truncate text-[12px] text-secondary">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

/* ------------------------------ Progress bar ----------------------------- */

export function ProgressBar({
  value,
  color,
  height = 6,
  className = '',
}: {
  /** 0–1; anything over 1 draws full, in red. */
  value: number;
  color: string;
  height?: number;
  className?: string;
}) {
  const animate = useAnimateChanges();
  const over = value > 1.0001;
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100;
  return (
    <div className={`surface-sunken w-full overflow-hidden rounded-full ${className}`} style={{ height }}>
      <div
        className={`h-full rounded-full ${animate ? 'transition-[width] duration-500 ease-[var(--ease-settle)]' : ''}`}
        style={{ width: `${pct}%`, background: over ? '#dc2626' : color }}
      />
    </div>
  );
}

/* -------------------------------- Skeleton ------------------------------- */

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-lg ${className}`} />;
}

/* ------------------------------ Score circle ----------------------------- */

/** 0–10 ingredient score, coloured by band — mirrors the Meal Score screen. */
export function ScoreCircle({ score, size = 34 }: { score: number; size?: number }) {
  const color = score >= 8 ? 'var(--color-brand-500)' : score >= 5 ? '#e5a50a' : '#dc2626';
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full border-2 font-bold"
      style={{ width: size, height: size, borderColor: color, color, fontSize: size * 0.4 }}
      aria-label={`Score ${score} out of 10`}
    >
      {score}
    </div>
  );
}
