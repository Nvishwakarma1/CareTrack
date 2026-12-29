import {
  CareTrackState,
  DaySummary,
  GameId,
  GamesProgress,
  LevelProgress,
  MealEntry,
  WaterEvent,
} from '../types';
import { computeNextWaterAt, getLocalDateKey } from './date';

export const STORAGE_KEY = 'caretrack.state.v1';
export const TOTAL_GAME_LEVELS = 10;

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeDefaultLevels(): LevelProgress[] {
  return Array.from({ length: TOTAL_GAME_LEVELS }, (_, idx) => ({
    level: idx + 1,
    unlocked: idx === 0,
    stars: 0,
    bestScore: 0,
    plays: 0,
  }));
}

export function createDefaultGamesProgress(): GamesProgress {
  return {
    memory: makeDefaultLevels(),
    math: makeDefaultLevels(),
    sequence: makeDefaultLevels(),
  };
}

export function createDefaultState(now: Date = new Date()): CareTrackState {
  const intervalMin = 45;
  return {
    version: 1,
    activeDateKey: getLocalDateKey(now),
    waterEvents: [],
    meals: [],
    history: [],
    settings: {
      targets: {
        calories: 1650,
        protein: 55,
        water: 2500,
      },
      geminiApiKey: '',
      geminiModel: 'gemini-2.5-flash',
      soundEnabled: true,
      hapticsEnabled: true,
      reminders: {
        waterEnabled: true,
        waterIntervalMin: intervalMin,
        quietHoursEnabled: true,
        quietStart: '23:00',
        quietEnd: '07:00',
        liveAlertEnabled: true,
        nextWaterAt: computeNextWaterAt(intervalMin, true, '23:00', '07:00', now.getTime()),
        meals: [
          { id: 'breakfast', label: 'Breakfast', time: '08:30', enabled: true },
          { id: 'lunch', label: 'Lunch', time: '13:30', enabled: true },
          { id: 'snack', label: 'Evening Snack', time: '17:00', enabled: true },
          { id: 'dinner', label: 'Dinner', time: '20:30', enabled: true },
        ],
      },
    },
    games: createDefaultGamesProgress(),
  };
}

export function computeDayTotals(waterEvents: WaterEvent[], meals: MealEntry[]) {
  const waterMl = waterEvents.reduce((sum, e) => sum + e.amount, 0);
  const calories = Math.round(meals.reduce((sum, m) => sum + m.calories, 0));
  const protein = Math.round(meals.reduce((sum, m) => sum + m.protein, 0) * 10) / 10;
  const carbs = Math.round(meals.reduce((sum, m) => sum + m.carbs, 0) * 10) / 10;
  const fats = Math.round(meals.reduce((sum, m) => sum + m.fats, 0) * 10) / 10;
  return { waterMl, calories, protein, carbs, fats };
}

/**
 * Automatically archives the previous active day and resets daily logs if the local calendar day changed.
 */
export function ensureCurrentDay(state: CareTrackState, now: Date = new Date()): {
  state: CareTrackState;
  didReset: boolean;
} {
  const todayKey = getLocalDateKey(now);
  if (state.activeDateKey === todayKey) {
    return { state, didReset: false };
  }

  const totals = computeDayTotals(state.waterEvents, state.meals);
  const hasActivity = totals.waterMl > 0 || state.meals.length > 0;
  let nextHistory = [...state.history];

  if (hasActivity) {
    const summary: DaySummary = {
      dateKey: state.activeDateKey,
      waterMl: totals.waterMl,
      calories: totals.calories,
      protein: totals.protein,
      carbs: totals.carbs,
      fats: totals.fats,
      mealsCount: state.meals.length,
      targetCalories: state.settings.targets.calories,
      targetProtein: state.settings.targets.protein,
      targetWater: state.settings.targets.water,
    };
    nextHistory = [
      summary,
      ...nextHistory.filter((item) => item.dateKey !== state.activeDateKey),
    ].slice(0, 7);
  }

  const { reminders } = state.settings;
  const nextWaterAt = computeNextWaterAt(
    reminders.waterIntervalMin,
    reminders.quietHoursEnabled,
    reminders.quietStart,
    reminders.quietEnd,
    now.getTime()
  );

  return {
    didReset: true,
    state: {
      ...state,
      activeDateKey: todayKey,
      waterEvents: [],
      meals: [],
      history: nextHistory,
      settings: {
        ...state.settings,
        reminders: {
          ...reminders,
          nextWaterAt,
        },
      },
    },
  };
}

function hydrateLevels(saved: unknown): LevelProgress[] {
  const fallback = makeDefaultLevels();
  if (!Array.isArray(saved)) return fallback;
  return fallback.map((def, idx) => {
    const row = saved[idx] as Partial<LevelProgress> | undefined;
    if (!row) return def;
    return {
      level: def.level,
      unlocked: idx === 0 ? true : Boolean(row.unlocked),
      stars: (row.stars === 1 || row.stars === 2 || row.stars === 3 ? row.stars : 0) as
        | 0
        | 1
        | 2
        | 3,
      bestScore: typeof row.bestScore === 'number' ? row.bestScore : 0,
      bestTimeMs: typeof row.bestTimeMs === 'number' ? row.bestTimeMs : undefined,
      plays: typeof row.plays === 'number' ? row.plays : 0,
    };
  });
}

