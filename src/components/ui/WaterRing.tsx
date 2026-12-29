export function WaterRing({
  currentMl,
  targetMl,
  nextInLabel,
}: {
  currentMl: number;
  targetMl: number;
  nextInLabel?: string;
}) {
  const safeTarget = Math.max(1, targetMl);
  const ratio = Math.min(1, Math.max(0, currentMl / safeTarget));
  const pct = Math.round(ratio * 100);
  const remaining = Math.max(0, safeTarget - currentMl);

  const size = 152;
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-label={`Water progress ${pct}%`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(229, 231, 235, 0.22)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E5E7EB"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="butt"
          style={{ transition: 'stroke-dashoffset 220ms linear' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5">
        <span className="text-[10px] uppercase tracking-[0.2em] text-ink/55">Water</span>
        <span className="text-[26px] font-mono font-semibold tabular-nums leading-tight mt-0.5">
          {currentMl}
        </span>
        <span className="text-[11px] font-mono tabular-nums text-ink/60">
          / {safeTarget} ml
        </span>
        <div className="text-[10px] font-mono tabular-nums text-ink/55 mt-1 border-t border-ink/20 pt-1 leading-tight">
          <div>{remaining > 0 ? `${remaining} ml left` : 'Goal hit'}</div>
          {nextInLabel ? <div className="text-ink/45 mt-0.5">{nextInLabel}</div> : null}
        </div>
      </div>
    </div>
  );
}
