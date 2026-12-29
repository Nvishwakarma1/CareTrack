import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { CareTrackState, MealReminderTime } from '../types';
import { computeDayTotals } from './storage';
import { parseHHMM } from './date';

export interface LiveAlertPayload {
  enabled: boolean;
  waterMl: number;
  waterTargetMl: number;
  kcalLeft: number;
  proteinLeft: number;
  nextWaterAt: number;
  waterIntervalMin: number;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  waterEnabled: boolean;
  dateKey: string;
}

export interface PendingNativeWaterSync {
  dateKey: string;
  events: Array<{ id: string; amount: number; timestamp: number }>;
  nextWaterAt: number;
}

export interface NativeCapabilities {
  androidSdk: number;
  supportsPromotedLiveUpdates: boolean;
  notificationsEnabled: boolean;
  exactAlarmsAllowed: boolean;
}

interface CareTrackLiveAlertPluginInterface {
  updateLiveAlert(payload: LiveAlertPayload): Promise<{ posted: boolean }>;
  cancelLiveAlert(): Promise<void>;
  consumePendingWaterEvents(): Promise<PendingNativeWaterSync>;
  getCapabilities(): Promise<NativeCapabilities>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  openNotificationSettings(): Promise<void>;
}

const CareTrackLiveAlert = registerPlugin<CareTrackLiveAlertPluginInterface>(
  'CareTrackLiveAlert'
);

const MEAL_NOTIFICATION_BASE_ID = 4200;

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getLiveAlertCapabilities(): Promise<NativeCapabilities> {
  if (!isNativeAndroid()) {
    const webPerm =
      typeof Notification !== 'undefined' ? Notification.permission === 'granted' : false;
    return {
      androidSdk: 0,
      supportsPromotedLiveUpdates: false,
      notificationsEnabled: webPerm,
      exactAlarmsAllowed: false,
    };
  }
  try {
    return await CareTrackLiveAlert.getCapabilities();
  } catch {
    return {
      androidSdk: 0,
      supportsPromotedLiveUpdates: false,
      notificationsEnabled: false,
      exactAlarmsAllowed: false,
    };
  }
}

export async function requestAppNotificationPermission(): Promise<boolean> {
  if (isNativeAndroid()) {
    try {
      const res = await CareTrackLiveAlert.requestNotificationPermission();
      if (res.granted) return true;
    } catch {
      // Fallback to Capacitor LocalNotifications prompt
    }
    try {
      const status = await LocalNotifications.requestPermissions();
      return status.display === 'granted';
    } catch {
      return false;
    }
  }
  if (typeof Notification !== 'undefined' && typeof Notification.requestPermission === 'function') {
    const res = await Notification.requestPermission();
    return res === 'granted';
  }
  return false;
}

export async function openSystemNotificationSettings(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await CareTrackLiveAlert.openNotificationSettings();
  } catch {
    // Ignore on unsupported builds
  }
}

/**
 * Event-driven push to the native Android ongoing Live Alert notification.
 * Zero polling, zero wake locks: the OS renders the Chronometer countdown natively.
 */
export async function syncLiveAlertNotification(state: CareTrackState): Promise<void> {
  if (!isNativeAndroid()) return;
  const totals = computeDayTotals(state.waterEvents, state.meals);
  const { targets, reminders } = state.settings;
  const kcalLeft = Math.max(0, Math.round(targets.calories - totals.calories));
  const proteinLeft = Math.max(0, Math.round((targets.protein - totals.protein) * 10) / 10);

  try {
    if (!reminders.liveAlertEnabled) {
      await CareTrackLiveAlert.cancelLiveAlert();
      return;
    }
    await CareTrackLiveAlert.updateLiveAlert({
      enabled: reminders.liveAlertEnabled,
      waterMl: totals.waterMl,
      waterTargetMl: targets.water,
      kcalLeft,
      proteinLeft,
      nextWaterAt: reminders.nextWaterAt,
      waterIntervalMin: reminders.waterIntervalMin,
      quietHoursEnabled: reminders.quietHoursEnabled,
      quietStart: reminders.quietStart,
      quietEnd: reminders.quietEnd,
      waterEnabled: reminders.waterEnabled,
      dateKey: state.activeDateKey,
    });
  } catch {
    // Plugin may be unavailable in pure web context
  }
}

/**
 * Pulls any "+250 ml" quick actions tapped directly from the notification shade
 * while the app was closed or backgrounded.
 */
export async function drainPendingNativeWaterEvents(): Promise<PendingNativeWaterSync | null> {
  if (!isNativeAndroid()) return null;
  try {
    const result = await CareTrackLiveAlert.consumePendingWaterEvents();
    if (!result || !Array.isArray(result.events) || result.events.length === 0) {
      return null;
    }
    return result;
  } catch {
    return null;
  }
}

/**
 * Schedules daily meal check-in local notifications via Capacitor LocalNotifications.
 * Water reminders are handled natively via event-driven AlarmManager inside CareTrackLiveAlert.
 */
export async function syncMealReminders(meals: MealReminderTime[]): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    const ids = meals.map((_, i) => ({ id: MEAL_NOTIFICATION_BASE_ID + i }));
    await LocalNotifications.cancel({ notifications: ids });

    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    const notifications = meals
      .map((meal, idx) => {
        if (!meal.enabled) return null;
        const mins = parseHHMM(meal.time);
        const hour = Math.floor(mins / 60);
        const minute = mins % 60;
        return {
          id: MEAL_NOTIFICATION_BASE_ID + idx,
          title: `CareTrack • ${meal.label}`,
          body: `Quick check-in: log your ${meal.label.toLowerCase()} with Food AI or tap to add.`,
          channelId: 'caretrack_meals',
          schedule: {
            on: { hour, minute },
            repeats: true,
            allowWhileIdle: true,
          },
          smallIcon: 'ic_stat_caretrack',
          iconColor: '#E5E7EB',
        };
      })
      .filter((n): n is NonNullable<typeof n> => n !== null);

    if (notifications.length > 0) {
      await LocalNotifications.createChannel({
        id: 'caretrack_meals',
        name: 'Meal Check-ins',
        description: 'Daily Breakfast, Lunch, Snack, and Dinner reminders',
        importance: 3,
        visibility: 1,
        sound: undefined,
      }).catch(() => undefined);

      await LocalNotifications.schedule({ notifications });
    }
  } catch {
    // Graceful no-op if notifications denied
  }
}
