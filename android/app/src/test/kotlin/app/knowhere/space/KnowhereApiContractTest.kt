package app.knowhere.space

import app.knowhere.space.data.remote.CoordsEnterRequest
import app.knowhere.space.data.remote.CreateCategoryRequest
import app.knowhere.space.data.remote.CreateResourceRequest
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.ReorderCategoriesRequest
import app.knowhere.space.data.remote.SessionRequest
import app.knowhere.space.data.remote.VaultPinRequest
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

class KnowhereApiContractTest {

    private lateinit var server: MockWebServer
    private lateinit var api: KnowhereApi

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        coerceInputValues = true
    }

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

    @Test
    fun `health, auth session, and coords enter send expected requests`() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.health().ok)
        assertEquals("/api/health", server.takeRequest().path)

        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.createSession(SessionRequest("firebase_jwt")).ok)
        val sessionReq = server.takeRequest()
        assertEquals("POST", sessionReq.method)
        assertTrue(sessionReq.body.readUtf8().contains("firebase_jwt"))

        server.enqueue(MockResponse().setBody("""{"needsEmail":true}"""))
        val enterRes = api.enterWithCoords(CoordsEnterRequest("AB-1234"))
        assertTrue(enterRes.needsEmail == true)
        assertEquals("/api/auth/coords/enter", server.takeRequest().path)
    }

    @Test
    fun `resources, categories, vault, and export endpoints match contract`() = runTest {
        server.enqueue(
            MockResponse().setBody(
                """{"id":"r1","type":"link","title":"Knowhere","categoryId":"c1","url":"https://theknowhere.space"}"""
            )
        )
        val created = api.createResource(
            CreateResourceRequest(
                type = "link",
                title = "Knowhere",
                categoryId = "c1",
                url = "https://theknowhere.space"
            )
        )
        assertEquals("r1", created.id)
        assertEquals("POST", server.takeRequest().method)

        server.enqueue(MockResponse().setBody("""{"id":"r1","type":"link","title":"Updated","categoryId":"c1","locked":true}"""))
        val updated = api.updateResource("r1", JsonObject(mapOf("locked" to JsonPrimitive(true))))
        assertTrue(updated.locked)
        assertEquals("PATCH", server.takeRequest().method)

        server.enqueue(MockResponse().setBody("""{"id":"c2","name":"Research","order":1}"""))
        assertEquals("Research", api.createCategory(CreateCategoryRequest("Research")).name)
        assertEquals("/api/categories", server.takeRequest().path)

        server.enqueue(MockResponse().setBody("""[{"id":"c2","name":"Research","order":0}]"""))
        assertEquals(1, api.reorderCategories(ReorderCategoriesRequest(listOf("c2"))).size)
        assertEquals("PATCH", server.takeRequest().method)

        server.enqueue(MockResponse().setBody("""{"ok":true}"""))
        assertTrue(api.verifyVault(VaultPinRequest("1234")).ok)
        assertEquals("/api/vault/verify", server.takeRequest().path)

        server.enqueue(MockResponse().setBody("""{"format":"csv","content":"id,title\nr1,Knowhere"}"""))
        val exported = api.exportLibrary("csv")
        assertEquals("csv", exported.format)
        assertEquals("/api/export?format=csv", server.takeRequest().path)
    }

    @Test
    fun `api handles 401 unauthorized, 409 conflict, 500 server error, and dashboard`() = runTest {
        server.enqueue(MockResponse().setResponseCode(401).setBody("""{"error":"Authentication required."}"""))
        val unauth = runCatching { api.getMe() }
        assertTrue(unauth.isFailure)
        assertEquals("/api/auth/me", server.takeRequest().path)

        server.enqueue(MockResponse().setResponseCode(409).setBody("""{"error":"Category already exists."}"""))
        val conflict = runCatching { api.createCategory(CreateCategoryRequest("General")) }
        assertTrue(conflict.isFailure)
        assertEquals("/api/categories", server.takeRequest().path)

        server.enqueue(MockResponse().setResponseCode(500).setBody("""{"error":"Internal server error"}"""))
        val serverErr = runCatching { api.getResources() }
        assertTrue(serverErr.isFailure)
        assertEquals("/api/resources", server.takeRequest().path)

        server.enqueue(
            MockResponse().setBody(
                """{"transmissions":[],"activeMissions":[],"brokenPromises":[],"opportunities":[]}"""
            )
        )
        val dash = api.getDashboard()
        assertTrue(dash.transmissions.isEmpty())
        assertEquals("/api/rediscovery/dashboard", server.takeRequest().path)
    }
}
