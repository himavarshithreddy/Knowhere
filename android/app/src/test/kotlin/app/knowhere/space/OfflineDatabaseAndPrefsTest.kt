package app.knowhere.space

import android.app.Application
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import app.knowhere.space.data.local.OfflineDatabase
import app.knowhere.space.data.local.ThemePreferences
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.NetworkModule
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.updater.UpdateCheckResult
import app.knowhere.space.updater.UpdateManager
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [35])
class OfflineDatabaseAndPrefsTest {

    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    @Test
    fun offlineDatabase_crud_upgrade_and_mutations() {
        val ctx = ApplicationProvider.getApplicationContext<Context>()
        val db = OfflineDatabase(ctx, json)
        db.clearAll()

        val cat1 = CategoryDto(id = "c1", name = "General", order = 0, isDefault = true)
        val cat2 = CategoryDto(id = "c2", name = "Systems", order = 1)
        db.replaceCategories(listOf(cat2, cat1))
        val cats = db.getCategories()
        assertEquals(listOf("c1", "c2"), cats.map { it.id })

        val r1 = ResourceDto(id = "r1", type = "link", title = "Redis", createdAt = "2026-01-01T00:00:00Z")
        val r2 = ResourceDto(id = "r2", type = "note", title = "DDIA", createdAt = "2026-01-02T00:00:00Z")
        db.replaceResources(listOf(r1, r2))
        assertEquals(listOf("r2", "r1"), db.getResources().map { it.id })

        val r2Updated = r2.copy(title = "DDIA Updated")
        db.upsertResource(r2Updated)
        assertEquals("DDIA Updated", db.getResources().first { it.id == "r2" }.title)

        db.enqueueMutation("CREATE", "local_1", """{"type":"note"}""")
        db.enqueueMutation("UPDATE", "r1", """{"title":"X"}""")
        val muts = db.getPendingMutations()
        assertEquals(2, muts.size)
        assertEquals("CREATE", muts[0].operation)

        db.deletePendingMutation(muts[0].id)
        assertEquals(1, db.getPendingMutations().size)

        db.onUpgrade(db.writableDatabase, 1, 2)
        assertEquals(0, db.getCategories().size)
        assertEquals(0, db.getResources().size)
        assertEquals(0, db.getPendingMutations().size)
        db.close()
    }

    @Test
    fun themePreferences_readsAndUpdatesDarkMode() = runTest {
        val ctx = ApplicationProvider.getApplicationContext<Context>()
        val prefs = ThemePreferences(ctx)
        prefs.setDarkTheme(false)
        assertEquals(false, prefs.isDarkTheme.first())
        prefs.setDarkTheme(true)
        assertEquals(true, prefs.isDarkTheme.first())
    }

    @Test
    fun updateManager_handlesAvailableUpToDateAndErrorResponses() = runTest {
        val ctx = ApplicationProvider.getApplicationContext<Context>()
        var nextCode = 200
        var nextBody = """{"versionCode":99,"versionName":"2.0","apkUrl":"https://example.com/app.apk","notes":"New"}"""

        val client = OkHttpClient.Builder()
            .addInterceptor(Interceptor { chain ->
                Response.Builder()
                    .request(chain.request())
                    .protocol(Protocol.HTTP_1_1)
                    .code(nextCode)
                    .message("OK")
                    .body(nextBody.toResponseBody("application/json".toMediaType()))
                    .build()
            })
            .build()

        val um = UpdateManager(ctx, client, json)
        val avail = um.checkForUpdates()
        assertTrue(avail is UpdateCheckResult.Available)
        assertEquals(99, (avail as UpdateCheckResult.Available).info.versionCode)

        nextBody = """{"versionCode":1,"versionName":"1.0","apkUrl":"https://example.com/app.apk"}"""
        assertTrue(um.checkForUpdates() is UpdateCheckResult.UpToDate)

        nextCode = 404
        assertTrue(um.checkForUpdates() is UpdateCheckResult.Error)

        val dlFail = um.downloadAndInstall("https://example.com/app.apk")
        assertTrue(dlFail.isFailure)
    }

    @Test
    fun networkModule_constructsApiAndCookieJar() {
        val ctx = ApplicationProvider.getApplicationContext<Context>()
        val nm = NetworkModule(ctx)
        assertTrue(nm.okHttpClient.cookieJar === nm.cookieJar)
    }
}
