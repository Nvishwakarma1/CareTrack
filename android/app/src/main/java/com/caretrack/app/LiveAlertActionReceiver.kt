package com.caretrack.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Handles the inline "+250 ml" button directly from the notification shade or Live Alert pill.
 * Zero WebView launch, zero foreground service, zero polling.
 */
class LiveAlertActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != LiveAlertNotifier.ACTION_ADD_WATER_250) return
        val updated = LiveAlertStore.recordQuickWater(context, 250)
        LiveAlertNotifier.cancelWaterPing(context)
        LiveAlertNotifier.showOrUpdateLiveAlert(context, updated)
        LiveAlertNotifier.scheduleNextWaterAlarm(context, updated)
    }
}
