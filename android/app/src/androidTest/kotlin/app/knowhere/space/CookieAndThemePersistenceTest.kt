package app.knowhere.space

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.knowhere.space.data.local.ThemePreferences
import app.knowhere.space.data.remote.PersistentCookieJar
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import okhttp3.Cookie
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class CookieAndThemePersistenceTest {

    private lateinit var context: Context
    private lateinit var jar: PersistentCookieJar

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        jar = PersistentCookieJar(context)
        jar.clear()
    }

    @After
    fun tearDown() {
        jar.clear()
    }

    @Test
    fun cookieJar_evictsExpiredCookies() {
        val url = "https://theknowhere.space/api/me".toHttpUrl()
        val expired = Cookie.Builder()
            .name("token")
            .value("old")
            .domain("theknowhere.space")
            .path("/")
            .expiresAt(System.currentTimeMillis() - 10_000)
            .build()
        jar.saveFromResponse(url, listOf(expired))
        assertTrue(jar.loadForRequest(url).isEmpty())
    }

    @Test
    fun cookieJar_isolatesByHostAndPath() {
        val knowhereApi = "https://theknowhere.space/api/me".toHttpUrl()
        val otherHost = "https://other.example.com/api/me".toHttpUrl()
        val wrongPath = "https://theknowhere.space/public".toHttpUrl()

        val cookie = Cookie.Builder()
            .name("token")
            .value("v1")
            .domain("theknowhere.space")
            .path("/api")
            .expiresAt(System.currentTimeMillis() + 60_000)
            .build()
        jar.saveFromResponse(knowhereApi, listOf(cookie))

        assertEquals(1, jar.loadForRequest(knowhereApi).size)
        assertTrue(jar.loadForRequest(otherHost).isEmpty())
        assertTrue(jar.loadForRequest(wrongPath).isEmpty())
    }

    @Test
    fun cookieJar_overwritesSameNameAndPath() {
        val url = "https://theknowhere.space/api/me".toHttpUrl()
        val c1 = Cookie.Builder().name("token").value("v1").domain("theknowhere.space").path("/").expiresAt(System.currentTimeMillis() + 60_000).build()
        val c2 = Cookie.Builder().name("token").value("v2").domain("theknowhere.space").path("/").expiresAt(System.currentTimeMillis() + 60_000).build()
        jar.saveFromResponse(url, listOf(c1))
        jar.saveFromResponse(url, listOf(c2))
        val loaded = jar.loadForRequest(url)
        assertEquals(1, loaded.size)
        assertEquals("v2", loaded.first().value)
    }

    @Test
    fun themePreferences_persistsLightAndDarkSelection() = runBlocking {
        val prefs = ThemePreferences(context)
        prefs.setDarkTheme(false)
        assertFalse(prefs.isDarkTheme.first())
        prefs.setDarkTheme(true)
        assertTrue(prefs.isDarkTheme.first())
    }
}
