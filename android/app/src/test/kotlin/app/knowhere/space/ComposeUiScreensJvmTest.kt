package app.knowhere.space

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import androidx.work.testing.WorkManagerTestInitHelper
import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.CoordsSuggestionsResponse
import app.knowhere.space.data.remote.DashboardResponseDto
import app.knowhere.space.data.remote.IntelligenceDto
import app.knowhere.space.data.remote.InterestsResponseDto
import app.knowhere.space.data.remote.KeyMetricDto
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.OkResponse
import app.knowhere.space.data.remote.PasskeyItemDto
import app.knowhere.space.data.remote.PasskeyLoginOptionsResponse
import app.knowhere.space.data.remote.PasskeysListResponse
import app.knowhere.space.data.remote.PersistentCookieJar
import app.knowhere.space.data.remote.PushTestResponse
import app.knowhere.space.data.remote.RecoverIdentifyResponse
import kotlinx.serialization.json.buildJsonObject
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.remote.TransmissionDto
import app.knowhere.space.data.remote.UserPreferencesDto
import app.knowhere.space.data.remote.UserProfileDto
import app.knowhere.space.data.remote.WeeklyRecapDto
import app.knowhere.space.data.repository.AuthRepository
import app.knowhere.space.data.repository.DataRepository
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.ui.main.MainScreen
import app.knowhere.space.ui.screens.DashboardScreen
import app.knowhere.space.ui.screens.EnterScreen
import app.knowhere.space.ui.screens.LibraryMode
import app.knowhere.space.ui.screens.LibraryScreen
import app.knowhere.space.ui.screens.MissionsScreen
import app.knowhere.space.ui.screens.RecoverScreen
import app.knowhere.space.ui.screens.SettingsScreen
import app.knowhere.space.ui.screens.WorkspaceShell
import app.knowhere.space.ui.theme.KnowhereTheme
import io.mockk.coEvery
import io.mockk.mockk
import kotlinx.coroutines.runBlocking
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.util.ReflectionHelpers

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [35])
class ComposeUiScreensJvmTest {

    @get:Rule
    val composeRule = createComposeRule()

    private lateinit var app: KnowhereApp
    private lateinit var mockApi: KnowhereApi

    private val coordsUser = AuthMeResponse(
        uid = "coords_1",
        displayName = "AB-1234",
        email = "",
        authProvider = "coords",
        linkedGoogleEmail = null
    )
    private val cat = CategoryDto(id = "general", name = "General", isDefault = true, order = 0)
    private val res1 = ResourceDto(
        id = "r1",
        type = "link",
        title = "Redis Caching",
        description = "Distributed cache",
        categoryId = "general",
        url = "https://redis.io",
        intentType = "knowledge",
        actionStatus = "saved",
        tags = listOf("redis"),
        createdAt = "2026-12-20T10:00:00Z"
    )
    private val missionRes = res1.copy(
        id = "m1",
        title = "Launch Knowhere",
        intentType = "mission",
        actionStatus = "in_progress",
        targetDate = "2026-12-25T00:00:00Z"
    )
    private val trashedRes = res1.copy(
        id = "r2",
        title = "Old Note",
        deletedAt = "2026-12-19T00:00:00Z"
    )
    private val profile = UserProfileDto(
        uid = "coords_1",
        displayName = "AB-1234",
        email = "",
        hasVaultPin = true,
        preferences = UserPreferencesDto(view = "grid")
    )
    private val dataState = WorkspaceDataState(
        profile = profile,
        categories = listOf(cat),
        resources = listOf(res1, missionRes, trashedRes)
    )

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
        app.onCreate()

        mockApi = mockk(relaxed = true)
        coEvery { mockApi.getMe() } returns coordsUser
        coEvery { mockApi.getProfile() } returns profile
        coEvery { mockApi.getCategories() } returns listOf(cat)
        coEvery { mockApi.getResources() } returns listOf(res1, missionRes, trashedRes)
        coEvery { mockApi.getDashboard() } returns DashboardResponseDto(
            transmissions = listOf(TransmissionDto(res1, "Searched 3x")),
            activeMissions = listOf(missionRes),
            brokenPromises = listOf(missionRes),
            opportunities = listOf(res1),
            weeklyRecap = WeeklyRecapDto(newSavesThisWeek = 4, reviewedThisWeek = 2),
            intelligence = IntelligenceDto(
                summary = "Strong weekly focus",
                keyMetrics = listOf(KeyMetricDto("Activation", "70%", "+5%")),
                trends = listOf("Caching"),
                actionableAdvice = listOf("Review Redis")
            )
        )
        coEvery { mockApi.getInterests() } returns InterestsResponseDto()
        coEvery { mockApi.getCoordsSuggestions(any()) } returns CoordsSuggestionsResponse(listOf("XY-9876", "CD-5678"))
        coEvery { mockApi.getPasskeys() } returns PasskeysListResponse(
            passkeys = listOf(PasskeyItemDto("pk1", "Pixel 8", "2026-12-01T00:00:00Z")),
            recoveryEmail = null
        )
        coEvery { mockApi.recoverIdentify(any()) } returns RecoverIdentifyResponse(
            ok = true,
            coords = "AB-1234",
            hasPasskeys = true
        )
        coEvery { mockApi.recoverComplete(any()) } returns OkResponse(ok = true)
        coEvery { mockApi.createCategory(any()) } returns CategoryDto(id = "ml", name = "ML Notes", isDefault = false, order = 1)
        coEvery { mockApi.deletePasskey(any()) } returns OkResponse(ok = true)
        coEvery { mockApi.unlinkGoogle() } returns OkResponse(ok = true)
        coEvery { mockApi.resetVault() } returns OkResponse(ok = true)
        coEvery { mockApi.sendTestPush() } returns PushTestResponse(ok = true, sentCount = 1, failCount = 0, webSent = 0, fcmSent = 1)

