package com.caretrack.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class LiveAlertSnapshot(
    val enabled: Boolean,
    val waterMl: Int,
    val waterTargetMl: Int,
    val kcalLeft: Int,
    val proteinLeft: Double,
    val nextWaterAt: Long,
    val waterIntervalMin: Int,
    val quietHoursEnabled: Boolean,
    val quietStart: String,
    val quietEnd: String,
    val waterEnabled: Boolean,
    val dateKey: String
)

object LiveAlertStore {
    private const val PREFS_NAME = "caretrack_live_alert_prefs"
    private const val KEY_SNAPSHOT = "snapshot_json"
    private const val KEY_PENDING_WATER = "pending_water_events"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun currentDateKey(nowMs: Long = System.currentTimeMillis()): String {
        return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(nowMs))
    }

    fun saveSnapshot(context: Context, snapshot: LiveAlertSnapshot) {
        val obj = JSONObject().apply {
            put("enabled", snapshot.enabled)
            put("waterMl", snapshot.waterMl)
            put("waterTargetMl", snapshot.waterTargetMl)
            put("kcalLeft", snapshot.kcalLeft)
            put("proteinLeft", snapshot.proteinLeft)
            put("nextWaterAt", snapshot.nextWaterAt)
            put("waterIntervalMin", snapshot.waterIntervalMin)
            put("quietHoursEnabled", snapshot.quietHoursEnabled)
            put("quietStart", snapshot.quietStart)
            put("quietEnd", snapshot.quietEnd)
            put("waterEnabled", snapshot.waterEnabled)
            put("dateKey", snapshot.dateKey)
        }
        prefs(context).edit().putString(KEY_SNAPSHOT, obj.toString()).apply()
    }

    fun loadSnapshot(context: Context): LiveAlertSnapshot? {
        val raw = prefs(context).getString(KEY_SNAPSHOT, null) ?: return null
        return try {
            val obj = JSONObject(raw)
            LiveAlertSnapshot(
                enabled = obj.optBoolean("enabled", true),
                waterMl = obj.optInt("waterMl", 0),
                waterTargetMl = obj.optInt("waterTargetMl", 2500).coerceAtLeast(1),
                kcalLeft = obj.optInt("kcalLeft", 1650).coerceAtLeast(0),
                proteinLeft = obj.optDouble("proteinLeft", 55.0).coerceAtLeast(0.0),
                nextWaterAt = obj.optLong("nextWaterAt", 0L),
                waterIntervalMin = obj.optInt("waterIntervalMin", 45).coerceAtLeast(15),
                quietHoursEnabled = obj.optBoolean("quietHoursEnabled", true),
                quietStart = obj.optString("quietStart", "23:00"),
                quietEnd = obj.optString("quietEnd", "07:00"),
                waterEnabled = obj.optBoolean("waterEnabled", true),
                dateKey = obj.optString("dateKey", currentDateKey())
            )
        } catch (_: Exception) {
            null
        }
    }

    /**
     * Records a "+250 ml" action tapped directly from the Live Alert notification shade
     * without launching the WebView or running any background service.
     */
    fun recordQuickWater(context: Context, amountMl: Int = 250): LiveAlertSnapshot {
        val nowMs = System.currentTimeMillis()
        val today = currentDateKey(nowMs)
        val existing = loadSnapshot(context) ?: LiveAlertSnapshot(
            enabled = true,
            waterMl = 0,
            waterTargetMl = 2500,
            kcalLeft = 1650,
            proteinLeft = 55.0,
            nextWaterAt = 0L,
            waterIntervalMin = 45,
            quietHoursEnabled = true,
            quietStart = "23:00",
            quietEnd = "07:00",
            waterEnabled = true,
            dateKey = today
        )

        val baseWater = if (existing.dateKey == today) existing.waterMl else 0
        val nextWaterAt = if (existing.waterEnabled) {
            computeNextWaterAt(
                existing.waterIntervalMin,
                existing.quietHoursEnabled,
                existing.quietStart,
                existing.quietEnd,
                nowMs
            )
        } else {
            existing.nextWaterAt
        }

        val updated = existing.copy(
            dateKey = today,
            waterMl = baseWater + amountMl,
            nextWaterAt = nextWaterAt
        )
        saveSnapshot(context, updated)

        // Append event to queue so WebView reconciles seamlessly on next resume
        val queue = try {
            JSONArray(prefs(context).getString(KEY_PENDING_WATER, "[]"))
        } catch (_: Exception) {
            JSONArray()
        }
        val event = JSONObject().apply {
            put("id", "nat_${nowMs}_${amountMl}")
            put("amount", amountMl)
            put("timestamp", nowMs)
        }
        queue.put(event)
        prefs(context).edit().putString(KEY_PENDING_WATER, queue.toString()).apply()

        return updated
    }

    fun consumePendingWaterEvents(context: Context): Pair<JSONArray, LiveAlertSnapshot?> {
        val raw = prefs(context).getString(KEY_PENDING_WATER, "[]") ?: "[]"
        val arr = try {
            JSONArray(raw)
        } catch (_: Exception) {
            JSONArray()
        }
        prefs(context).edit().remove(KEY_PENDING_WATER).apply()
        return Pair(arr, loadSnapshot(context))
    }

    private fun parseMinutes(hhmm: String): Int {
        val parts = hhmm.split(":")
        val h = parts.getOrNull(0)?.toIntOrNull() ?: 0
        val m = parts.getOrNull(1)?.toIntOrNull() ?: 0
        return h * 60 + m
    }

    fun isInQuietHours(cal: Calendar, quietStart: String, quietEnd: String): Boolean {
        val nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
        val start = parseMinutes(quietStart)
        val end = parseMinutes(quietEnd)
        if (start == end) return false
        return if (start > end) {
            nowMin >= start || nowMin < end
        } else {
            nowMin >= start && nowMin < end
        }
    }

    fun computeNextWaterAt(
        intervalMin: Int,
        quietHoursEnabled: Boolean,
        quietStart: String,
        quietEnd: String,
        fromMs: Long = System.currentTimeMillis()
    ): Long {
        val cal = Calendar.getInstance().apply {
            timeInMillis = fromMs + intervalMin.toLong() * 60_000L
        }
        if (quietHoursEnabled && isInQuietHours(cal, quietStart, quietEnd)) {
            val startMin = parseMinutes(quietStart)
            val endMin = parseMinutes(quietEnd)
            val targetMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
            if (startMin > endMin && targetMin >= startMin) {
                cal.add(Calendar.DAY_OF_YEAR, 1)
            }
            cal.set(Calendar.HOUR_OF_DAY, endMin / 60)
            cal.set(Calendar.MINUTE, endMin % 60)
            cal.set(Calendar.SECOND, 0)
            cal.set(Calendar.MILLISECOND, 0)
            if (cal.timeInMillis <= fromMs) {
                cal.add(Calendar.DAY_OF_YEAR, 1)
            }
        }
        return cal.timeInMillis
    }
}
