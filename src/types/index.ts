export type TabKey = 'home' | 'food' | 'games' | 'reminders';

export interface MacroTargets {
  calories: number; // default 1650 kcal (sedentary caregiver)
  protein: number;  // default 55 g
  water: number;    // default 2500 ml
}

export interface MealEntry {
  id: string;
  name: string;
  portion: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  advice?: string;
  source: 'ai-photo' | 'ai-text' | 'manual';
  timestamp: number; // epoch ms
}

export interface WaterEvent {
  id: string;
  amount: number; // ml
  timestamp: number;
}

export interface DaySummary {
  dateKey: string; // YYYY-MM-DD local
  waterMl: number;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  mealsCount: number;
  targetCalories: number;
  targetProtein: number;
  targetWater: number;
}

export type WaterIntervalMinutes = 30 | 45 | 60 | 90;

export interface MealReminderTime {
  id: 'breakfast' | 'lunch' | 'snack' | 'dinner';
  label: string;
  time: string; // HH:MM (24h)
  enabled: boolean;
}

export interface ReminderSettings {
  waterEnabled: boolean;
  waterIntervalMin: WaterIntervalMinutes;
  quietHoursEnabled: boolean;
  quietStart: string; // HH:MM e.g. '23:00'
  quietEnd: string;   // HH:MM e.g. '07:00'
  liveAlertEnabled: boolean;
  nextWaterAt: number; // epoch ms for native Chronometer countdown
  meals: MealReminderTime[];
}

export interface AppSettings {
  targets: MacroTargets;
  geminiApiKey: string;
  geminiModel: string;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  reminders: ReminderSettings;
}

export type GameId = 'memory' | 'math' | 'sequence';

export interface LevelProgress {
  level: number;
  unlocked: boolean;
  stars: 0 | 1 | 2 | 3;
  bestScore: number; // moves for memory, score for math, time(ms) for sequence
  bestTimeMs?: number;
  plays: number;
}

export type GamesProgress = Record<GameId, LevelProgress[]>;

export interface CareTrackState {
  version: number;
  activeDateKey: string; // YYYY-MM-DD local
  waterEvents: WaterEvent[];
  meals: MealEntry[];
  history: DaySummary[]; // last 7 completed days (newest first)
  settings: AppSettings;
  games: GamesProgress;
}

export interface FoodEstimateResult {
  mealName: string;
  portion: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  advice: string;
  source: 'ai-photo' | 'ai-text' | 'manual';
  confidence?: 'high' | 'medium' | 'low';
}

export interface ToastMessage {
  id: number;
  text: string;
  detail?: string;
}
