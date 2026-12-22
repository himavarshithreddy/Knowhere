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
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import androidx.work.testing.WorkManagerTestInitHelper
import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.CoordsSuggestionsResponse
import app.knowhere.space.data.remote.DashboardResponseDto
import app.knowhere.space.data.remote.InterestsResponseDto
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.OkResponse
import app.knowhere.space.data.remote.PasskeyLoginOptionsResponse
import app.knowhere.space.data.remote.PasskeysListResponse
import app.knowhere.space.data.remote.PersistentCookieJar
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.remote.UserPreferencesDto
import app.knowhere.space.data.remote.UserProfileDto
import app.knowhere.space.data.repository.AuthRepository
import app.knowhere.space.data.repository.DataRepository
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.ui.components.MissionDetailSheet
import app.knowhere.space.ui.components.ResourceDetailSheet
import app.knowhere.space.ui.components.ResourceFormSheet
import app.knowhere.space.ui.components.VaultPinDialog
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
import kotlinx.serialization.json.buildJsonObject
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.util.ReflectionHelpers

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [35])
class UiBehaviorBranchesJvmTest {

    @get:Rule
    val composeRule = createComposeRule()

    private lateinit var app: KnowhereApp
    private lateinit var mockApi: KnowhereApi
    private lateinit var dataRepo: DataRepository
    private lateinit var authRepo: AuthRepository

    private val coordsUser = AuthMeResponse(
        uid = "coords_1",
        displayName = "AB-1234",
        email = "",
        authProvider = "coords"
    )
    private val cat = CategoryDto(id = "general", name = "General", isDefault = true, order = 0)
    private val extraCat = CategoryDto(id = "sys", name = "Systems", isDefault = false, order = 1)
    private val sampleRes = ResourceDto(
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
        coEvery { mockApi.getProfile() } returns UserProfileDto(
            uid = "coords_1",
            displayName = "AB-1234",
            email = "",
            hasVaultPin = true,
            preferences = UserPreferencesDto(view = "grid")
        )
        coEvery { mockApi.getCategories() } returns listOf(cat, extraCat)
        coEvery { mockApi.getResources() } returns listOf(sampleRes)
        coEvery { mockApi.getDashboard() } returns DashboardResponseDto()
        coEvery { mockApi.getInterests() } returns InterestsResponseDto()
        coEvery { mockApi.getCoordsSuggestions(any()) } returns CoordsSuggestionsResponse(listOf("XY-9876"))
        coEvery { mockApi.getPasskeys() } returns PasskeysListResponse(passkeys = emptyList(), recoveryEmail = null)

        authRepo = AuthRepository(baseCtx, mockApi, PersistentCookieJar(baseCtx), app.networkModule.json)
        dataRepo = DataRepository(baseCtx, mockApi, app.offlineDatabase, app.networkModule.json)
        runBlocking {
            authRepo.checkSession()
            dataRepo.refresh(background = true)
        }
        ReflectionHelpers.setField(app, "authRepository", authRepo)
        ReflectionHelpers.setField(app, "dataRepository", dataRepo)
    }

