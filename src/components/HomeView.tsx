import { useState, useEffect } from 'react';
import { Trash2, Undo2, Plus, History, Droplets, Utensils } from 'lucide-react';
import { CareTrackState } from '../types';
import { computeDayTotals } from '../lib/storage';
import { formatDateLabel, formatShortCountdown, formatShortTime } from '../lib/date';
import { ModalSheet, SectionLabel, WireBar, WireButton, WireCard } from './ui/Primitives';
import { WaterRing } from './ui/WaterRing';

export function HomeView({
  state,
  onAddWater,
  onUndoWater,
  onDeleteMeal,
  onGoToFood,
}: {
  state: CareTrackState;
  onAddWater: (amountMl: number) => void;
  onUndoWater: () => void;
  onDeleteMeal: (id: string) => void;
  onGoToFood: () => void;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Lightweight UI-only refresh every 30s while Home screen is mounted
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const totals = computeDayTotals(state.waterEvents, state.meals);
  const { targets, reminders } = state.settings;
  const kcalLeft = Math.max(0, Math.round(targets.calories - totals.calories));
  const proteinLeft = Math.max(0, Math.round((targets.protein - totals.protein) * 10) / 10);
  const nextInLabel = reminders.waterEnabled
    ? `next ${formatShortCountdown(reminders.nextWaterAt, nowMs)}`
    : 'off';

  return (
    <div className="space-y-4">
      {/* Compact status strip */}
      <div className="flex items-center justify-between gap-2 border-b border-ink/20 pb-2.5">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-ink/70">
          <span>{formatDateLabel(state.activeDateKey)}</span>
          <span className="text-ink/35">•</span>
          <span>Sedentary Mode</span>
        </div>
        <button
          id="btn-open-history"
          type="button"
          onClick={() => setHistoryOpen(true)}
          className="h-8 px-2.5 border border-ink/35 text-[11px] font-mono uppercase tracking-wider flex items-center gap-1.5 tap-press"
        >
          <History className="w-3.5 h-3.5" strokeWidth={1.6} />
          7D ({state.history.length})
        </button>
      </div>

      {/* Water Ring + Quick Add */}
      <WireCard className="space-y-4">
        <div className="flex items-center gap-4">
          <WaterRing
            currentMl={totals.waterMl}
            targetMl={targets.water}
            nextInLabel={nextInLabel}
          />
          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-ink/60">
              <Droplets className="w-3.5 h-3.5" strokeWidth={1.6} /> Hydration
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <WireButton
                id="btn-water-200"
                onClick={() => onAddWater(200)}
                className="font-mono text-[11px] px-1.5 whitespace-nowrap"
              >
                +200 ml
              </WireButton>
              <WireButton
                id="btn-water-250"
                variant="solid"
                onClick={() => onAddWater(250)}
                className="font-mono text-[11px] px-1.5 whitespace-nowrap"
              >
                +250 ml
              </WireButton>
              <WireButton
                id="btn-water-500"
                onClick={() => onAddWater(500)}
                className="font-mono text-[11px] px-1.5 whitespace-nowrap"
              >
                +500 ml
              </WireButton>
              <WireButton
                id="btn-water-undo"
                onClick={onUndoWater}
                disabled={state.waterEvents.length === 0}
                className="font-mono text-[11px] px-1.5 whitespace-nowrap"
              >
                <Undo2 className="w-3 h-3 shrink-0" /> Undo
              </WireButton>
            </div>
            {state.waterEvents.length > 0 ? (
              <div className="text-[10px] font-mono text-ink/50 whitespace-nowrap">
                Last: +{state.waterEvents[state.waterEvents.length - 1].amount}ml •{' '}
                {formatShortTime(state.waterEvents[state.waterEvents.length - 1].timestamp)}
              </div>
            ) : (
              <div className="text-[10px] font-mono text-ink/45">
                Tap to log a glass or sip
              </div>
            )}
          </div>
        </div>
      </WireCard>

      {/* Calories & Protein Bars */}
      <WireCard className="space-y-4">
        <div className="grid grid-cols-2 gap-3 pb-3 border-b border-ink/20">
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-ink/55">
              Kcal Remaining
            </div>
            <div className="text-2xl font-mono font-semibold tabular-nums mt-0.5">{kcalLeft}</div>
          </div>
          <div className="border-l border-ink/20 pl-3">
            <div className="text-[10px] uppercase tracking-[0.18em] text-ink/55">
              Protein Left
            </div>
            <div className="text-2xl font-mono font-semibold tabular-nums mt-0.5">
              {proteinLeft}g
            </div>
          </div>
        </div>

        <WireBar
          label="Calories"
          value={totals.calories}
          target={targets.calories}
          unit="kcal"
          remainingLabel={`${kcalLeft} kcal remaining`}
        />
        <WireBar
          label="Protein"
          value={totals.protein}
          target={targets.protein}
          unit="g"
          remainingLabel={`${proteinLeft}g remaining`}
        />

        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-ink/20 text-center font-mono">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-ink/50">Carbs</div>
            <div className="text-xs tabular-nums mt-0.5">{totals.carbs}g</div>
          </div>
          <div className="border-x border-ink/20">
            <div className="text-[10px] uppercase tracking-wider text-ink/50">Fats</div>
            <div className="text-xs tabular-nums mt-0.5">{totals.fats}g</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-ink/50">Meals</div>
            <div className="text-xs tabular-nums mt-0.5">{state.meals.length}</div>
          </div>
        </div>
      </WireCard>

      {/* Today's Food Log */}
      <div className="space-y-2.5">
        <SectionLabel
          right={
            <button
              id="btn-home-add-meal"
              type="button"
              onClick={onGoToFood}
              className="h-8 px-2.5 border border-ink/45 text-[11px] font-mono uppercase tracking-wider flex items-center gap-1 tap-press"
            >
              <Plus className="w-3.5 h-3.5" /> Add Meal
            </button>
          }
        >
          Today&apos;s Food Log
        </SectionLabel>

        {state.meals.length === 0 ? (
          <WireCard className="py-8 text-center space-y-2">
            <Utensils className="w-6 h-6 mx-auto text-ink/40" strokeWidth={1.5} />
            <div className="text-sm text-ink/75">No meals logged yet today</div>
            <p className="text-xs text-ink/50 max-w-xs mx-auto">
              Snap your tiffin or type Hinglish like &ldquo;2 chapati, 1 katori dal&rdquo; in Food
              AI.
            </p>
            <div className="pt-2">
              <WireButton onClick={onGoToFood} className="mx-auto text-xs">
                Open Food AI
              </WireButton>
            </div>
          </WireCard>
        ) : (
          <div className="border border-ink/30 divide-y divide-ink/20 bg-base">
            {state.meals.map((meal) => (
              <div key={meal.id} className="p-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-ink truncate">{meal.name}</span>
                    <span className="text-[11px] font-mono text-ink/50 shrink-0">
                      {formatShortTime(meal.timestamp)}
                    </span>
                  </div>
                  <div className="text-xs text-ink/55 truncate">{meal.portion}</div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono tabular-nums pt-0.5">
                    <span className="text-ink font-medium">{meal.calories} kcal</span>
                    <span className="text-ink/70">P {meal.protein}g</span>
                    <span className="text-ink/55">C {meal.carbs}g</span>
                    <span className="text-ink/55">F {meal.fats}g</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteMeal(meal.id)}
                  aria-label={`Delete ${meal.name}`}
                  className="w-10 h-10 shrink-0 flex items-center justify-center border border-ink/25 tap-press hover:border-ink"
                >
                  <Trash2 className="w-4 h-4 text-ink/70" strokeWidth={1.6} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 7-Day History Modal */}
      <ModalSheet
        open={historyOpen}
        title="Last 7 Days Summary"
        onClose={() => setHistoryOpen(false)}
      >
        {state.history.length === 0 ? (
          <WireCard className="py-10 text-center space-y-2">
            <History className="w-6 h-6 mx-auto text-ink/40" strokeWidth={1.5} />
            <div className="text-sm text-ink/75">No archived days yet</div>
            <p className="text-xs text-ink/50">
              CareTrack automatically resets at midnight and saves the last 7 daily summaries here.
            </p>
          </WireCard>
        ) : (
          <div className="border border-ink/30 divide-y divide-ink/20">
            {state.history.map((day) => (
              <div key={day.dateKey} className="p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider text-ink">
                    {formatDateLabel(day.dateKey)}
                  </span>
                  <span className="text-[11px] font-mono text-ink/50">{day.dateKey}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                  <div className="border border-ink/25 p-2">
                    <div className="text-[10px] text-ink/50">WATER</div>
                    <div className="mt-0.5">
                      {day.waterMl}/{day.targetWater}
                    </div>
                  </div>
                  <div className="border border-ink/25 p-2">
                    <div className="text-[10px] text-ink/50">KCAL</div>
                    <div className="mt-0.5">
                      {day.calories}/{day.targetCalories}
                    </div>
                  </div>
                  <div className="border border-ink/25 p-2">
                    <div className="text-[10px] text-ink/50">PROT</div>
                    <div className="mt-0.5">
                      {day.protein}g/{day.targetProtein}g
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
