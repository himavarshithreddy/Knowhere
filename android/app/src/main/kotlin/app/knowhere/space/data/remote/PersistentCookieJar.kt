package app.knowhere.space.data.remote

import android.content.Context
import android.content.SharedPreferences
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl

/**
 * Persists HTTP cookies (notably the `token` httpOnly session cookie) in SharedPreferences
 * so authenticated sessions survive app restarts.
 */
class PersistentCookieJar(context: Context) : CookieJar {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("knowhere_cookies", Context.MODE_PRIVATE)
    private val json = Json { ignoreUnknownKeys = true }

    @Synchronized
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        val host = url.host
        val existing = loadForHost(host).toMutableList()
        for (cookie in cookies) {
            existing.removeAll { it.name == cookie.name && it.path == cookie.path }
            if (cookie.expiresAt > System.currentTimeMillis()) {
                existing.add(StoredCookie.from(cookie))
            }
        }
        prefs.edit().putString(host, json.encodeToString(existing)).apply()
    }

    @Synchronized
    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val now = System.currentTimeMillis()
        val host = url.host
        val stored = loadForHost(host)
        val valid = stored.filter { it.expiresAt > now }
        if (valid.size != stored.size) {
            prefs.edit().putString(host, json.encodeToString(valid)).apply()
        }
        return valid.mapNotNull { it.toOkHttpCookie(url) }
    }

    @Synchronized
    fun clear() {
        prefs.edit().clear().apply()
    }

    private fun loadForHost(host: String): List<StoredCookie> {
        val raw = prefs.getString(host, null) ?: return emptyList()
        return runCatching { json.decodeFromString<List<StoredCookie>>(raw) }
            .getOrDefault(emptyList())
    }

    @Serializable
    private data class StoredCookie(
        val name: String,
        val value: String,
        val expiresAt: Long,
        val domain: String,
        val path: String,
        val secure: Boolean,
        val httpOnly: Boolean,
        val hostOnly: Boolean
    ) {
        fun toOkHttpCookie(url: HttpUrl): Cookie? {
            val builder = Cookie.Builder()
                .name(name)
                .value(value)
                .expiresAt(expiresAt)
                .path(path)
            if (hostOnly) builder.hostOnlyDomain(domain) else builder.domain(domain)
            if (secure) builder.secure()
            if (httpOnly) builder.httpOnly()
            val cookie = builder.build()
            return if (cookie.matches(url)) cookie else null
        }

        companion object {
            fun from(cookie: Cookie) = StoredCookie(
                name = cookie.name,
                value = cookie.value,
                expiresAt = cookie.expiresAt,
                domain = cookie.domain,
                path = cookie.path,
                secure = cookie.secure,
                httpOnly = cookie.httpOnly,
                hostOnly = cookie.hostOnly
            )
        }
    }
}
