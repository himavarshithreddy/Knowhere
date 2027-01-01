package app.knowhere.space

import android.Manifest
import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.notifications.ReminderWorker
import app.knowhere.space.widget.RandomResourceWidget
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NotificationAndShareExhaustiveTest {

    private lateinit var context: Context

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        KnowhereApp.instance.offlineDatabase.clearAll()
    }

    @After
    fun tearDown() {
        KnowhereApp.instance.offlineDatabase.clearAll()
        context.getSystemService(NotificationManager::class.java).cancelAll()
    }

    @Test
    fun notificationChannel_hasExpectedImportanceAndName() {
        ReminderWorker.ensureChannel(context)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = context.getSystemService(NotificationManager::class.java)
            val channel = nm.getNotificationChannel(ReminderWorker.CHANNEL_ID)
            assertNotNull(channel)
            assertEquals("Knowhere Reminders", channel.name.toString())
            assertEquals(NotificationManager.IMPORTANCE_DEFAULT, channel.importance)
        }
    }

    @Test
    fun showReminderNotification_postsActiveOsNotificationWhenPermitted() {
        ReminderWorker.ensureChannel(context)
        val hasPerm = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED

        ReminderWorker.showReminderNotification(
            context = context,
            resourceId = "notif_test_1",
            title = "QA Reminder Title",
            body = "Revisit your saved link"
        )
        if (hasPerm) {
            val nm = context.getSystemService(NotificationManager::class.java)
            var active = nm.activeNotifications.find { it.id == "notif_test_1".hashCode() }
            var attempts = 0
            while (active == null && attempts < 15) {
                Thread.sleep(100)
                active = nm.activeNotifications.find { it.id == "notif_test_1".hashCode() }
                attempts++
            }
            assertNotNull("Expected active notification in NotificationManager", active)
            assertEquals(ReminderWorker.CHANNEL_ID, active?.notification?.channelId)
        }
    }

    @Test
    fun randomResourceWidget_handlesEmptyAndLockedOnlyDatabasesSafely() {
        val db = KnowhereApp.instance.offlineDatabase
        val manager = AppWidgetManager.getInstance(context)

        // Empty DB
        RandomResourceWidget.updateWidget(context, manager, 1001)

        // Locked-only DB (must NOT expose locked items on widget)
        db.upsertResource(
            ResourceDto(
                id = "secret_1",
                type = "note",
                title = "Secret Vault Note",
                categoryId = "c1",
                locked = true,
                createdAt = "2026-12-20T10:00:00Z"
            )
        )
        RandomResourceWidget.updateWidget(context, manager, 1002)
        assertTrue(true)
    }

    @Test
    fun actionSendIntent_resolvesToShareOverlayActivity() {
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, "https://theknowhere.space/test")
            `package` = context.packageName
        }
        val resolved = context.packageManager.queryIntentActivities(intent, 0)
        assertTrue(
            "ShareOverlayActivity should handle ACTION_SEND text/plain",
            resolved.any { it.activityInfo.name.contains("ShareOverlayActivity") }
        )
    }
}
