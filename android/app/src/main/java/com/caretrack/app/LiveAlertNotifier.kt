package com.caretrack.app

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.util.Calendar
import kotlin.math.ceil
import kotlin.math.max

/**
 * Zero-battery-drain event-driven Live Alert notification manager.
 * - Uses native Android Chronometer countdown so the OS renders live ticking without waking app CPU.
 * - Updates strictly on user actions (+250 ml, meal log, settings change) or AlarmManager slot triggers.
 * - Supports Android 16+ Promoted Live Updates / OnePlus Live Alerts via compatible metadata flags
 *   while falling back cleanly to a compact ongoing pill on older Android versions.
 */
object LiveAlertNotifier {
    const val CHANNEL_LIVE_ALERT = "caretrack_live_alert"
    const val CHANNEL_WATER_PING = "caretrack_water_ping"

    const val NOTIF_ID_LIVE_ALERT = 1001
    const val NOTIF_ID_WATER_PING = 1002

    const val ACTION_ADD_WATER_250 = "com.caretrack.app.ACTION_ADD_WATER_250"
    const val ACTION_WATER_ALARM = "com.caretrack.app.ACTION_WATER_ALARM"

    private const val EXTRA_REQUEST_PROMOTED_ONGOING = "android.requestPromotedOngoing"
    private const val ALARM_REQUEST_CODE = 9001
    private const val ACTION_WATER_REQUEST_CODE = 9002
    private const val OPEN_APP_REQUEST_CODE = 9003

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        if (nm.getNotificationChannel(CHANNEL_LIVE_ALERT) == null) {
            val ch = NotificationChannel(
                CHANNEL_LIVE_ALERT,
                "CareTrack Live Alert Pill",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Ongoing low-battery hydration & calorie summary pill"
                setShowBadge(false)
                enableVibration(false)
                enableLights(false)
                setSound(null, null)
                lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
            }
            nm.createNotificationChannel(ch)
        }

