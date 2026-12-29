package com.caretrack.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.util.Calendar

/**
 * Event-driven AlarmManager trigger for the next scheduled water slot.
 * Respects quiet hours, updates the Live Alert pill, and chains the single next alarm.
 */
class LiveAlertAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != LiveAlertNotifier.ACTION_WATER_ALARM) return
        val snapshot = LiveAlertStore.loadSnapshot(context) ?: return
        if (!snapshot.waterEnabled) return

        val nowMs = System.currentTimeMillis()
        val calNow = Calendar.getInstance().apply { timeInMillis = nowMs }
        val inQuiet = snapshot.quietHoursEnabled &&
            LiveAlertStore.isInQuietHours(calNow, snapshot.quietStart, snapshot.quietEnd)

        val nextAt = LiveAlertStore.computeNextWaterAt(
            snapshot.waterIntervalMin,
            snapshot.quietHoursEnabled,
            snapshot.quietStart,
            snapshot.quietEnd,
            nowMs
        )
        val refreshed = snapshot.copy(nextWaterAt = nextAt)
        LiveAlertStore.saveSnapshot(context, refreshed)

        if (!inQuiet) {
            LiveAlertNotifier.showWaterReminderPing(context, refreshed)
        }
        LiveAlertNotifier.showOrUpdateLiveAlert(context, refreshed)
        LiveAlertNotifier.scheduleNextWaterAlarm(context, refreshed)
    }
}
