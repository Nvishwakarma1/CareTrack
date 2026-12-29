export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortTime(timestamp: number): string {
  const d = new Date(timestamp);
  const hh = d.getHours();
  const mm = String(d.getMinutes()).padStart(2, '0');
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mm} ${suffix}`;
}

export function formatHHMMTo12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatDateLabel(dateKey: string): string {
  const today = getLocalDateKey();
  if (dateKey === today) return 'Today';
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3) return dateKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dateKey === getLocalDateKey(yesterday)) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function parseHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10) || 0);
  return h * 60 + m;
}

export function isTimeInQuietHours(
  date: Date,
  quietStart: string,
  quietEnd: string
): boolean {
  const nowMin = date.getHours() * 60 + date.getMinutes();
  const start = parseHHMM(quietStart);
  const end = parseHHMM(quietEnd);
  if (start === end) return false;
  if (start > end) {
    // Overnight window, e.g. 23:00 -> 07:00
    return nowMin >= start || nowMin < end;
  }
  return nowMin >= start && nowMin < end;
}

/**
 * Returns the next epoch ms strictly in the future, pushed past quiet hours if enabled.
 */
export function computeNextWaterAt(
  intervalMin: number,
  quietHoursEnabled: boolean,
  quietStart: string,
  quietEnd: string,
  fromMs: number = Date.now()
): number {
  let target = new Date(fromMs + intervalMin * 60_000);
  if (quietHoursEnabled && isTimeInQuietHours(target, quietStart, quietEnd)) {
    const startMin = parseHHMM(quietStart);
    const endMin = parseHHMM(quietEnd);
    const endH = Math.floor(endMin / 60);
    const endM = endMin % 60;
    const targetMin = target.getHours() * 60 + target.getMinutes();

    const wake = new Date(target);
    wake.setSeconds(0, 0);
    if (startMin > endMin && targetMin >= startMin) {
      wake.setDate(wake.getDate() + 1);
    }
    wake.setHours(endH, endM, 0, 0);
    if (wake.getTime() <= fromMs) {
      wake.setDate(wake.getDate() + 1);
    }
    target = wake;
  }
  return target.getTime();
}

export function formatCountdown(targetMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatShortCountdown(targetMs: number, nowMs: number = Date.now()): string {
  const diffMin = Math.max(0, Math.ceil((targetMs - nowMs - 500) / 60_000));
  if (diffMin >= 60) {
    const h = Math.floor(diffMin / 60);
    const m = diffMin % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${diffMin}m`;
}

export function formatDurationMs(ms: number): string {
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
