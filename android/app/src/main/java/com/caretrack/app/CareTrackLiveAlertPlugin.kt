package com.caretrack.app

import android.Manifest
import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

@CapacitorPlugin(
    name = "CareTrackLiveAlert",
    permissions = [
        Permission(
            alias = "notifications",
            strings = [Manifest.permission.POST_NOTIFICATIONS]
        )
    ]
)
class CareTrackLiveAlertPlugin : Plugin() {

    @PluginMethod
    fun updateLiveAlert(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("Missing Android context")
            return
        }

        val snapshot = LiveAlertSnapshot(
            enabled = call.getBoolean("enabled", true) ?: true,
            waterMl = call.getInt("waterMl", 0) ?: 0,
            waterTargetMl = (call.getInt("waterTargetMl", 2500) ?: 2500).coerceAtLeast(1),
            kcalLeft = (call.getInt("kcalLeft", 1650) ?: 1650).coerceAtLeast(0),
            proteinLeft = (call.getDouble("proteinLeft", 55.0) ?: 55.0).coerceAtLeast(0.0),
            nextWaterAt = call.getLong("nextWaterAt", 0L) ?: 0L,
            waterIntervalMin = (call.getInt("waterIntervalMin", 45) ?: 45).coerceAtLeast(15),
            quietHoursEnabled = call.getBoolean("quietHoursEnabled", true) ?: true,
            quietStart = call.getString("quietStart", "23:00") ?: "23:00",
            quietEnd = call.getString("quietEnd", "07:00") ?: "07:00",
            waterEnabled = call.getBoolean("waterEnabled", true) ?: true,
            dateKey = call.getString("dateKey", LiveAlertStore.currentDateKey())
                ?: LiveAlertStore.currentDateKey()
        )

        LiveAlertStore.saveSnapshot(ctx, snapshot)
        val posted = LiveAlertNotifier.showOrUpdateLiveAlert(ctx, snapshot)
        LiveAlertNotifier.scheduleNextWaterAlarm(ctx, snapshot)

        val ret = JSObject().apply {
            put("posted", posted)
        }
        call.resolve(ret)
    }

    @PluginMethod
    fun cancelLiveAlert(call: PluginCall) {
        val ctx = context ?: run {
            call.resolve()
            return
        }
        val existing = LiveAlertStore.loadSnapshot(ctx)
        if (existing != null) {
            LiveAlertStore.saveSnapshot(ctx, existing.copy(enabled = false))
        }
        LiveAlertNotifier.cancelLiveAlert(ctx)
        call.resolve()
    }

    @PluginMethod
    fun consumePendingWaterEvents(call: PluginCall) {
        val ctx = context ?: run {
            call.resolve(JSObject().apply {
                put("events", org.json.JSONArray())
                put("nextWaterAt", 0L)
            })
            return
        }
        val (events, snapshot) = LiveAlertStore.consumePendingWaterEvents(ctx)
        val ret = JSObject().apply {
            put("dateKey", snapshot?.dateKey ?: LiveAlertStore.currentDateKey())
            put("events", events)
            put("nextWaterAt", snapshot?.nextWaterAt ?: 0L)
        }
        call.resolve(ret)
    }

    @PluginMethod
    fun getCapabilities(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("Missing context")
            return
        }
        val nm = NotificationManagerCompat.from(ctx)
        val exactAllowed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            am.canScheduleExactAlarms()
        } else {
            true
        }
        val ret = JSObject().apply {
            put("androidSdk", Build.VERSION.SDK_INT)
            put("supportsPromotedLiveUpdates", Build.VERSION.SDK_INT >= 36)
            put("notificationsEnabled", nm.areNotificationsEnabled())
            put("exactAlarmsAllowed", exactAllowed)
        }
        call.resolve(ret)
    }

    @PluginMethod
    fun requestNotificationPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            val enabled = NotificationManagerCompat.from(context).areNotificationsEnabled()
            call.resolve(JSObject().put("granted", enabled))
            return
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias("notifications", call, "notificationPermissionCallback")
    }

    @PermissionCallback
    private fun notificationPermissionCallback(call: PluginCall) {
        val granted = getPermissionState("notifications") == PermissionState.GRANTED ||
            NotificationManagerCompat.from(context).areNotificationsEnabled()
        call.resolve(JSObject().put("granted", granted))
    }

    @PluginMethod
    fun openNotificationSettings(call: PluginCall) {
        val ctx = context ?: run {
            call.resolve()
            return
        }
        val intent = Intent().apply {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                action = Settings.ACTION_APP_NOTIFICATION_SETTINGS
                putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName)
            } else {
                action = Settings.ACTION_APPLICATION_DETAILS_SETTINGS
                data = android.net.Uri.fromParts("package", ctx.packageName, null)
            }
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        ctx.startActivity(intent)
        call.resolve()
    }
}
