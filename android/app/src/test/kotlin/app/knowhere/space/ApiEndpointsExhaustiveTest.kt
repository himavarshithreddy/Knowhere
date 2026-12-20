package app.knowhere.space

import app.knowhere.space.data.remote.CoordsRecoverCompleteRequest
import app.knowhere.space.data.remote.CoordsRecoverPrepareRequest
import app.knowhere.space.data.remote.CreateCategoryRequest
import app.knowhere.space.data.remote.DeleteCategoryRequest
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.MetadataExtractRequest
import app.knowhere.space.data.remote.ProfilePatchRequest
import app.knowhere.space.data.remote.RecordViewRequest
import app.knowhere.space.data.remote.TrackSearchRequest
import app.knowhere.space.data.remote.UserPreferencesPatch
import app.knowhere.space.data.remote.VaultPinRequest
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

class ApiEndpointsExhaustiveTest {

    private lateinit var server: MockWebServer
    private lateinit var api: KnowhereApi
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true; coerceInputValues = true }

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
        api = Retrofit.Builder()
            .baseUrl(server.url("/"))
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
            .create(KnowhereApi::class.java)
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    @Test fun `logout posts to api auth logout`() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.logout().ok)
        val req = server.takeRequest()
        assertEquals("POST", req.method)
        assertEquals("/api/auth/logout", req.path)
    }

    @Test fun `getMe fetches authenticated user`() = runTest {
        server.enqueue(MockResponse().setBody("""{"uid":"u1","displayName":"AB-1234","email":"a@b.com","authProvider":"coords"}"""))
        val me = api.getMe()
        assertEquals("u1", me.uid)
        assertEquals("/api/auth/me", server.takeRequest().path)
    }

    @Test fun `getCoordsSuggestions passes count query param`() = runTest {
        server.enqueue(MockResponse().setBody("""{"suggestions":["AA-1111","BB-2222"]}"""))
        val res = api.getCoordsSuggestions(2)
        assertEquals(2, res.suggestions.size)
        assertEquals("/api/auth/coords/suggestions?count=2", server.takeRequest().path)
    }

    @Test fun `recoverPrepare and recoverComplete hit expected endpoints`() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true,"message":"Sent"}"""))
        assertEquals("Sent", api.recoverPrepare(CoordsRecoverPrepareRequest("a@b.com")).message)
        assertEquals("/api/auth/coords/recover/prepare", server.takeRequest().path)

        server.enqueue(MockResponse().setBody("""{"ok":true,"coords":"ZZ-9999"}"""))
        assertEquals("ZZ-9999", api.recoverComplete(CoordsRecoverCompleteRequest("tok", "ZZ-9999")).coords)
        assertEquals("/api/auth/coords/recover/complete", server.takeRequest().path)
    }

    @Test fun `getProfile and updateProfile hit api me`() = runTest {
        server.enqueue(MockResponse().setBody("""{"uid":"u1","displayName":"AB-1234","email":"a@b.com"}"""))
        assertEquals("u1", api.getProfile().uid)
        assertEquals("/api/me", server.takeRequest().path)

        server.enqueue(MockResponse().setBody("""{"uid":"u1","displayName":"AB-1234","email":"a@b.com","preferences":{"view":"list"}}"""))
        val updated = api.updateProfile(ProfilePatchRequest(preferences = UserPreferencesPatch(view = "list")))
        assertEquals("list", updated.preferences.view)
        assertEquals("PATCH", server.takeRequest().method)
    }

    @Test fun `renameCategory and deleteCategory send expected payloads`() = runTest {
        server.enqueue(MockResponse().setBody("""{"id":"c2","name":"Renamed","order":1}"""))
        assertEquals("Renamed", api.renameCategory("c2", CreateCategoryRequest("Renamed")).name)
        val renameReq = server.takeRequest()
        assertEquals("PATCH", renameReq.method)
        assertEquals("/api/categories/c2", renameReq.path)

        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.deleteCategory("c2", DeleteCategoryRequest("c1")).ok)
        val delReq = server.takeRequest()
        assertEquals("DELETE", delReq.method)
        assertTrue(delReq.body.readUtf8().contains("c1"))
    }

    @Test fun `getResources passes optional query filters`() = runTest {
        server.enqueue(MockResponse().setBody("""[]"""))
        api.getResources(intentType = "mission", actionStatus = "in_progress")
        assertEquals("/api/resources?intentType=mission&actionStatus=in_progress", server.takeRequest().path)
    }

    @Test fun `deleteResource, emptyTrash, and recordView hit resource endpoints`() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.deleteResource("r1").ok)
        assertEquals("DELETE", server.takeRequest().method)

        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.emptyTrash().ok)
        assertEquals("/api/resources/trash/empty", server.takeRequest().path)

        server.enqueue(MockResponse().setBody("""{"ok":true,"viewCount":5,"lastViewedAt":"2026-12-20T00:00:00Z"}"""))
        assertEquals(5, api.recordView("r1", RecordViewRequest("use")).viewCount)
        assertEquals("/api/resources/r1/view", server.takeRequest().path)
    }

    @Test fun `extractMetadata, trackSearch, getInterests, and getRelatedResources hit discovery endpoints`() = runTest {
        server.enqueue(MockResponse().setBody("""{"title":"Example","siteName":"example.com"}"""))
        assertEquals("Example", api.extractMetadata(MetadataExtractRequest("https://example.com")).title)
        assertEquals("/api/metadata/extract", server.takeRequest().path)

        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.trackSearch(TrackSearchRequest("kotlin", 3)).ok)
        assertEquals("/api/stats/search", server.takeRequest().path)

        server.enqueue(MockResponse().setBody("""{"interests":[{"tag":"kotlin","resourceCount":4,"recentActivity":true}]}"""))
        assertEquals("kotlin", api.getInterests().interests.first().tag)
        assertEquals("/api/interests", server.takeRequest().path)

        server.enqueue(MockResponse().setBody("""{"related":[]}"""))
        assertTrue(api.getRelatedResources("r1").related.isEmpty())
        assertEquals("/api/interests/r1/related", server.takeRequest().path)
    }

    @Test fun `setupVault, resetVault, and deleteAccount hit expected endpoints`() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.setupVault(VaultPinRequest("1234")).ok)
        assertEquals("/api/vault/setup", server.takeRequest().path)

        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.resetVault().ok)
        assertEquals("/api/vault/reset", server.takeRequest().path)

        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.deleteAccount().ok)
        val delAcc = server.takeRequest()
        assertEquals("DELETE", delAcc.method)
        assertEquals("/api/account", delAcc.path)

        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.registerFcmToken(app.knowhere.space.data.remote.FcmTokenRequest("fcm_tok_123")).ok)
        val fcmReq = server.takeRequest()
        assertEquals("/api/push/fcm-register", fcmReq.path)
        assertTrue(fcmReq.body.readUtf8().contains("fcm_tok_123"))

        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.unregisterFcmToken(app.knowhere.space.data.remote.FcmTokenRequest("fcm_tok_123")).ok)
        assertEquals("/api/push/fcm-unregister", server.takeRequest().path)
    }

    @Test fun `http 400, 403, 404, 429, 502, 503 and malformed json throw expected exceptions`() = runTest {
        val codes = listOf(400, 403, 404, 429, 502, 503)
        for (code in codes) {
            server.enqueue(MockResponse().setResponseCode(code).setBody("""{"error":"Err $code"}"""))
            val res = runCatching { api.health() }
            assertTrue("Expected failure for HTTP $code", res.isFailure)
            assertEquals(code, (res.exceptionOrNull() as HttpException).code())
        }

        server.enqueue(MockResponse().setBody("""{not_valid_json"""))
        val malformed = runCatching { api.health() }
        assertTrue(malformed.isFailure)
        assertTrue(malformed.exceptionOrNull() is SerializationException)
    }
}
