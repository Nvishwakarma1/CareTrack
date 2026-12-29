import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { ToastMessage } from '../../types';

export function WireCard({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`border border-ink/30 bg-base p-4 ${className}`}>
      {children}
    </div>
  );
}

export function WireButton({
  children,
  onClick,
  variant = 'outline',
  disabled = false,
  type = 'button',
  className = '',
  id,
  ariaLabel,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'solid' | 'outline' | 'ghost';
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  className?: string;
  id?: string;
  ariaLabel?: string;
}) {
  const styles =
    variant === 'solid'
      ? 'bg-ink text-base border border-ink tap-invert font-semibold'
      : variant === 'ghost'
      ? 'bg-transparent text-ink/75 border border-transparent tap-press hover:text-ink'
      : 'bg-base text-ink border border-ink/60 tap-press hover:border-ink';

  return (
    <button
      id={id}
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      className={`min-h-[44px] px-3.5 py-2 text-sm tracking-wide flex items-center justify-center gap-2 transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function WireToggle({
  checked,
  onChange,
  label,
  description,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  id?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full min-h-[48px] flex items-center justify-between gap-3 py-2 text-left tap-press"
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-ink">{label}</div>
        {description ? (
          <div className="text-xs text-ink/55 mt-0.5 leading-snug">{description}</div>
        ) : null}
      </div>
      <span
        className={`shrink-0 w-12 h-7 border flex items-center px-1 transition-colors ${
          checked ? 'border-ink bg-ink justify-end' : 'border-ink/45 bg-base justify-start'
        }`}
      >
        <span className={`w-4 h-4 block ${checked ? 'bg-base' : 'bg-ink/60'}`} />
      </span>
    </button>
  );
}

export function WireBar({
  label,
  value,
  target,
  unit,
  remainingLabel,
}: {
  label: string;
  value: number;
  target: number;
  unit: string;
  remainingLabel?: string;
}) {
  const safeTarget = Math.max(1, target);
  const ratio = Math.min(1, Math.max(0, value / safeTarget));
  const percent = Math.round(ratio * 100);
  const remaining = Math.max(0, Math.round((safeTarget - value) * 10) / 10);
  const over = value > safeTarget ? Math.round((value - safeTarget) * 10) / 10 : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="uppercase tracking-widest text-ink/70 font-medium">{label}</span>
        <span className="font-mono tabular-nums text-ink">
          {value}
          <span className="text-ink/50">
            /{safeTarget} {unit}
          </span>
        </span>
      </div>
      <div className="w-full h-3 border border-ink/50 bg-base p-[2px]">
        <div
          className="h-full bg-ink transition-all duration-200"
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-ink/55">
        <span>{percent}% of target</span>
        <span>
          {over > 0
            ? `+${over} ${unit} over`
            : remainingLabel ?? `${remaining} ${unit} left`}
        </span>
      </div>
    </div>
  );
}

export function SectionLabel({
  children,
  right,
}: {
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 mb-2.5">
      <h2 className="text-[11px] uppercase tracking-[0.18em] text-ink/60 font-medium">
        {children}
      </h2>
      {right}
    </div>
  );
}

export function ModalSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-base flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <header
        className="flex items-center justify-between px-4 border-b border-ink/30 shrink-0"
        style={{ paddingTop: 'var(--safe-top)', minHeight: 'calc(56px + var(--safe-top))' }}
      >
        <h2 className="text-sm uppercase tracking-[0.18em] font-semibold text-ink">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${title}`}
          className="w-11 h-11 flex items-center justify-center border border-ink/30 tap-press"
        >
          <X className="w-5 h-5" strokeWidth={1.6} />
        </button>
      </header>
      <div
        className="flex-1 overflow-y-auto px-4 py-4 max-w-lg w-full mx-auto"
        style={{ paddingBottom: 'calc(28px + var(--safe-bottom))' }}
      >
        {children}
      </div>
    </div>
  );
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-4 right-4 z-40 max-w-md mx-auto border border-ink bg-base px-3.5 py-2.5 flex items-center justify-between gap-3"
      style={{ bottom: 'calc(76px + var(--safe-bottom))' }}
    >
      <div className="min-w-0">
        <div className="text-xs font-medium text-ink tracking-wide">{toast.text}</div>
        {toast.detail ? (
          <div className="text-[11px] text-ink/60 font-mono truncate">{toast.detail}</div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss message"
        className="w-7 h-7 flex items-center justify-center border border-ink/30 shrink-0 tap-press"
      >
        <X className="w-3.5 h-3.5" strokeWidth={1.6} />
      </button>
    </div>
  );
}
