package app.knowhere.space.data.remote

import android.content.Context
import android.content.ContextWrapper
import android.content.SharedPreferences
import okhttp3.Cookie
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.lang.reflect.Proxy

class PersistentCookieJarTest {

    private fun fakeContext(): Pair<Context, MutableMap<String, String>> {
        val store = mutableMapOf<String, String>()
        val editor = Proxy.newProxyInstance(
            SharedPreferences.Editor::class.java.classLoader,
            arrayOf(SharedPreferences.Editor::class.java)
        ) { proxy, method, args ->
            when (method.name) {
                "putString" -> {
                    val key = args[0] as String
                    val value = args[1] as String?
                    if (value == null) store.remove(key) else store[key] = value
                    proxy
                }
                "clear" -> {
                    store.clear()
                    proxy
                }
                "apply", "commit" -> Unit
                else -> proxy
            }
        } as SharedPreferences.Editor

        val prefs = Proxy.newProxyInstance(
            SharedPreferences::class.java.classLoader,
            arrayOf(SharedPreferences::class.java)
        ) { _, method, args ->
            when (method.name) {
                "getString" -> store[args[0] as String] ?: (args[1] as String?)
                "edit" -> editor
                else -> null
            }
        } as SharedPreferences

        val ctx = object : ContextWrapper(null) {
            override fun getSharedPreferences(name: String?, mode: Int): SharedPreferences = prefs
        }

        return ctx to store
    }

    @Test
    fun `saves valid cookies, loads matching cookies, and prunes expired entries`() {
        val (ctx, store) = fakeContext()
        val jar = PersistentCookieJar(ctx)
        val url = "https://theknowhere.space/api/me".toHttpUrl()
        val now = System.currentTimeMillis()

        val validCookie = Cookie.Builder()
            .name("token")
            .value("jwt-abc")
            .domain("theknowhere.space")
            .path("/")
            .expiresAt(now + 60_000)
            .httpOnly()
            .secure()
            .build()

        val expiredCookie = Cookie.Builder()
            .name("stale")
            .value("old")
            .domain("theknowhere.space")
            .path("/")
            .expiresAt(now - 1_000)
            .build()

        jar.saveFromResponse(url, listOf(validCookie, expiredCookie))
        val loaded = jar.loadForRequest(url)

        assertEquals(1, loaded.size)
        assertEquals("token", loaded[0].name)
        assertEquals("jwt-abc", loaded[0].value)

        // New instance backed by same SharedPreferences restores persisted cookie
        val jar2 = PersistentCookieJar(ctx)
        assertEquals(1, jar2.loadForRequest(url).size)

        jar.clear()
        assertTrue(store.isEmpty())
        assertTrue(jar.loadForRequest(url).isEmpty())
    }

    @Test
    fun `recovers gracefully from corrupted SharedPreferences JSON`() {
        val (ctx, store) = fakeContext()
        store["theknowhere.space"] = "{not-valid-json"
        val jar = PersistentCookieJar(ctx)
        val url = "https://theknowhere.space/api/me".toHttpUrl()
        assertTrue(jar.loadForRequest(url).isEmpty())
    }
}