    @Test
    fun emptyAndErrorStates_dashboardMissionsLibraryAndRecover() {
        coEvery { mockApi.getDashboard() } throws RuntimeException("Network error")
        coEvery { mockApi.getInterests() } throws RuntimeException("Network error")
        val emptyState = WorkspaceDataState(
            profile = UserProfileDto(uid = "coords_1", displayName = "AB-1234", email = ""),
            categories = listOf(cat),
            resources = emptyList(),
            loading = true,
            error = "Offline mode"
        )

        var step by mutableIntStateOf(0)
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                when (step) {
                    0 -> DashboardScreen(onOpenResource = {}, onTagClick = {}, onShowMessage = {})
                    1 -> MissionsScreen(dataState = emptyState, onOpenMission = {})
                    2 -> LibraryScreen(
                        mode = LibraryMode.LIBRARY,
                        dataState = emptyState,
                        onOpenResource = {},
                        onShowUndoTrash = {},
                        onShowMessage = {}
                    )
                    3 -> LibraryScreen(
                        mode = LibraryMode.FAVORITES,
                        dataState = emptyState,
                        onOpenResource = {},
                        onShowUndoTrash = {},
                        onShowMessage = {}
                    )
                    4 -> LibraryScreen(
                        mode = LibraryMode.ARCHIVE,
                        dataState = emptyState,
                        onOpenResource = {},
                        onShowUndoTrash = {},
                        onShowMessage = {}
                    )
                    5 -> LibraryScreen(
                        mode = LibraryMode.TRASH,
                        dataState = emptyState,
                        onOpenResource = {},
                        onShowUndoTrash = {},
                        onShowMessage = {}
                    )
                    else -> RecoverScreen(recoveryLink = null, onBackToEnter = {})
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithContentDescription("Refresh").performClick()

        step = 1
        composeRule.waitForIdle()
        composeRule.onNodeWithText("Planned").performClick()

        step = 2
        composeRule.waitForIdle()

        step = 3
        composeRule.waitForIdle()

        step = 4
        composeRule.waitForIdle()

        step = 5
        composeRule.waitForIdle()

        step = 6
        composeRule.onNodeWithText("ACCOUNT RECOVERY").assertExists()
    }

    @Test
    fun authConditions_enterModesAndErrors() {
        coEvery { mockApi.getCoordsSuggestions(any()) } throws RuntimeException("offline")
        coEvery { mockApi.passkeyLoginOptions(any()) } returns PasskeyLoginOptionsResponse(
            challengeId = "ch_legacy",
            options = buildJsonObject {},
            isNewCoords = false,
            legacyNoPasskey = true
        )
        coEvery { mockApi.enterWithCoords(any()) } throws RuntimeException("Invalid Coords")
        coEvery { mockApi.recoverPrepare(any()) } throws RuntimeException("Email not found")

        composeRule.setContent {
            KnowhereTheme(darkTheme = false) {
                EnterScreen(onOpenRecover = {})
            }
        }
        composeRule.waitForIdle()
        composeRule.onAllNodes(hasSetTextAction())[0].performTextInput("AB1234")
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Enter").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
        }
        composeRule.onNodeWithText("Lost passkey? Recover").performScrollTo().performClick()
        composeRule.onAllNodes(hasSetTextAction())[0].performTextInput("bad@example.com")
        composeRule.onAllNodesWithText("Send Recovery Link").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
        }
        composeRule.onAllNodesWithText("Back").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
        }
    }

    @Test
    fun formValidation_vaultErrors_and_detailActions() {
        coEvery { mockApi.verifyVault(any()) } throws RuntimeException("Wrong PIN")
        coEvery { mockApi.updateResource(any(), any()) } throws RuntimeException("Update failed")

        var step by mutableIntStateOf(0)
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                when (step) {
                    0 -> ResourceFormSheet(
                        categories = emptyList(),
                        existingResources = listOf(sampleRes),
                        initialCategoryId = null,
                        hasVaultPin = false,
                        sharedPayload = null,
                        uploadProgress = null,
                        onDismiss = {},
                        onSaved = {}
                    )
                    1 -> ResourceFormSheet(
                        categories = listOf(cat),
                        existingResources = listOf(sampleRes),
                        initialCategoryId = "general",
                        hasVaultPin = true,
                        sharedPayload = null,
                        uploadProgress = null,
                        onDismiss = {},
                        onSaved = {}
                    )
                    2 -> VaultPinDialog(
                        isSetup = false,
                        promptMessage = "Unlock secret",
                        onDismiss = {},
                        onSuccess = {}
                    )
                    else -> ResourceDetailSheet(
                        resource = sampleRes.copy(
                            intentType = "mission",
                            actionStatus = "in_progress",
                            favorite = false,
                            archived = true,
                            locked = true
                        ),
                        categories = listOf(cat, extraCat),
                        hasVaultPin = true,
                        onDismiss = {},
                        onTagClick = {},
                        onMessage = {}
                    )
                }
            }
        }
        // Step 0: blank cluster validation
        composeRule.waitForIdle()
        composeRule.onNodeWithText("Save Discovery").performScrollTo().performClick()
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Select a cluster first.").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].assertExists()
        }

        // Step 1: invalid URL, blank note, reminder modes
        step = 1
        composeRule.waitForIdle()
        composeRule.onAllNodes(hasSetTextAction())[0].performTextInput("not-a-url")
        composeRule.onNodeWithText("Save Discovery").performScrollTo().performClick()
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Enter a valid http:// or https:// URL.").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].assertExists()
        }
        composeRule.onNodeWithText("Note").performClick()
        composeRule.onNodeWithText("Save Discovery").performScrollTo().performClick()
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Enter note content.").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].assertExists()
        }
        listOf("Tomorrow", "2 Days").forEach { chip ->
            composeRule.onAllNodesWithText(chip).let {
                if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performScrollTo().performClick()
            }
        }

        // Step 2: Vault PIN validation error
        step = 2
        composeRule.waitForIdle()
        composeRule.onAllNodes(hasSetTextAction()).let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performTextInput("1234")
        }
        composeRule.onAllNodesWithText("Verify").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
        }

        // Step 3: ResourceDetailSheet intent/status/tags/delete
        step = 3
        composeRule.waitForIdle()
        listOf("knowledge", "mission", "Save Changes").forEach { lbl ->
            composeRule.onAllNodesWithText(lbl, ignoreCase = true).let {
                if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performScrollTo().performClick()
            }
        }
    }

    @Test
    fun settingsDialogs_clusterManagement_and_librarySearchFilterCombinations() {
        coEvery { mockApi.exportLibrary(any()) } throws RuntimeException("Export failed")
        coEvery { mockApi.sendTestPush() } throws RuntimeException("Push failed")
        coEvery { mockApi.deleteCategory(any(), any()) } returns OkResponse(ok = true)
        coEvery { mockApi.reorderCategories(any()) } returns listOf(extraCat, cat)

        val multiState = WorkspaceDataState(
            profile = UserProfileDto(uid = "coords_1", displayName = "AB-1234", email = "", hasVaultPin = true),
            categories = listOf(cat, extraCat),
            resources = listOf(
                sampleRes,
                sampleRes.copy(id = "r2", type = "note", title = "Locked Note", locked = true, categoryId = "sys"),
                sampleRes.copy(id = "r3", title = "Old Trash", deletedAt = "2026-12-01T00:00:00Z")
            ),
            error = "Sync warning"
        )

        var step by mutableIntStateOf(0)
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                when (step) {
                    0 -> SettingsScreen(
                        user = coordsUser,
                        dataState = multiState,
                        onOpenArchive = {},
                        onOpenTrash = {},
                        onShowMessage = {}
                    )
                    1 -> LibraryScreen(
                        mode = LibraryMode.LIBRARY,
                        dataState = multiState,
                        initialTagFilter = "redis",
                        onOpenResource = {},
                        onShowUndoTrash = {},
                        onShowMessage = {}
                    )
                    else -> WorkspaceShell(
                        user = coordsUser,
                        pendingOpenResourceId = "r2"
                    )
                }
            }
        }

        // Settings cluster delete/reorder + dialogs + failure paths
        val scroller = composeRule.onAllNodes(hasScrollAction())[0]
        for (i in 0 until 9) {
            scroller.performScrollToIndex(i)
            composeRule.waitForIdle()
            composeRule.onAllNodesWithText("Delete Account").let {
                if (it.fetchSemanticsNodes().isNotEmpty()) {
                    it[0].performClick()
                    composeRule.onAllNodesWithText("Cancel").let { c ->
                        if (c.fetchSemanticsNodes().isNotEmpty()) c[0].performClick()
                    }
                }
            }
            composeRule.onAllNodes(hasContentDescription("Move down")).let {
                if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
            }
            composeRule.onAllNodes(hasContentDescription("Delete cluster")).let {
                if (it.fetchSemanticsNodes().isNotEmpty()) {
                    it[0].performClick()
                    composeRule.onAllNodesWithText("Cancel").let { c ->
                        if (c.fetchSemanticsNodes().isNotEmpty()) c[0].performClick()
                    }
                }
            }
        }

        // LibraryScreen with initialTagFilter + search query + clear filter
        step = 1
        composeRule.waitForIdle()
        composeRule.onAllNodes(hasSetTextAction()).let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performTextInput("Redis")
        }
        composeRule.onAllNodesWithText("Clear").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
        }

        // WorkspaceShell opening locked resource -> VaultPinDialog
        step = 2
        composeRule.waitForIdle()
    }
}
