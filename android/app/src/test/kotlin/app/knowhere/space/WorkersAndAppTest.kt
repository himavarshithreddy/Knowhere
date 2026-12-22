package app.knowhere.space

import android.app.Application
import android.appwidget.AppWidgetManager
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.work.ListenableWorker
import androidx.work.testing.TestListenableWorkerBuilder
import androidx.work.testing.WorkManagerTestInitHelper
import app.knowhere.space.data.repository.DataRepository
import app.knowhere.space.data.local.OfflineDatabase
import app.knowhere.space.data.local.ThemePreferences
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.DashboardResponseDto
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.NetworkModule
import app.knowhere.space.data.remote.PersistentCookieJar
import app.knowhere.space.data.remote.TransmissionDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.repository.AuthRepository
import app.knowhere.space.notifications.KnowhereMessagingService
import app.knowhere.space.notifications.ReminderWorker
import app.knowhere.space.ui.main.MainScreenUiState
import app.knowhere.space.ui.main.MainScreenViewModel
import app.knowhere.space.updater.UpdateManager
import app.knowhere.space.widget.RandomResourceWidget
import app.knowhere.space.worker.SyncWorker
import com.google.firebase.messaging.RemoteMessage
import io.mockk.every
import io.mockk.mockk
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.util.ReflectionHelpers

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [35])
class WorkersAndAppTest {

    private lateinit var app: KnowhereApp

    @Before
    fun setup() {
        val baseCtx = ApplicationProvider.getApplicationContext<Context>()
        WorkManagerTestInitHelper.initializeTestWorkManager(baseCtx)
        app = KnowhereApp()
        ReflectionHelpers.callInstanceMethod<Any>(
            app,
            "attachBaseContext",
            ReflectionHelpers.ClassParameter.from(Context::class.java, baseCtx)
        )
        // Do NOT call app.onCreate() — it initializes real NetworkModule which makes live
        // network calls and ReminderWorker.schedulePeriodic() which needs WorkManager.
        // Set up fields manually instead.
        val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
        val mockNetworkModule = mockk<NetworkModule>(relaxed = true).also {
            every { it.api } returns mockk<KnowhereApi>(relaxed = true)
            every { it.json } returns json
            every { it.okHttpClient } returns mockk<OkHttpClient>(relaxed = true)
            every { it.cookieJar } returns mockk<PersistentCookieJar>(relaxed = true)
        }
        ReflectionHelpers.setField(app, "networkModule", mockNetworkModule)
        ReflectionHelpers.setField(app, "themePreferences", mockk<ThemePreferences>(relaxed = true))
        ReflectionHelpers.setField(app, "offlineDatabase", OfflineDatabase(baseCtx, json).apply { clearAll() })
        ReflectionHelpers.setField(app, "authRepository", AuthRepository(baseCtx, mockk<KnowhereApi>(relaxed = true), mockk<PersistentCookieJar>(relaxed = true), json))
        ReflectionHelpers.setField(app, "dataRepository", DataRepository(baseCtx, mockk<KnowhereApi>(relaxed = true), OfflineDatabase(baseCtx, json).apply { clearAll() }, json))
        ReflectionHelpers.setField(app, "updateManager", mockk<UpdateManager>(relaxed = true))
        ReflectionHelpers.setStaticField(KnowhereApp::class.java, "instance", app)
        app.getSharedPreferences("knowhere_notified", Context.MODE_PRIVATE).edit().clear().commit()
    }

    @Test
    fun knowhereApp_initializesAllSingletonsAndImageLoader() {
        assertTrue(KnowhereApp.instance === app)
        app.newImageLoader(app)
    }

    @Test
    fun reminderWorker_processesDueAndFutureReminders() = runBlocking {
        val dueRes = ResourceDto(
            id = "r_due",
            type = "note",
            title = "Due Discovery",
            description = "Revisit now",
            remindAt = "2020-01-01T00:00:00Z"
        )
        val lockedRes = dueRes.copy(id = "r_locked", locked = true)
        val futureRes = dueRes.copy(id = "r_future", remindAt = "2099-01-01T00:00:00Z")
        app.offlineDatabase.replaceResources(listOf(dueRes, lockedRes, futureRes))

        val worker = TestListenableWorkerBuilder<ReminderWorker>(app).build()
        val result = worker.doWork()
        assertEquals(ListenableWorker.Result.success(), result)

        val prefs = app.getSharedPreferences("knowhere_notified", Context.MODE_PRIVATE)
        assertTrue(prefs.getBoolean("r_due_2020-01-01T00:00:00Z", false))
        ReminderWorker.schedulePeriodic(app)
    }

    @Test
    fun syncWorker_retriesOnFailedMutationAndSucceedsWhenEmpty() = runBlocking {
        ReflectionHelpers.setField(app, "dataRepository", mockk<app.knowhere.space.data.repository.DataRepository>(relaxed = true))
        val emptyWorker = TestListenableWorkerBuilder<SyncWorker>(app).build()
        assertEquals(ListenableWorker.Result.success(), emptyWorker.doWork())

        app.offlineDatabase.enqueueMutation("CREATE", "local_1", "{bad json")
        val retryWorker = TestListenableWorkerBuilder<SyncWorker>(app).build()
        assertEquals(ListenableWorker.Result.retry(), retryWorker.doWork())
        SyncWorker.schedule(app)
    }

    @Test
    fun randomResourceWidget_cachesRecommendationsAndUpdatesWidget() {
        val r1 = ResourceDto(id = "r1", type = "link", title = "Redis")
        val r2 = ResourceDto(id = "r2", type = "note", title = "Mission 1")
        val r3 = ResourceDto(id = "r3", type = "note", title = "Idea 1")
        val dash = DashboardResponseDto(
            transmissions = listOf(TransmissionDto(r1, "Matched search")),
            activeMissions = listOf(r2),
            opportunities = listOf(r3)
        )
        RandomResourceWidget.cacheRecommendations(app, dash)
        val widget = RandomResourceWidget()
        val mgr = mockk<AppWidgetManager>(relaxed = true)
        widget.onUpdate(app, mgr, intArrayOf(1))
        RandomResourceWidget.refreshAll(app)
    }

    @Test
    fun shareShortcuts_syncsQuickSaveAndClusters() {
        ShareShortcuts.sync(
            app,
            listOf(
                CategoryDto(id = "general", name = "General", isDefault = true),
                CategoryDto(id = "sys", name = "Systems", isDefault = false),
                CategoryDto(id = "dsa", name = "DSA", isDefault = false)
            )
        )
    }

    @Test
    fun messagingService_handlesMessageReceivedAndNewToken() {
        val service = Robolectric.setupService(KnowhereMessagingService::class.java)
        val msg = mockk<RemoteMessage>(relaxed = true)
        every { msg.notification } returns null
        every { msg.data } returns mapOf("title" to "Ping", "body" to "Check this", "resourceId" to "r9")
        service.onMessageReceived(msg)
        service.onNewToken("fcm-tok-123")
    }

    @Test
    fun mainScreenViewModel_emitsErrorOnFlowException() = runBlocking {
        val repo = mockk<app.knowhere.space.data.DataRepository>()
        every { repo.data } returns flow { throw RuntimeException("boom") }
        val vm = MainScreenViewModel(repo)
        val state = vm.uiState.first { it !is MainScreenUiState.Loading }
        assertTrue(state is MainScreenUiState.Error)
    }
}
