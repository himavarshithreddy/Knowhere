package app.knowhere.space

import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.content.Context
import android.os.Build
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.knowhere.space.data.local.OfflineDatabase
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.PersistentCookieJar
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.notifications.ReminderWorker
import app.knowhere.space.widget.RandomResourceWidget
import kotlinx.serialization.json.Json
import okhttp3.Cookie
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class OfflineAndNativeFeaturesTest {

    private lateinit var context: Context
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
    }

    @Test
    fun persistentCookieJar_savesLoadsAndClearsSessionCookie() {
        val jar = PersistentCookieJar(context)
        jar.clear()

        val url = "https://theknowhere.space/api/auth/me".toHttpUrl()
        val cookie = Cookie.Builder()
            .name("token")
            .value("jwt_test_value")
            .domain("theknowhere.space")
            .path("/")
            .httpOnly()
            .secure()
            .expiresAt(System.currentTimeMillis() + 60_000)
            .build()

        jar.saveFromResponse(url, listOf(cookie))
        val loaded = jar.loadForRequest(url)
        assertEquals(1, loaded.size)
        assertEquals("token", loaded.first().name)
        assertEquals("jwt_test_value", loaded.first().value)

        jar.clear()
        assertTrue(jar.loadForRequest(url).isEmpty())
    }

    @Test
    fun offlineDatabase_persistsCategoriesResourcesAndMutationQueue() {
        val db = OfflineDatabase(context, json)
        db.clearAll()

        val cat = CategoryDto(id = "c1", name = "General", normalizedName = "general", order = 0, isDefault = true)
        db.replaceCategories(listOf(cat))
        assertEquals(1, db.getCategories().size)
        assertEquals("General", db.getCategories().first().name)

        val res = ResourceDto(
            id = "local_1",
            type = "link",
            title = "Offline Link",
            categoryId = "c1",
            url = "https://example.com",
            createdAt = "2026-12-20T10:00:00Z"
        )
        db.upsertResource(res)
        assertEquals(1, db.getResources().size)
        assertEquals("Offline Link", db.getResources().first().title)

        db.enqueueMutation("CREATE", "local_1", """{"type":"link","categoryId":"c1"}""")
        val pending = db.getPendingMutations()
        assertEquals(1, pending.size)
        assertEquals("CREATE", pending.first().operation)

        db.deletePendingMutation(pending.first().id)
        assertTrue(db.getPendingMutations().isEmpty())
        db.clearAll()
    }

    @Test
    fun reminderWorker_createsNotificationChannel() {
        ReminderWorker.ensureChannel(context)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = context.getSystemService(NotificationManager::class.java)
            val channel = nm.getNotificationChannel(ReminderWorker.CHANNEL_ID)
            assertNotNull(channel)
            assertEquals("Knowhere Reminders", channel.name.toString())
        }
    }

    @Test
    fun randomResourceWidget_updatesWithoutError() {
        val db = KnowhereApp.instance.offlineDatabase
        db.upsertResource(
            ResourceDto(
                id = "widget_res_1",
                type = "note",
                title = "Widget Discovery",
                description = "Tap to open",
                categoryId = "c1",
                createdAt = "2026-12-20T10:00:00Z"
            )
        )
        val manager = AppWidgetManager.getInstance(context)
        RandomResourceWidget.updateWidget(context, manager, 999)
        db.clearAll()
    }
}