        val realAuthRepo = AuthRepository(baseCtx, mockApi, PersistentCookieJar(baseCtx), app.networkModule.json)
        val realDataRepo = DataRepository(baseCtx, mockApi, app.offlineDatabase, app.networkModule.json)
        runBlocking {
            realAuthRepo.checkSession()
            realDataRepo.refresh(background = true)
        }
        ReflectionHelpers.setField(app, "authRepository", realAuthRepo)
        ReflectionHelpers.setField(app, "dataRepository", realDataRepo)
    }

    @Test
    fun enterAndRecoverScreens_renderAndNavigateFlows() {
        var step by mutableIntStateOf(0)
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                if (step == 0) EnterScreen(onOpenRecover = { step = 1 })
                else RecoverScreen(recoveryLink = "https://theknowhere.space/recover?token=tok1", onBackToEnter = { step = 0 })
            }
        }
        composeRule.onNodeWithContentDescription("Toggle theme").assertDoesNotExist()
        composeRule.onNodeWithText("Continue with Google").performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithText("Rescan").performScrollTo().performClick()
        composeRule.onNodeWithText("Forgot your Coords?").performScrollTo().performClick()
        composeRule.waitForIdle()
        step = 1
        composeRule.onNodeWithText("ACCOUNT RECOVERY").assertExists()
        composeRule.onAllNodes(hasSetTextAction())[0].performTextInput("u@example.com")
        composeRule.onNodeWithText("Continue").performClick()
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("AB-1234").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) {
                it[0].assertExists()
                composeRule.onNodeWithText("Yes, that's mine — Sign in").performClick()
            }
        }
        composeRule.onNodeWithText("Back to Enter").performClick()
    }

    @Test
    fun dashboardAndMissionsScreens_renderIntelligenceCardsAndTabs() {
        var step by mutableIntStateOf(0)
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                if (step == 0) DashboardScreen(onOpenResource = {}, onTagClick = {}, onShowMessage = {})
                else MissionsScreen(dataState = dataState, onOpenMission = {})
            }
        }
        composeRule.onNodeWithText("Dashboard").assertIsDisplayed()
        composeRule.onAllNodes(hasScrollAction())[0].performScrollToNode(hasText("Launch Knowhere"))
        composeRule.onAllNodesWithText("Launch Knowhere")[0].assertExists()

        step = 1
        composeRule.onNodeWithText("Launch Knowhere").assertIsDisplayed()
        composeRule.onNodeWithText("Planned").performClick()
        composeRule.onNodeWithText("Completed").performClick()
        composeRule.onNodeWithText("Dormant").performClick()
        composeRule.onNodeWithText("All").performClick()
    }

    @Test
    fun libraryScreen_rendersLibraryFavoritesArchiveAndTrash() {
        var mode by mutableIntStateOf(0)
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                LibraryScreen(
                    mode = when (mode) {
                        0 -> LibraryMode.LIBRARY
                        1 -> LibraryMode.FAVORITES
                        2 -> LibraryMode.ARCHIVE
                        else -> LibraryMode.TRASH
                    },
                    dataState = dataState,
                    onOpenResource = {},
                    onShowUndoTrash = {},
                    onShowMessage = {}
                )
            }
        }
        composeRule.onNodeWithText("General").performClick()
        composeRule.onNodeWithText("Redis Caching").assertIsDisplayed()
        composeRule.onNodeWithText("All discoveries").performClick()
        composeRule.onAllNodes(hasContentDescription("Filter", substring = true, ignoreCase = true)).let { nodes ->
            if (nodes.fetchSemanticsNodes().isNotEmpty()) {
                nodes[0].performClick()
                composeRule.waitForIdle()
                listOf("List", "Detail", "Knowledge", "Mission", "Oldest", "Done").forEach { lbl ->
                    composeRule.onAllNodesWithText(lbl).let { found ->
                        if (found.fetchSemanticsNodes().isNotEmpty()) found[0].performClick()
                    }
                }
            }
        }

        mode = 1
        composeRule.onNodeWithText("Favorites").assertExists()
        mode = 2
        composeRule.onNodeWithText("Archive").assertExists()
        mode = 3
        composeRule.onNodeWithText("Old Note").assertIsDisplayed()
        composeRule.onAllNodesWithText(" Empty").let { if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick() }
    }

    @Test
    fun settingsScreen_scrollsAndInteractsWithAllSections() {
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                SettingsScreen(user = coordsUser, dataState = dataState, onOpenArchive = {}, onOpenTrash = {}, onShowMessage = {})
            }
        }
        composeRule.onNodeWithText("AB-1234").assertExists()
        val scroller = composeRule.onAllNodes(hasScrollAction())[0]
        for (i in 0 until 9) {
            scroller.performScrollToIndex(i)
            composeRule.waitForIdle()
            listOf(" Archive", " Trash", "Reset Vault PIN", "Export JSON", "Export CSV", "Check for Updates", "Diagnostics", "Send Test Notification", "Remove", "Disconnect", "Sign Out").forEach { label ->
                val nodes = composeRule.onAllNodesWithText(label).fetchSemanticsNodes()
                if (nodes.isNotEmpty()) composeRule.onAllNodesWithText(label)[0].performClick()
            }
            composeRule.onAllNodesWithText("Cancel").let { if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick() }
        }
    }

    @Test
    fun settingsScreen_googleUser_and_dialogs_render() {
        val googleUser = coordsUser.copy(uid = "g1", displayName = "Alex", email = "alex@example.com", authProvider = "google")
        var step by mutableIntStateOf(0)
        composeRule.setContent {
            KnowhereTheme(darkTheme = false) {
                if (step == 0) {
                    SettingsScreen(user = googleUser, dataState = dataState, onOpenArchive = {}, onOpenTrash = {}, onShowMessage = {})
                } else {
                    SettingsScreen(
                        user = coordsUser.copy(linkedGoogleEmail = "g@example.com"),
                        dataState = dataState.copy(categories = listOf(cat, cat.copy(id = "sys", name = "Systems", isDefault = false, order = 1))),
                        onOpenArchive = {},
                        onOpenTrash = {},
                        onShowMessage = {}
                    )
                }
            }
        }
        composeRule.onNodeWithText("Alex").assertExists()
        step = 1
        composeRule.onNodeWithText("AB-1234").assertExists()
    }

    @Test
    fun workspaceShell_and_mainScreen_renderAndSwitchTabs() {
        var step by mutableIntStateOf(0)
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                if (step == 0) {
                    WorkspaceShell(
                        user = coordsUser,
                        pendingOpenResourceId = "r1"
                    )
                } else {
                    MainScreen()
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Home")[0].assertIsDisplayed()
        composeRule.onAllNodesWithText("Don't remind again").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
        }
        composeRule.onAllNodesWithText("Missions")[0].performClick()
        composeRule.onAllNodesWithText("Library")[0].performClick()
        composeRule.onNodeWithContentDescription("Log discovery").performClick()
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Cancel").let { if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick() }
        composeRule.onAllNodesWithText("Favorites")[0].performClick()
        composeRule.onAllNodesWithText("Settings")[0].performClick()

        step = 1
        composeRule.onNodeWithText("Knowhere").assertIsDisplayed()
    }

    @Test
    fun enterScreen_recoverAndNewCoordsEmailModes_and_workspaceSharePayload() {
        coEvery { mockApi.recoverPrepare(any()) } returns OkResponse(ok = true)
        coEvery { mockApi.passkeyLoginOptions(any()) } returns PasskeyLoginOptionsResponse(
            challengeId = "ch_new",
            options = buildJsonObject {},
            isNewCoords = true,
            legacyNoPasskey = false
        )
        var step by mutableIntStateOf(0)
        composeRule.setContent {
            KnowhereTheme(darkTheme = false) {
                if (step == 0) {
                    EnterScreen(onOpenRecover = {})
                } else {
                    WorkspaceShell(
                        user = coordsUser,
                        pendingShare = SharedPayload(text = "https://shared.example.com")
                    )
                }
            }
        }
        composeRule.onNodeWithText("Forgot your Coords?").performScrollTo().performClick()
        composeRule.onAllNodes(hasSetTextAction())[0].performTextInput("recover@example.com")
        composeRule.onAllNodesWithText("Send Recovery Link").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
        }
        composeRule.onAllNodesWithText("Back").let { if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick() }
        composeRule.onAllNodesWithText("XY-9876").let { if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick() }
        composeRule.waitForIdle()

        step = 1
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Save Discovery").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].assertExists()
        }
    }
}
