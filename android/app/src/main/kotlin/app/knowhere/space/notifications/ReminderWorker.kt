package app.knowhere.space.notifications

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import app.knowhere.space.KnowhereApp
import app.knowhere.space.MainActivity
import app.knowhere.space.R
import app.knowhere.space.ui.components.resourceDisplayTitle
import java.time.Instant
import java.util.concurrent.TimeUnit

class ReminderWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val app = KnowhereApp.instance
        // Sync with server first when online so reminders already delivered via FCM (remindAt cleared on server)
        // are not fired a second time by the local WorkManager fallback.
        runCatching { app.dataRepository.refresh(background = true) }

        val resources = app.offlineDatabase.getResources()
        val now = Instant.now()
        val prefs = applicationContext.getSharedPreferences("knowhere_notified", Context.MODE_PRIVATE)

        ensureChannel(applicationContext)

        for (res in resources) {
            val remindAt = res.remindAt ?: continue
            if (res.deletedAt != null || res.locked) continue
            val due = runCatching { Instant.parse(remindAt) }.getOrNull() ?: continue
            val key = "${res.id}_$remindAt"
            val recentFcmTs = prefs.getLong("fcm_${res.id}", 0L)
            val recentlyNotifiedByFcm = recentFcmTs > 0L && (System.currentTimeMillis() - recentFcmTs) < 24 * 60 * 60 * 1000L
            if (!due.isAfter(now) && !prefs.getBoolean(key, false) && !recentlyNotifiedByFcm) {
                showReminderNotification(
                    context = applicationContext,
                    resourceId = res.id,
                    title = resourceDisplayTitle(res),
                    body = res.description.ifBlank { "Tap to revisit this discovery." }
                )
                prefs.edit().putBoolean(key, true).apply()
            }
        }
        return Result.success()
    }

    companion object {
        const val CHANNEL_ID = "knowhere_reminders"
        const val EXTRA_RESOURCE_ID = "extra_open_resource_id"
        private const val WORK_NAME = "knowhere_reminder_poll"

        fun markNotifiedByFcm(context: Context, resourceId: String) {
            if (resourceId.isBlank() || resourceId.startsWith("fcm_")) return
            val prefs = context.getSharedPreferences("knowhere_notified", Context.MODE_PRIVATE)
            prefs.edit().putLong("fcm_$resourceId", System.currentTimeMillis()).apply()
        }

        fun schedulePeriodic(context: Context) {
            val request = PeriodicWorkRequestBuilder<ReminderWorker>(15, TimeUnit.MINUTES).build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val manager = context.getSystemService(NotificationManager::class.java)
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Knowhere Reminders",
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "Scheduled discovery reminders and rediscovery prompts"
                }
                manager.createNotificationChannel(channel)
            }
        }

        fun showReminderNotification(
            context: Context,
            resourceId: String,
            title: String,
            body: String
        ) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                return
            }

            val intent = Intent(context, MainActivity::class.java).apply {
                `package` = context.packageName
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra(EXTRA_RESOURCE_ID, resourceId)
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                resourceId.hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_launcher_foreground)
                .setContentTitle(title)
                .setContentText(body)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build()

            NotificationManagerCompat.from(context).notify(resourceId.hashCode(), notification)
        }
    }
}
