package com.caretrack.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Restores the ongoing Live Alert pill and single next AlarmManager slot after reboot/update.
 */
class LiveAlertBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) {
            return
        }
        val snapshot = LiveAlertStore.loadSnapshot(context) ?: return
        if (snapshot.enabled) {
            LiveAlertNotifier.showOrUpdateLiveAlert(context, snapshot)
        }
        if (snapshot.waterEnabled) {
            LiveAlertNotifier.scheduleNextWaterAlarm(context, snapshot)
        }
    }
}
