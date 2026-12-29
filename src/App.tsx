import { useState, useEffect, useCallback, useRef } from 'react';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Home, UtensilsCrossed, Gamepad2, Bell, Settings } from 'lucide-react';
import {
  AppSettings,
  CareTrackState,
  GameId,
  MealEntry,
  ReminderSettings,
  TabKey,
  ToastMessage,
} from './types';
import {
  createDefaultState,
  createId,
  ensureCurrentDay,
  loadState,
  recordLevelCompletion,
  saveState,
} from './lib/storage';
import { computeNextWaterAt, formatShortCountdown } from './lib/date';
import { configureFeedback, sfx } from './lib/sound';
import {
  drainPendingNativeWaterEvents,
  isNativeAndroid,
  syncLiveAlertNotification,
  syncMealReminders,
} from './lib/liveAlert';
import { HomeView } from './components/HomeView';
import { FoodAIView } from './components/FoodAIView';
import { GamesView } from './components/GamesView';
import { RemindersView } from './components/RemindersView';
import { SettingsSheet } from './components/SettingsSheet';
import { ToastBanner } from './components/ui/Primitives';

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof Home }> = [
  { key: 'home', label: 'Home', icon: Home },
  { key: 'food', label: 'Food AI', icon: UtensilsCrossed },
  { key: 'games', label: 'Games', icon: Gamepad2 },
  { key: 'reminders', label: 'Reminders', icon: Bell },
];

const TAB_TITLES: Record<TabKey, string> = {
  home: 'CARETRACK',
  food: 'FOOD AI',
  games: 'BRAIN GAMES',
  reminders: 'REMINDERS',
};

