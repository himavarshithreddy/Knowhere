package app.knowhere.space

import android.app.Application
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.work.testing.WorkManagerTestInitHelper
import app.knowhere.space.data.local.OfflineDatabase
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.DashboardResponseDto
import app.knowhere.space.data.remote.ExportResponseDto
import app.knowhere.space.data.remote.ExtractedMetadataDto
import app.knowhere.space.data.remote.InterestClusterDto
import app.knowhere.space.data.remote.InterestsResponseDto
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.MilestoneDto
import app.knowhere.space.data.remote.OkResponse
import app.knowhere.space.data.remote.PushTestResponse
import app.knowhere.space.data.remote.RecordViewResponse
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.remote.UserProfileDto
import app.knowhere.space.data.repository.DataRepository
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.mockk
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import retrofit2.HttpException
import retrofit2.Response
import java.io.IOException

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [35])
class DataRepositoryTest {

    private lateinit var ctx: Context
    private lateinit var db: OfflineDatabase
    private lateinit var api: KnowhereApi
    private lateinit var repo: DataRepository
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    private val profile = UserProfileDto(uid = "u1", displayName = "Alex", email = "a@b.com", hasVaultPin = true)
    private val cat = CategoryDto(id = "general", name = "General", order = 0, isDefault = true)
    private val res = ResourceDto(id = "r1", type = "link", title = "Redis", categoryId = "general", createdAt = "2026-01-01T00:00:00Z")

    @Before
    fun setup() {
        ctx = ApplicationProvider.getApplicationContext()
        WorkManagerTestInitHelper.initializeTestWorkManager(ctx)
        db = OfflineDatabase(ctx, json).apply { clearAll() }
        api = mockk(relaxed = true)
        repo = DataRepository(ctx, api, db, json)
    }

    @Test
    fun refresh_loadsFromCacheAndSyncsWithApi() = runTest {
        db.replaceCategories(listOf(cat))
        db.replaceResources(listOf(res))

        coEvery { api.getProfile() } returns profile
        coEvery { api.getCategories() } returns listOf(cat)
        coEvery { api.getResources() } returns listOf(res)
        coEvery { api.getDashboard() } returns DashboardResponseDto()

        repo.refresh(background = false)
        assertEquals("u1", repo.state.value.profile?.uid)
        assertEquals(1, repo.state.value.categories.size)
        assertEquals(1, repo.state.value.resources.size)
        assertNull(repo.state.value.error)

        repo.clear()
        assertTrue(repo.state.value.resources.isEmpty())
    }

    @Test
    fun refresh_handlesHttpErrorWhenNoCache() = runTest {
        val httpEx = HttpException(Response.error<Any>(500, """{"error":"Server down"}""".toResponseBody("application/json".toMediaType())))
        coEvery { api.getProfile() } throws httpEx

        repo.refresh(background = false)
        assertEquals("Server down", repo.state.value.error)
    }

    @Test
    fun saveAndUpdateResource_onlineAndOfflineFallback() = runTest {
        coEvery { api.getProfile() } returns profile
        coEvery { api.getCategories() } returns listOf(cat)
        coEvery { api.getResources() } returns listOf(res)
        coEvery { api.getDashboard() } returns DashboardResponseDto()
        coEvery { api.createResource(any()) } returns res

        val online = repo.saveResource("link", "Redis", "Cache", "general", url = "https://redis.io")
        assertTrue(online.isSuccess)

        coEvery { api.createResource(any()) } throws IOException("Offline")
        val offline = repo.saveResource("note", "Note", "Body", "general", noteBody = "hello")
        assertTrue(offline.isSuccess)
        assertTrue(offline.getOrThrow().id.startsWith("local_"))
        assertEquals(1, db.getPendingMutations().size)

        val updatedRes = res.copy(title = "Redis v2")
        coEvery { api.updateResource("r1", any()) } returns updatedRes
        assertTrue(repo.updateResource("r1", mapOf("title" to "Redis v2", "favorite" to true, "count" to 2, "nil" to null)).isSuccess)

        coEvery { api.updateResource("r1", any()) } throws IOException("Offline")
        assertTrue(repo.updateResource("r1", mapOf("title" to "Offline edit")).isSuccess)
        assertEquals(2, db.getPendingMutations().size)
    }

    @Test
    fun allCrudAndSettingsOperations_delegateToApi() = runTest {
        coEvery { api.getProfile() } returns profile
        coEvery { api.getCategories() } returns listOf(cat)
        coEvery { api.getResources() } returns listOf(res)
        coEvery { api.getDashboard() } returns DashboardResponseDto()
        coEvery { api.extractMetadata(any()) } returns ExtractedMetadataDto(title = "Docs")
        coEvery { api.deleteResource("r1") } returns OkResponse(true)
        coEvery { api.emptyTrash() } returns OkResponse(true)
        coEvery { api.recordView("r1", any()) } returns RecordViewResponse(viewCount = 5, lastViewedAt = "2026-01-02T00:00:00Z")
        coEvery { api.createCategory(any()) } returns cat.copy(id = "c2", name = "DSA", order = 1)
        coEvery { api.renameCategory("c2", any()) } returns cat.copy(id = "c2", name = "Algo", order = 1)
        coEvery { api.reorderCategories(any()) } returns listOf(cat.copy(id = "c2", order = 0), cat.copy(order = 1))
        coEvery { api.deleteCategory("c2", any()) } returns OkResponse(true)
        coEvery { api.updateProfile(any()) } returns profile
        coEvery { api.trackSearch(any()) } returns OkResponse(true)
        coEvery { api.getInterests() } returns InterestsResponseDto(listOf(InterestClusterDto(tag = "redis", resourceCount = 4)))
        coEvery { api.updateResource("r1", any()) } returns res
        coEvery { api.setupVault(any()) } returns OkResponse(true)
        coEvery { api.verifyVault(any()) } returns OkResponse(true)
        coEvery { api.resetVault() } returns OkResponse(true)
        coEvery { api.exportLibrary("json") } returns ExportResponseDto("json", "{}")
        coEvery { api.sendTestPush() } returns PushTestResponse(ok = true, sentCount = 1)
        coEvery { api.deleteAccount() } returns OkResponse(true)

        assertTrue(repo.extractMetadata("https://redis.io").isSuccess)
        assertTrue(repo.permanentlyDelete("r1").isSuccess)
        assertTrue(repo.emptyTrash().isSuccess)
        repo.recordView("r1", "open")
        assertTrue(repo.addCategory("DSA").isSuccess)
        assertTrue(repo.renameCategory("c2", "Algo").isSuccess)
        assertTrue(repo.reorderCategories(listOf("c2", "general")).isSuccess)
        assertTrue(repo.deleteCategory("c2", "general").isSuccess)
        assertTrue(repo.updatePreferences(view = "list", density = "compact").isSuccess)
        repo.trackSearch("   ", 0)
        repo.trackSearch("redis", 3)
        coVerify(exactly = 1) { api.trackSearch(any()) }
        assertTrue(repo.getDashboard().isSuccess)
        assertTrue(repo.getInterests().isSuccess)
        assertTrue(repo.updateMilestones("r1", listOf(MilestoneDto("m1", "Step 1", true))).isSuccess)
        assertTrue(repo.setupVault("1234").isSuccess)
        assertTrue(repo.verifyVault("1234").isSuccess)
        assertTrue(repo.resetVault().isSuccess)
        assertTrue(repo.exportLibrary("json").isSuccess)
        assertTrue(repo.sendTestPush().isSuccess)
        assertTrue(repo.deleteAccount().isSuccess)
    }
}
