import { useState, useEffect } from 'react';
import { Bell, Droplets, Moon, Utensils, ShieldCheck, ExternalLink } from 'lucide-react';
import { CareTrackState, ReminderSettings, WaterIntervalMinutes } from '../types';
import { computeDayTotals } from '../lib/storage';
import {
  computeNextWaterAt,
  formatCountdown,
  formatShortCountdown,
  isTimeInQuietHours,
} from '../lib/date';
import {
  getLiveAlertCapabilities,
  isNativeAndroid,
  NativeCapabilities,
  openSystemNotificationSettings,
  requestAppNotificationPermission,
} from '../lib/liveAlert';
import { sfx } from '../lib/sound';
import { SectionLabel, WireButton, WireCard, WireToggle } from './ui/Primitives';

const INTERVAL_OPTIONS: WaterIntervalMinutes[] = [30, 45, 60, 90];

export function RemindersView({
  state,
  onUpdateReminders,
  onAddWater,
  onShowToast,
}: {
  state: CareTrackState;
  onUpdateReminders: (next: ReminderSettings) => void;
  onAddWater: (amountMl: number) => void;
  onShowToast: (text: string, detail?: string) => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [caps, setCaps] = useState<NativeCapabilities | null>(null);

  useEffect(() => {
    void getLiveAlertCapabilities().then(setCaps);
  }, []);

  // UI-only tick while Reminders screen is open (never runs in background)
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { reminders, targets } = state.settings;
  const totals = computeDayTotals(state.waterEvents, state.meals);
  const kcalLeft = Math.max(0, Math.round(targets.calories - totals.calories));
  const inQuietNow =
    reminders.quietHoursEnabled &&
    isTimeInQuietHours(new Date(nowMs), reminders.quietStart, reminders.quietEnd);

  const handlePermissionRequest = async () => {
    sfx.tap();
    const granted = await requestAppNotificationPermission();
    const refreshed = await getLiveAlertCapabilities();
    setCaps(refreshed);
    onShowToast(
      granted ? 'Notifications enabled' : 'Permission not granted',
      granted
        ? 'Live Alert pill and meal alerts are ready.'
        : 'You can enable notifications in Android settings.'
    );
  };

  const setWaterInterval = (minutes: WaterIntervalMinutes) => {
    sfx.tap();
    const nextWaterAt = computeNextWaterAt(
      minutes,
      reminders.quietHoursEnabled,
      reminders.quietStart,
      reminders.quietEnd
    );
    onUpdateReminders({
      ...reminders,
      waterIntervalMin: minutes,
      nextWaterAt,
    });
    onShowToast(`Water interval set to ${minutes}m`, `Next reminder in ${formatShortCountdown(nextWaterAt)}`);
  };

  const resetTimerNow = () => {
    sfx.tap();
    const nextWaterAt = computeNextWaterAt(
      reminders.waterIntervalMin,
      reminders.quietHoursEnabled,
      reminders.quietStart,
      reminders.quietEnd
    );
    onUpdateReminders({ ...reminders, nextWaterAt });
    onShowToast('Water timer restarted', `Next in ${formatShortCountdown(nextWaterAt)}`);
  };

  return (
    <div className="space-y-4">
      {/* Notification Permission Banner (if not granted) */}
      {caps && !caps.notificationsEnabled ? (
        <WireCard className="border-ink space-y-2.5">
          <div className="flex items-start gap-2.5">
            <Bell className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.6} />
            <div className="space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider">
                Enable Notification Permission
              </div>
              <p className="text-xs text-ink/60 leading-snug">
                Required for the Live Alert status pill, inline +250 ml button, and scheduled meal
                check-ins.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <WireButton variant="solid" onClick={() => void handlePermissionRequest()} className="flex-1 text-xs">
              Grant Permission
            </WireButton>
            {isNativeAndroid() ? (
              <WireButton onClick={() => void openSystemNotificationSettings()} className="text-xs px-3">
                <ExternalLink className="w-3.5 h-3.5" />
              </WireButton>
            ) : null}
          </div>
        </WireCard>
      ) : null}

      {/* Live Alert Pill Preview & Toggle */}
      <WireCard className="space-y-3">
        <SectionLabel
          right={
            <span className="text-[10px] font-mono uppercase text-ink/50">
              {reminders.liveAlertEnabled ? 'ACTIVE' : 'OFF'}
            </span>
          }
        >
          Live Alert Pill (Zero-Drain)
        </SectionLabel>

        {/* Preview of Android ongoing / Live Updates notification */}
        <div className="border border-ink p-3 bg-base space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-5 h-5 border border-ink flex items-center justify-center text-[10px] font-mono font-bold shrink-0">
                CT
              </span>
              <span className="text-xs font-mono truncate">
                Water: {totals.waterMl}/{targets.water} ml • Next:{' '}
                {reminders.waterEnabled ? formatShortCountdown(reminders.nextWaterAt, nowMs) : 'off'}
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-ink/20">
            <span className="text-[11px] font-mono text-ink/65">
              Kcal left: {kcalLeft} • Protein left:{' '}
              {Math.max(0, Math.round((targets.protein - totals.protein) * 10) / 10)}g
            </span>
            <button
              id="btn-pill-quick-water"
              type="button"
              onClick={() => onAddWater(250)}
              className="h-8 px-2.5 bg-ink text-base text-[11px] font-mono font-semibold tap-invert shrink-0"
            >
              +250 ml
            </button>
          </div>
        </div>

        <WireToggle
          id="toggle-live-alert-pill"
          label="Show Live Alert Pill"
          description="OnePlus Live Alerts / Android Live Updates ongoing pill with inline +250 ml button."
          checked={reminders.liveAlertEnabled}
          onChange={(checked) => {
            sfx.tap();
            onUpdateReminders({ ...reminders, liveAlertEnabled: checked });
            onShowToast(checked ? 'Live Alert Pill ON' : 'Live Alert Pill OFF');
          }}
        />

        <div className="flex items-start gap-2 border-t border-ink/20 pt-2.5 text-[11px] text-ink/55 leading-relaxed">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-ink/70" strokeWidth={1.5} />
          <span>
            Event-driven only: zero polling loops, zero wake locks. The Android OS renders the
            countdown natively via <code className="text-ink/80">Chronometer</code> and updates only
            on taps, meals, or scheduled <code className="text-ink/80">AlarmManager</code> slots.
          </span>
        </div>

        {caps && caps.androidSdk > 0 ? (
          <div className="text-[10px] font-mono text-ink/45 uppercase tracking-wider">
            Android API {caps.androidSdk} •{' '}
            {caps.supportsPromotedLiveUpdates
              ? 'Promoted Live Updates supported'
              : 'Ongoing Chronometer Pill mode'}
          </div>
        ) : null}
      </WireCard>

      {/* Water Reminder Interval + Countdown */}
      <WireCard className="space-y-3.5">
        <SectionLabel
          right={<Droplets className="w-3.5 h-3.5 text-ink/55" strokeWidth={1.6} />}
        >
          Water Reminder
        </SectionLabel>

        <WireToggle
          id="toggle-water-reminder"
          label="Periodic Water Check-in"
          description={
            reminders.waterEnabled
              ? inQuietNow
                ? `Quiet hours active (${reminders.quietStart}–${reminders.quietEnd})`
                : `Every ${reminders.waterIntervalMin} min via AlarmManager`
              : 'Paused — countdown stopped'
          }
          checked={reminders.waterEnabled}
          onChange={(checked) => {
            sfx.tap();
            const nextWaterAt = checked
              ? computeNextWaterAt(
                  reminders.waterIntervalMin,
                  reminders.quietHoursEnabled,
                  reminders.quietStart,
                  reminders.quietEnd
                )
              : reminders.nextWaterAt;
            onUpdateReminders({ ...reminders, waterEnabled: checked, nextWaterAt });
            onShowToast(checked ? 'Water reminders ON' : 'Water reminders paused');
          }}
        />

        <div className="border border-ink/30 p-3 flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-ink/55">
              {inQuietNow ? 'Paused Until Morning' : 'Next Reminder'}
            </div>
            <div className="text-2xl font-mono font-semibold tabular-nums mt-0.5">
              {reminders.waterEnabled ? formatCountdown(reminders.nextWaterAt, nowMs) : '--:--'}
            </div>
          </div>
          <WireButton
            onClick={resetTimerNow}
            disabled={!reminders.waterEnabled}
            className="text-xs font-mono"
          >
            Reset Timer
          </WireButton>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {INTERVAL_OPTIONS.map((min) => {
            const active = reminders.waterIntervalMin === min;
            return (
              <button
                key={min}
                id={`interval-${min}`}
                type="button"
                onClick={() => setWaterInterval(min)}
                className={`min-h-[44px] border font-mono text-xs transition-colors ${
                  active
                    ? 'bg-ink text-base border-ink font-semibold'
                    : 'bg-base text-ink/75 border-ink/35 tap-press hover:border-ink'
                }`}
              >
                {min}m
              </button>
            );
          })}
        </div>

        {/* Quiet Hours */}
        <div className="border-t border-ink/20 pt-2 space-y-2">
          <WireToggle
            id="toggle-quiet-hours"
            label="Quiet Hours (Sleep Mode)"
            description="No water alerts during night rest."
            checked={reminders.quietHoursEnabled}
            onChange={(checked) => {
              sfx.tap();
              const nextWaterAt = computeNextWaterAt(
                reminders.waterIntervalMin,
                checked,
                reminders.quietStart,
                reminders.quietEnd
              );
              onUpdateReminders({
                ...reminders,
                quietHoursEnabled: checked,
                nextWaterAt,
              });
            }}
          />
          {reminders.quietHoursEnabled ? (
            <div className="grid grid-cols-2 gap-2.5 pb-1">
              <label className="block space-y-1">
                <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-ink/55">
                  <Moon className="w-3 h-3" /> Start
                </span>
                <input
                  type="time"
                  value={reminders.quietStart}
                  onChange={(e) => {
                    const quietStart = e.target.value || '23:00';
                    onUpdateReminders({
                      ...reminders,
                      quietStart,
                      nextWaterAt: computeNextWaterAt(
                        reminders.waterIntervalMin,
                        reminders.quietHoursEnabled,
                        quietStart,
                        reminders.quietEnd
                      ),
                    });
                  }}
                  className="w-full h-11 px-2.5 bg-base border border-ink/40 font-mono text-xs focus:border-ink focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-ink/55 block">End</span>
                <input
                  type="time"
                  value={reminders.quietEnd}
                  onChange={(e) => {
                    const quietEnd = e.target.value || '07:00';
                    onUpdateReminders({
                      ...reminders,
                      quietEnd,
                      nextWaterAt: computeNextWaterAt(
                        reminders.waterIntervalMin,
                        reminders.quietHoursEnabled,
                        reminders.quietStart,
                        quietEnd
                      ),
                    });
                  }}
                  className="w-full h-11 px-2.5 bg-base border border-ink/40 font-mono text-xs focus:border-ink focus:outline-none"
                />
              </label>
            </div>
          ) : null}
        </div>
      </WireCard>

      {/* Meal Check-in Reminders */}
      <WireCard className="space-y-2">
        <SectionLabel
          right={<Utensils className="w-3.5 h-3.5 text-ink/55" strokeWidth={1.6} />}
        >
          Meal Check-in Reminders
        </SectionLabel>
        <div className="divide-y divide-ink/20">
          {reminders.meals.map((meal) => (
            <div
              key={meal.id}
              className="py-2.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={meal.enabled}
                  aria-label={`Toggle ${meal.label} reminder`}
                  onClick={() => {
                    sfx.tap();
                    const nextMeals = reminders.meals.map((m) =>
                      m.id === meal.id ? { ...m, enabled: !m.enabled } : m
                    );
                    onUpdateReminders({ ...reminders, meals: nextMeals });
                  }}
                  className={`shrink-0 w-10 h-6 border flex items-center px-0.5 transition-colors ${
                    meal.enabled
                      ? 'border-ink bg-ink justify-end'
                      : 'border-ink/40 bg-base justify-start'
                  }`}
                >
                  <span className={`w-3.5 h-3.5 block ${meal.enabled ? 'bg-base' : 'bg-ink/50'}`} />
                </button>
                <span className={`text-sm ${meal.enabled ? 'text-ink' : 'text-ink/45'}`}>
                  {meal.label}
                </span>
              </div>
              <input
                type="time"
                aria-label={`${meal.label} time`}
                value={meal.time}
                onChange={(e) => {
                  const val = e.target.value || meal.time;
                  const nextMeals = reminders.meals.map((m) =>
                    m.id === meal.id ? { ...m, time: val } : m
                  );
                  onUpdateReminders({ ...reminders, meals: nextMeals });
                  onShowToast(`${meal.label} reminder updated`, val);
                }}
                className="h-10 px-2 bg-base border border-ink/35 font-mono text-xs tabular-nums focus:border-ink focus:outline-none"
              />
            </div>
          ))}
        </div>
      </WireCard>
    </div>
  );
}