export function App() {
  const [state, setState] = useState<CareTrackState>(() => loadState());
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const activeTabRef = useRef<TabKey>('home');
  const settingsOpenRef = useRef(false);

  activeTabRef.current = activeTab;
  settingsOpenRef.current = settingsOpen;

  const showToast = useCallback((text: string, detail?: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, detail });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  // Configure sound & haptics preferences whenever toggled
  useEffect(() => {
    configureFeedback(state.settings.soundEnabled, state.settings.hapticsEnabled);
  }, [state.settings.soundEnabled, state.settings.hapticsEnabled]);

  // Persist locally & trigger event-driven native Live Alert sync (zero polling)
  useEffect(() => {
    saveState(state);
    void syncLiveAlertNotification(state);
  }, [state]);

  // Sync scheduled daily meal check-in notifications when meal reminder config changes
  const mealRemindersKey = JSON.stringify(state.settings.reminders.meals);
  useEffect(() => {
    void syncMealReminders(state.settings.reminders.meals);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mealRemindersKey]);

  // Sync any "+250 ml" events tapped directly from the Android Live Alert shade + midnight reset check
  const reconcileWithNativeAndClock = useCallback(async () => {
    const pending = await drainPendingNativeWaterEvents();
    setState((prev) => {
      let working = ensureCurrentDay(prev).state;
      let addedCount = 0;
      let addedMl = 0;

      if (pending && pending.events.length > 0) {
        const existingIds = new Set(working.waterEvents.map((e) => e.id));
        const newEvents = pending.events.filter((e) => !existingIds.has(e.id));
        if (newEvents.length > 0) {
          addedCount = newEvents.length;
          addedMl = newEvents.reduce((s, e) => s + e.amount, 0);
          working = {
            ...working,
            waterEvents: [...working.waterEvents, ...newEvents],
            settings: {
              ...working.settings,
              reminders: {
                ...working.settings.reminders,
                nextWaterAt:
                  pending.nextWaterAt > Date.now()
                    ? pending.nextWaterAt
                    : working.settings.reminders.nextWaterAt,
              },
            },
          };
        }
      }

      if (addedCount > 0) {
        showToast(
          `Synced +${addedMl} ml from Live Alert`,
          `${addedCount} quick action${addedCount > 1 ? 's' : ''}`
        );
      }
      return working;
    });
  }, [showToast]);

  useEffect(() => {
    // Set pure-black native Android status bar
    if (isNativeAndroid()) {
      void StatusBar.setBackgroundColor({ color: '#000000' }).catch(() => undefined);
      void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
    }

    void reconcileWithNativeAndClock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void reconcileWithNativeAndClock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    let backHandle: { remove: () => Promise<void> } | null = null;
    let resumeHandle: { remove: () => Promise<void> } | null = null;

    if (isNativeAndroid()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void reconcileWithNativeAndClock();
        }
      }).then((h) => {
        resumeHandle = h;
      });

      void CapApp.addListener('backButton', () => {
        if (settingsOpenRef.current) {
          setSettingsOpen(false);
          return;
        }
        if (activeTabRef.current !== 'home') {
          setActiveTab('home');
          return;
        }
        void CapApp.exitApp();
      }).then((h) => {
        backHandle = h;
      });
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (backHandle) void backHandle.remove();
      if (resumeHandle) void resumeHandle.remove();
    };
  }, [reconcileWithNativeAndClock]);

  const handleAddWater = (amountMl: number) => {
    sfx.water();
    const now = Date.now();
    setState((prev) => {
      const current = ensureCurrentDay(prev).state;
      const r = current.settings.reminders;
      const nextWaterAt = r.waterEnabled
        ? computeNextWaterAt(r.waterIntervalMin, r.quietHoursEnabled, r.quietStart, r.quietEnd, now)
        : r.nextWaterAt;
      return {
        ...current,
        waterEvents: [
          ...current.waterEvents,
          { id: createId('w'), amount: amountMl, timestamp: now },
        ],
        settings: {
          ...current.settings,
          reminders: { ...r, nextWaterAt },
        },
      };
    });
    const nextMs = computeNextWaterAt(
      state.settings.reminders.waterIntervalMin,
      state.settings.reminders.quietHoursEnabled,
      state.settings.reminders.quietStart,
      state.settings.reminders.quietEnd,
      now
    );
    showToast(
      `+${amountMl} ml water added`,
      state.settings.reminders.waterEnabled ? `Next reminder in ${formatShortCountdown(nextMs, now)}` : undefined
    );
  };

  const handleUndoWater = () => {
    sfx.tap();
    setState((prev) => {
      if (prev.waterEvents.length === 0) return prev;
      const removed = prev.waterEvents[prev.waterEvents.length - 1];
      showToast(`Undid +${removed.amount} ml`);
      return {
        ...prev,
        waterEvents: prev.waterEvents.slice(0, -1),
      };
    });
  };

  const handleLogMeal = (meal: MealEntry) => {
    setState((prev) => {
      const current = ensureCurrentDay(prev).state;
      return {
        ...current,
        meals: [meal, ...current.meals],
      };
    });
    setActiveTab('home');
  };

  const handleDeleteMeal = (id: string) => {
    sfx.tap();
    setState((prev) => {
      const target = prev.meals.find((m) => m.id === id);
      if (target) {
        showToast('Meal removed', target.name);
      }
      return {
        ...prev,
        meals: prev.meals.filter((m) => m.id !== id),
      };
    });
  };

  const handleSaveSettings = (nextSettings: AppSettings) => {
    setState((prev) => ({
      ...prev,
      settings: nextSettings,
    }));
  };

  const handleUpdateReminders = (nextReminders: ReminderSettings) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        reminders: nextReminders,
      },
    }));
  };

  const handleToggleSound = (soundEnabled: boolean) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        soundEnabled,
      },
    }));
  };

  const handleLevelComplete = (
    gameId: GameId,
    level: number,
    stars: 1 | 2 | 3,
    score: number,
    timeMs: number,
    lowerIsBetter: boolean
  ) => {
    setState((prev) => ({
      ...prev,
      games: recordLevelCompletion(prev.games, gameId, level, stars, score, timeMs, lowerIsBetter),
    }));
  };

  const handleResetToday = () => {
    setState((prev) => ({
      ...prev,
      waterEvents: [],
      meals: [],
    }));
  };

  const handleResetAllData = () => {
    setState(createDefaultState());
  };

  const handleClearApiKey = () => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        geminiApiKey: '',
      },
    }));
  };

  return (
    <div className="min-h-screen bg-base text-ink flex flex-col">
      {/* Sticky Minimal Top Bar */}
      <header
        className="sticky top-0 z-30 bg-base border-b border-ink/30"
        style={{ paddingTop: 'var(--safe-top)' }}
      >
        <div className="max-w-lg mx-auto h-14 px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 border border-ink flex items-center justify-center font-mono text-xs font-bold shrink-0">
              CT
            </span>
            <h1 className="text-sm font-mono font-semibold uppercase tracking-[0.2em] truncate">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>
          <button
            id="btn-open-settings"
            type="button"
            onClick={() => {
              sfx.tap();
              setSettingsOpen(true);
            }}
            aria-label="Open Settings"
            className="w-10 h-10 border border-ink/35 flex items-center justify-center tap-press hover:border-ink shrink-0"
          >
            <Settings className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>
      </header>

      {/* Main Scrollable Viewport */}
      <main
        className="flex-1 w-full max-w-lg mx-auto px-4 pt-4"
        style={{ paddingBottom: 'calc(88px + var(--safe-bottom))' }}
      >
        {activeTab === 'home' ? (
          <HomeView
            state={state}
            onAddWater={handleAddWater}
            onUndoWater={handleUndoWater}
            onDeleteMeal={handleDeleteMeal}
            onGoToFood={() => {
              sfx.tap();
              setActiveTab('food');
            }}
          />
        ) : null}

        {activeTab === 'food' ? (
          <FoodAIView
            apiKey={state.settings.geminiApiKey}
            model={state.settings.geminiModel}
            onLogMeal={handleLogMeal}
            onOpenSettings={() => setSettingsOpen(true)}
            onShowToast={showToast}
          />
        ) : null}

        {activeTab === 'games' ? (
          <GamesView
            games={state.games}
            soundEnabled={state.settings.soundEnabled}
            onToggleSound={handleToggleSound}
            onLevelComplete={handleLevelComplete}
          />
        ) : null}

        {activeTab === 'reminders' ? (
          <RemindersView
            state={state}
            onUpdateReminders={handleUpdateReminders}
            onAddWater={handleAddWater}
            onShowToast={showToast}
          />
        ) : null}
      </main>

      {/* Minimal In-App Toast Banner */}
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Bottom Navigation Bar (4 Tabs) */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 left-0 right-0 z-30 bg-base border-t border-ink/35"
        style={{ paddingBottom: 'var(--safe-bottom)' }}
      >
        <div className="max-w-lg mx-auto grid grid-cols-4 h-16">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                id={`nav-${key}`}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  sfx.unlockAudio();
                  sfx.tap();
                  setActiveTab(key);
                }}
                className={`flex flex-col items-center justify-center gap-1 text-[10px] font-mono uppercase tracking-wider transition-colors relative ${
                  active ? 'bg-ink text-base font-semibold' : 'bg-base text-ink/65 tap-press'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2 : 1.5} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Settings Modal Sheet */}
      <SettingsSheet
        open={settingsOpen}
        settings={state.settings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
        onResetToday={handleResetToday}
        onResetAllData={handleResetAllData}
        onClearApiKey={handleClearApiKey}
        onShowToast={showToast}
      />
    </div>
  );
}

export default App;