        if (nm.getNotificationChannel(CHANNEL_WATER_PING) == null) {
            val pingCh = NotificationChannel(
                CHANNEL_WATER_PING,
                "Water Reminders",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Scheduled water check-in alerts outside quiet hours"
                enableVibration(true)
                lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
            }
            nm.createNotificationChannel(pingCh)
        }
    }

    fun showOrUpdateLiveAlert(context: Context, snapshot: LiveAlertSnapshot): Boolean {
        if (!snapshot.enabled) {
            cancelLiveAlert(context)
            return false
        }
        val nm = NotificationManagerCompat.from(context)
        if (!nm.areNotificationsEnabled()) {
            return false
        }

        ensureChannels(context)

        val nowMs = System.currentTimeMillis()
        val calNow = Calendar.getInstance().apply { timeInMillis = nowMs }
        val inQuiet = snapshot.quietHoursEnabled &&
            LiveAlertStore.isInQuietHours(calNow, snapshot.quietStart, snapshot.quietEnd)

        val targetTime = if (snapshot.nextWaterAt > nowMs) snapshot.nextWaterAt else 0L
        val nextLabel = when {
            !snapshot.waterEnabled -> "Reminders off"
            inQuiet -> "Quiet till ${snapshot.quietEnd}"
            targetTime > 0L -> {
                val mins = max(0, ceil((targetTime - nowMs) / 60_000.0).toInt())
                if (mins >= 60) "Next: ${mins / 60}h ${mins % 60}m" else "Next: ${mins}m"
            }
            else -> "Due now"
        }

        val openAppIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPending = PendingIntent.getActivity(
            context,
            OPEN_APP_REQUEST_CODE,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val addWaterIntent = Intent(context, LiveAlertActionReceiver::class.java).apply {
            action = ACTION_ADD_WATER_250
        }
        val addWaterPending = PendingIntent.getBroadcast(
            context,
            ACTION_WATER_REQUEST_CODE,
            addWaterIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val title = "Water: ${snapshot.waterMl}/${snapshot.waterTargetMl} ml • $nextLabel"
        val body = "Kcal left: ${snapshot.kcalLeft} • Protein left: ${snapshot.proteinLeft.toInt()}g"

        val extras = Bundle().apply {
            putBoolean(EXTRA_REQUEST_PROMOTED_ONGOING, true)
        }

        val builder = NotificationCompat.Builder(context, CHANNEL_LIVE_ALERT)
            .setSmallIcon(R.drawable.ic_stat_caretrack)
            .setColor(0xFFE5E7EB.toInt())
            .setContentTitle(title)
            .setContentText(body)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(openPending)
            .setProgress(snapshot.waterTargetMl, snapshot.waterMl.coerceAtMost(snapshot.waterTargetMl), false)
            .addExtras(extras)
            .addAction(0, "+250 ml", addWaterPending)

        // Native OS-rendered Chronometer countdown (zero app CPU wake-ups)
        if (snapshot.waterEnabled && !inQuiet && targetTime > nowMs) {
            builder
                .setShowWhen(true)
                .setWhen(targetTime)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
        } else {
            builder
                .setShowWhen(false)
                .setUsesChronometer(false)
        }

        // Android 16 (API 36+) Promoted Live Updates short status pill text via safe reflection
        if (Build.VERSION.SDK_INT >= 36) {
            try {
                val shortPill = "${snapshot.waterMl}/${snapshot.waterTargetMl}"
                val method = builder.javaClass.getMethod("setShortCriticalText", String::class.java)
                method.invoke(builder, shortPill)
            } catch (_: Exception) {
                // Safe fallback on older OS revisions
            }
        }

        return try {
            nm.notify(NOTIF_ID_LIVE_ALERT, builder.build())
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun showWaterReminderPing(context: Context, snapshot: LiveAlertSnapshot) {
        val nm = NotificationManagerCompat.from(context)
        if (!nm.areNotificationsEnabled()) return
        ensureChannels(context)

        val openAppIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPending = PendingIntent.getActivity(
            context,
            OPEN_APP_REQUEST_CODE,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val addWaterIntent = Intent(context, LiveAlertActionReceiver::class.java).apply {
            action = ACTION_ADD_WATER_250
        }
        val addWaterPending = PendingIntent.getBroadcast(
            context,
            ACTION_WATER_REQUEST_CODE,
            addWaterIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notif = NotificationCompat.Builder(context, CHANNEL_WATER_PING)
            .setSmallIcon(R.drawable.ic_stat_caretrack)
            .setColor(0xFFE5E7EB.toInt())
            .setContentTitle("Time for a sip of water")
            .setContentText("Today: ${snapshot.waterMl}/${snapshot.waterTargetMl} ml • Tap +250 ml right here")
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(openPending)
            .addAction(0, "+250 ml", addWaterPending)
            .build()

        try {
            nm.notify(NOTIF_ID_WATER_PING, notif)
        } catch (_: SecurityException) {
            // Permission revoked
        }
    }

    fun cancelLiveAlert(context: Context) {
        NotificationManagerCompat.from(context).cancel(NOTIF_ID_LIVE_ALERT)
    }

    fun cancelWaterPing(context: Context) {
        NotificationManagerCompat.from(context).cancel(NOTIF_ID_WATER_PING)
    }

    fun scheduleNextWaterAlarm(context: Context, snapshot: LiveAlertSnapshot) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, LiveAlertAlarmReceiver::class.java).apply {
            action = ACTION_WATER_ALARM
        }
        val pending = PendingIntent.getBroadcast(
            context,
            ALARM_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        if (!snapshot.waterEnabled) {
            alarmManager.cancel(pending)
            return
        }

        val nowMs = System.currentTimeMillis()
        val triggerAt = if (snapshot.nextWaterAt > nowMs + 5_000L) {
            snapshot.nextWaterAt
        } else {
            LiveAlertStore.computeNextWaterAt(
                snapshot.waterIntervalMin,
                snapshot.quietHoursEnabled,
                snapshot.quietStart,
                snapshot.quietEnd,
                nowMs
            )
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending)
        } else {
            alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAt, pending)
        }
    }
}