export function loadState(): CareTrackState {
  const defaults = createDefaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CareTrackState>;
    const merged: CareTrackState = {
      version: 1,
      activeDateKey:
        typeof parsed.activeDateKey === 'string' ? parsed.activeDateKey : defaults.activeDateKey,
      waterEvents: Array.isArray(parsed.waterEvents) ? parsed.waterEvents : [],
      meals: Array.isArray(parsed.meals) ? parsed.meals : [],
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 7) : [],
      settings: {
        targets: {
          calories:
            Number(parsed.settings?.targets?.calories) > 0
              ? Number(parsed.settings?.targets?.calories)
              : defaults.settings.targets.calories,
          protein:
            Number(parsed.settings?.targets?.protein) > 0
              ? Number(parsed.settings?.targets?.protein)
              : defaults.settings.targets.protein,
          water:
            Number(parsed.settings?.targets?.water) > 0
              ? Number(parsed.settings?.targets?.water)
              : defaults.settings.targets.water,
        },
        geminiApiKey:
          typeof parsed.settings?.geminiApiKey === 'string' ? parsed.settings.geminiApiKey : '',
        geminiModel:
          typeof parsed.settings?.geminiModel === 'string' && parsed.settings.geminiModel.trim()
            ? parsed.settings.geminiModel.trim()
            : defaults.settings.geminiModel,
        soundEnabled:
          typeof parsed.settings?.soundEnabled === 'boolean' ? parsed.settings.soundEnabled : true,
        hapticsEnabled:
          typeof parsed.settings?.hapticsEnabled === 'boolean'
            ? parsed.settings.hapticsEnabled
            : true,
        reminders: {
          waterEnabled:
            typeof parsed.settings?.reminders?.waterEnabled === 'boolean'
              ? parsed.settings.reminders.waterEnabled
              : true,
          waterIntervalMin:
            parsed.settings?.reminders?.waterIntervalMin === 30 ||
            parsed.settings?.reminders?.waterIntervalMin === 45 ||
            parsed.settings?.reminders?.waterIntervalMin === 60 ||
            parsed.settings?.reminders?.waterIntervalMin === 90
              ? parsed.settings.reminders.waterIntervalMin
              : 45,
          quietHoursEnabled:
            typeof parsed.settings?.reminders?.quietHoursEnabled === 'boolean'
              ? parsed.settings.reminders.quietHoursEnabled
              : true,
          quietStart:
            typeof parsed.settings?.reminders?.quietStart === 'string'
              ? parsed.settings.reminders.quietStart
              : '23:00',
          quietEnd:
            typeof parsed.settings?.reminders?.quietEnd === 'string'
              ? parsed.settings.reminders.quietEnd
              : '07:00',
          liveAlertEnabled:
            typeof parsed.settings?.reminders?.liveAlertEnabled === 'boolean'
              ? parsed.settings.reminders.liveAlertEnabled
              : true,
          nextWaterAt:
            typeof parsed.settings?.reminders?.nextWaterAt === 'number' &&
            parsed.settings.reminders.nextWaterAt > 0
              ? parsed.settings.reminders.nextWaterAt
              : defaults.settings.reminders.nextWaterAt,
          meals:
            Array.isArray(parsed.settings?.reminders?.meals) &&
            parsed.settings.reminders.meals.length === 4
              ? parsed.settings.reminders.meals
              : defaults.settings.reminders.meals,
        },
      },
      games: {
        memory: hydrateLevels(parsed.games?.memory),
        math: hydrateLevels(parsed.games?.math),
        sequence: hydrateLevels(parsed.games?.sequence),
      },
    };
    return ensureCurrentDay(merged).state;
  } catch {
    return defaults;
  }
}

export function saveState(state: CareTrackState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota full — silently keep in-memory state
  }
}

export function recordLevelCompletion(
  games: GamesProgress,
  gameId: GameId,
  level: number,
  stars: 1 | 2 | 3,
  score: number,
  timeMs: number,
  lowerScoreIsBetter: boolean
): GamesProgress {
  const list = games[gameId].map((entry) => ({ ...entry }));
  const idx = level - 1;
  if (idx < 0 || idx >= list.length) return games;

  const current = list[idx];
  current.plays += 1;
  current.stars = Math.max(current.stars, stars) as 0 | 1 | 2 | 3;
  if (current.bestScore === 0) {
    current.bestScore = score;
  } else if (lowerScoreIsBetter) {
    current.bestScore = Math.min(current.bestScore, score);
  } else {
    current.bestScore = Math.max(current.bestScore, score);
  }
  if (!current.bestTimeMs || timeMs < current.bestTimeMs) {
    current.bestTimeMs = timeMs;
  }

  if (idx + 1 < list.length) {
    list[idx + 1].unlocked = true;
  }

  return {
    ...games,
    [gameId]: list,
  };
}
