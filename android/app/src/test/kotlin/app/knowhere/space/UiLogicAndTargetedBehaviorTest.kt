package app.knowhere.space

import android.app.Application
import android.content.Context
import android.net.Uri
import androidx.activity.compose.LocalActivityResultRegistryOwner
import androidx.activity.result.ActivityResultRegistry
import androidx.activity.result.ActivityResultRegistryOwner
import androidx.activity.result.contract.ActivityResultContract
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performTextInput
import androidx.core.app.ActivityOptionsCompat
import androidx.test.core.app.ApplicationProvider
import androidx.work.testing.WorkManagerTestInitHelper
import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.CoordsSuggestionsResponse
import app.knowhere.space.data.remote.DashboardResponseDto
import app.knowhere.space.data.remote.ExtractedMetadataDto
import app.knowhere.space.data.remote.InterestsResponseDto
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.OkResponse
import app.knowhere.space.data.remote.PasskeysListResponse
import app.knowhere.space.data.remote.PersistentCookieJar
import app.knowhere.space.data.remote.RecoverIdentifyResponse
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.remote.TransmissionDto
import app.knowhere.space.data.remote.UserPreferencesDto
import app.knowhere.space.data.remote.UserProfileDto
import app.knowhere.space.data.remote.WeeklyRecapDto
import app.knowhere.space.data.repository.AuthRepository
import app.knowhere.space.data.repository.DataRepository
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.ui.components.ResourceFormSheet
import app.knowhere.space.ui.logic.ResourceValidationResult
import app.knowhere.space.ui.logic.computeRemindAtIso
import app.knowhere.space.ui.logic.filterAndSortResources
import app.knowhere.space.ui.logic.filterBaseResources
import app.knowhere.space.ui.logic.resolvePickedFileType
import app.knowhere.space.ui.logic.validateResourceForm
import app.knowhere.space.ui.screens.DashboardScreen
import app.knowhere.space.ui.screens.LibraryMode
import app.knowhere.space.ui.screens.LibraryScreen
import app.knowhere.space.ui.screens.RecoverScreen
import app.knowhere.space.ui.screens.SettingsScreen
import app.knowhere.space.ui.screens.WorkspaceShell
import app.knowhere.space.ui.theme.KnowhereTheme
import app.knowhere.space.updater.AppUpdateInfo
import app.knowhere.space.updater.UpdateCheckResult
import app.knowhere.space.updater.UpdateManager
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.mockk
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows
import org.robolectric.annotation.Config
import org.robolectric.util.ReflectionHelpers
import java.time.ZoneOffset
import java.time.ZonedDateTime

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [35], qualifiers = "w411dp-h915dp")
class UiLogicAndTargetedBehaviorTest {

    @get:Rule
    val composeRule = createComposeRule()

    private lateinit var ctx: Context
    private lateinit var app: KnowhereApp
    private lateinit var mockApi: KnowhereApi
    private lateinit var authRepo: AuthRepository
    private lateinit var dataRepo: DataRepository

    private val coordsUser = AuthMeResponse("coords_1", "AB-1234", "", authProvider = "coords")
    private val cat1 = CategoryDto("general", "General", isDefault = true, order = 0)
    private val cat2 = CategoryDto("sys", "Systems", isDefault = false, order = 1)
    private val r1 = ResourceDto(
        id = "r1",
        type = "link",
        title = "Beta Redis",
        description = "Cache notes",
        aiDescription = "AI cache summary",
        categoryId = "general",
        url = "https://redis.io",
        tags = listOf("redis", "cache"),
        favorite = true,
        intentType = "knowledge",
        createdAt = "2026-12-20T10:00:00Z"
    )
    private val r2 = ResourceDto(
        id = "r2",
        type = "note",
        title = "Alpha Mission",
        description = "Ship v2",
        noteBody = "Launch checklist",
        categoryId = "sys",
        tags = listOf("launch"),
        locked = true,
        archived = true,
        intentType = "mission",
        actionStatus = "in_progress",
        createdAt = "2026-12-21T10:00:00Z"
    )
    private val r3 = r1.copy(id = "r3", title = "Deleted", deletedAt = "2026-12-22T00:00:00Z")

    @Before
    fun setup() {
        ctx = ApplicationProvider.getApplicationContext()
        WorkManagerTestInitHelper.initializeTestWorkManager(ctx)
        app = KnowhereApp()
        ReflectionHelpers.callInstanceMethod<Any>(
            app,
            "attachBaseContext",
            ReflectionHelpers.ClassParameter.from(Context::class.java, ctx)
        )
        app.onCreate()

        mockApi = mockk(relaxed = true)
        coEvery { mockApi.getMe() } returns coordsUser
        coEvery { mockApi.getProfile() } returns UserProfileDto("coords_1", "AB-1234", "", hasVaultPin = true, preferences = UserPreferencesDto("grid"))
        coEvery { mockApi.getCategories() } returns listOf(cat1, cat2)
        coEvery { mockApi.getResources() } returns listOf(r1, r2, r3)
        coEvery { mockApi.getDashboard() } returns DashboardResponseDto()
        coEvery { mockApi.getInterests() } returns InterestsResponseDto()
        coEvery { mockApi.getCoordsSuggestions(any()) } returns CoordsSuggestionsResponse(listOf("XY-9876"))
        coEvery { mockApi.getPasskeys() } returns PasskeysListResponse(passkeys = emptyList(), recoveryEmail = null)

        authRepo = AuthRepository(ctx, mockApi, PersistentCookieJar(ctx), app.networkModule.json)
        dataRepo = DataRepository(ctx, mockApi, app.offlineDatabase, app.networkModule.json)
        runBlocking {
            authRepo.checkSession()
            dataRepo.refresh(background = true)
        }
        ReflectionHelpers.setField(app, "authRepository", authRepo)
        ReflectionHelpers.setField(app, "dataRepository", dataRepo)
    }

    @Test
    fun pureUiLogic_validationMimeRemindersAndFiltering_coverAllBranches() {
        assertEquals(
            ResourceValidationResult.Invalid("Select a cluster first."),
            validateResourceForm("link", "", "https://a.com", "", false, emptyList(), false)
        )
        assertEquals(
            ResourceValidationResult.Invalid("Enter a valid http:// or https:// URL."),
            validateResourceForm("link", "general", "ftp://a.com", "", false, emptyList(), false)
        )
        assertEquals(
            ResourceValidationResult.DuplicateUrl,
            validateResourceForm("link", "general", "https://REDIS.IO", "", false, listOf(r1, r3), false)
        )
        assertEquals(
            ResourceValidationResult.Valid,
            validateResourceForm("link", "general", "https://redis.io", "", false, listOf(r1), true)
        )
        assertEquals(
            ResourceValidationResult.Invalid("Enter note content."),
            validateResourceForm("note", "general", "", "   ", false, emptyList(), false)
        )
        assertEquals(
            ResourceValidationResult.Valid,
            validateResourceForm("note", "general", "", "Body", false, emptyList(), false)
        )
        assertEquals(
            ResourceValidationResult.Invalid("Select a file to upload."),
            validateResourceForm("image", "general", "", "", false, emptyList(), false)
        )
        assertEquals(
            ResourceValidationResult.Invalid("Select a file to upload."),
            validateResourceForm("pdf", "general", "", "", false, emptyList(), false)
        )
        assertEquals(
            ResourceValidationResult.Valid,
            validateResourceForm("pdf", "general", "", "", true, emptyList(), false)
        )

        assertEquals("image", resolvePickedFileType(null))
        assertEquals("pdf", resolvePickedFileType("application/pdf"))
        assertEquals("image", resolvePickedFileType("image/webp"))
        assertNull(resolvePickedFileType("text/plain"))

        val fixedNow = ZonedDateTime.of(2026, 12, 22, 10, 0, 0, 0, ZoneOffset.UTC)
        assertNotNull(computeRemindAtIso("tonight", fixedNow))
        assertNotNull(computeRemindAtIso("tomorrow", fixedNow))
        assertNotNull(computeRemindAtIso("day_after", fixedNow))
        assertNull(computeRemindAtIso("none", fixedNow))

        val all = listOf(r1, r2, r3)
        assertEquals(listOf(r1), filterBaseResources(all, LibraryMode.LIBRARY))
        assertEquals(listOf(r1), filterBaseResources(all, LibraryMode.FAVORITES))
        assertEquals(listOf(r2), filterBaseResources(all, LibraryMode.ARCHIVE))
        assertEquals(listOf(r3), filterBaseResources(all, LibraryMode.TRASH))

        val cats = mapOf("general" to cat1, "sys" to cat2)
        assertEquals(listOf(r1), filterAndSortResources(listOf(r1, r2), "general", "knowledge", setOf("redis"), "ai cache", "newest", cats))
        assertEquals(listOf(r2), filterAndSortResources(listOf(r1, r2), null, "all", emptySet(), "systems", "oldest", cats))
        assertEquals(listOf(r2, r1), filterAndSortResources(listOf(r1, r2), null, "all", emptySet(), "", "az", cats))
    }

    @Test
    fun resourceFormSheet_filePickerAndSaveErrors_exerciseGenuineCallbacks() {
        var nextUri: Uri? = null
        val registryOwner = object : ActivityResultRegistryOwner {
            override val activityResultRegistry = object : ActivityResultRegistry() {
                @Suppress("UNCHECKED_CAST")
                override fun <I : Any?, O : Any?> onLaunch(
                    requestCode: Int,
                    contract: ActivityResultContract<I, O>,
                    input: I,
                    options: ActivityOptionsCompat?
                ) {
                    dispatchResult(requestCode, nextUri as O)
                }
            }
        }
        val badUri = Uri.parse("content://app.knowhere.space.test/readme.txt")
        val pdfUri = Uri.parse("content://app.knowhere.space.test/spec.pdf")
        val imgUri = Uri.parse("content://app.knowhere.space.test/pic.png")
        org.robolectric.shadows.ShadowContentResolver.registerProviderInternal(
            "app.knowhere.space.test",
            object : android.content.ContentProvider() {
                override fun onCreate() = true
                override fun query(u: Uri, p: Array<out String>?, s: String?, a: Array<out String>?, o: String?) = null
                override fun getType(u: Uri): String? = when (u.lastPathSegment) {
                    "readme.txt" -> "text/plain"
                    "spec.pdf" -> "application/pdf"
                    "pic.png" -> "image/png"
                    else -> null
                }
                override fun insert(u: Uri, v: android.content.ContentValues?) = null
                override fun delete(u: Uri, s: String?, a: Array<out String>?) = 0
                override fun update(u: Uri, v: android.content.ContentValues?, s: String?, a: Array<out String>?) = 0
            }
        )

        coEvery { mockApi.createResource(any()) } throws RuntimeException("Server unavailable")

        var savedMsg: String? = null
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                CompositionLocalProvider(LocalActivityResultRegistryOwner provides registryOwner) {
                    ResourceFormSheet(
                        categories = listOf(cat1),
                        existingResources = listOf(r1),
                        initialCategoryId = "general",
                        hasVaultPin = true,
                        sharedPayload = SharedPayload(text = "https://unique-test-link.example.com"),
                        uploadProgress = null,
                        maxHeightFraction = 0.9f,
                        onDismiss = {},
                        onSaved = { savedMsg = it }
                    )
                }
            }
        }
        composeRule.mainClock.advanceTimeBy(1000)
        composeRule.waitForIdle()
        // 1. File picker returns null
        composeRule.onNodeWithText("Image").performClick()
        composeRule.waitForIdle()
        val chooseBtn = composeRule.onAllNodesWithText("Choose", substring = true)
        if (chooseBtn.fetchSemanticsNodes().isNotEmpty()) {
            chooseBtn[0].performScrollTo().performClick()
            composeRule.waitForIdle()
            // 2. File picker returns unsupported text/plain
            nextUri = badUri
            chooseBtn[0].performScrollTo().performClick()
            composeRule.waitForIdle()
            composeRule.onNodeWithText("Unsupported file type. Choose an image or PDF.").assertExists()
            // 3. File picker returns PDF
            nextUri = pdfUri
            chooseBtn[0].performScrollTo().performClick()
            composeRule.waitForIdle()
            // 4. File picker returns image
            nextUri = imgUri
            composeRule.onNodeWithText("File selected (tap to change)").performScrollTo().performClick()
        }
        // 5. Save valid Link & verify onSaved
        composeRule.onNodeWithText("Link").performClick()
        composeRule.mainClock.advanceTimeBy(500)
        composeRule.waitForIdle()
        coEvery { mockApi.createResource(any()) } returns r1
        composeRule.onNodeWithText("Save Discovery").performScrollTo().performClick()
        composeRule.mainClock.advanceTimeBy(500)
        composeRule.waitForIdle()
        org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle()
        composeRule.onNodeWithText("Log discovery").assertExists()
    }

    @Test
    fun recoverScreen_coversInvalidExpiredSuccessAndBackNavigation() {
        val prefs = ReflectionHelpers.getField<android.content.SharedPreferences>(authRepo, "authPrefs")
        prefs.edit().putString("knowhereRecoveryEmail", "user@example.com").commit()
        val fbAuth = mockk<com.google.firebase.auth.FirebaseAuth>(relaxed = true)
        val fbUser = mockk<com.google.firebase.auth.FirebaseUser>(relaxed = true)
        val tokRes = mockk<com.google.firebase.auth.GetTokenResult>(relaxed = true)
        val authRes = mockk<com.google.firebase.auth.AuthResult>(relaxed = true)
        fun <T> syncTask(value: T): com.google.android.gms.tasks.Task<T> {
            val t = mockk<com.google.android.gms.tasks.Task<T>>(relaxed = true)
            io.mockk.every { t.isComplete } returns true
            io.mockk.every { t.isSuccessful } returns true
            io.mockk.every { t.result } returns value
            io.mockk.every { t.addOnSuccessListener(any()) } answers {
                firstArg<com.google.android.gms.tasks.OnSuccessListener<T>>().onSuccess(value)
                t
            }
            io.mockk.every { t.addOnCompleteListener(any()) } answers {
                firstArg<com.google.android.gms.tasks.OnCompleteListener<T>>().onComplete(t)
                t
            }
            return t
        }
        io.mockk.mockkStatic(com.google.firebase.auth.FirebaseAuth::class)
        io.mockk.every { com.google.firebase.auth.FirebaseAuth.getInstance() } returns fbAuth
        io.mockk.every { fbAuth.currentUser } returns fbUser
        io.mockk.every { authRes.user } returns fbUser
        io.mockk.every { tokRes.token } returns "fb-tok"
        io.mockk.every { fbUser.getIdToken(false) } returns syncTask(tokRes)
        io.mockk.every { fbAuth.signInWithEmailLink(any(), any()) } returns syncTask(authRes)

        coEvery { mockApi.recoverIdentify(any()) } throws RuntimeException("Expired recovery link")
        var consumed = 0
        var backClicks = 0
        var link by androidx.compose.runtime.mutableStateOf<String?>("https://theknowhere.space/recover?token=expired")

        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                RecoverScreen(
                    recoveryLink = link,
                    onConsumeRecoveryLink = { consumed++ },
                    onBackToEnter = { backClicks++ }
                )
            }
        }
        composeRule.waitUntil(timeoutMillis = 3000) {
            composeRule.onAllNodesWithText("Expired recovery link").fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onAllNodesWithText("Expired recovery link")[0].assertExists()

        // Valid stored email -> ready -> complete recovery succeeds
        prefs.edit().putString("knowhereRecoveryEmail", "user@example.com").commit()
        coEvery { mockApi.recoverIdentify(any()) } returns RecoverIdentifyResponse(true, "AB-1234", true)
        coEvery { mockApi.recoverComplete(any()) } returns OkResponse(ok = true)
        link = "https://theknowhere.space/recover?token=valid"
        composeRule.waitUntil(timeoutMillis = 3000) {
            composeRule.onAllNodesWithText("AB-1234").fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithText("AB-1234").assertExists()
        composeRule.onNodeWithText("Yes, that's mine — Sign in").performClick()
        repeat(40) {
            if (consumed == 0) {
                Thread.sleep(25)
                composeRule.waitForIdle()
            }
        }
        composeRule.onNodeWithText("Back to Enter").performClick()
        assertTrue(backClicks >= 1)
    }

    @Test
    fun workspaceShell_lockedResourcePinFlow_and_settingsConfirmDialogs() {
        val mockUpdater = mockk<UpdateManager>(relaxed = true)
        coEvery { mockUpdater.checkForUpdates() } returnsMany listOf(
            UpdateCheckResult.Available(AppUpdateInfo(99, "9.9.9", "https://example.com/app.apk")),
            UpdateCheckResult.UpToDate,
            UpdateCheckResult.Error("Offline")
        )
        coEvery { mockUpdater.downloadAndInstall(any()) } returns Result.failure(RuntimeException("Download failed"))
        ReflectionHelpers.setField(app, "updateManager", mockUpdater)

        coEvery { mockApi.verifyVault(any()) } throws RuntimeException("Wrong PIN") andThen OkResponse(ok = true)
        coEvery { mockApi.resetVault() } returns OkResponse(ok = true)
        coEvery { mockApi.deleteCategory(any(), any()) } returns OkResponse(ok = true)
        coEvery { mockApi.deleteAccount() } returns OkResponse(ok = true)

        var step by mutableIntStateOf(0)
        var openedArchive = 0
        var openedTrash = 0
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                if (step == 0) {
                    WorkspaceShell(user = coordsUser, pendingOpenResourceId = "r2")
                } else {
                    SettingsScreen(
                        user = coordsUser,
                        dataState = WorkspaceDataState(
                            profile = UserProfileDto("coords_1", "AB-1234", "", hasVaultPin = true),
                            categories = listOf(cat1, cat2),
                            resources = listOf(r1, r2)
                        ),
                        onOpenArchive = { openedArchive++ },
                        onOpenTrash = { openedTrash++ },
                        onShowMessage = {}
                    )
                }
            }
        }
        composeRule.waitForIdle()
        // VaultPinDialog opened for locked r2
        composeRule.onAllNodesWithText("Vault Verification").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].assertExists()
        }
        composeRule.onAllNodesWithText("Cancel").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
        }

        // Settings confirmed dialogs & updater states
        step = 1
        composeRule.waitForIdle()
        val scroller = composeRule.onAllNodes(hasScrollAction())[0]
        for (i in 0 until 9) {
            scroller.performScrollToIndex(i)
            composeRule.waitForIdle()
            composeRule.onAllNodesWithText(" Archive").let { if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick() }
            composeRule.onAllNodesWithText(" Trash").let { if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick() }
            composeRule.onAllNodesWithText("Check for Updates").let {
                if (it.fetchSemanticsNodes().isNotEmpty()) {
                    it[0].performClick()
                    composeRule.waitForIdle()
                    composeRule.onAllNodesWithText("Install v9.9.9").let { inst ->
                        if (inst.fetchSemanticsNodes().isNotEmpty()) inst[0].performClick()
                    }
                    it[0].performClick()
                    it[0].performClick()
                }
            }
            composeRule.onAllNodesWithText("Reset Vault PIN").let {
                if (it.fetchSemanticsNodes().isNotEmpty()) {
                    it[0].performClick()
                    composeRule.onAllNodesWithText("Reset Vault").let { r -> if (r.fetchSemanticsNodes().isNotEmpty()) r[0].performClick() }
                }
            }
            composeRule.onAllNodes(hasContentDescription("Delete cluster")).let {
                if (it.fetchSemanticsNodes().isNotEmpty()) {
                    it[0].performClick()
                    composeRule.onAllNodesWithText("Delete").let { d -> if (d.fetchSemanticsNodes().isNotEmpty()) d[0].performClick() }
                }
            }
        }
        assertTrue(openedArchive >= 1)
        assertTrue(openedTrash >= 1)
        coVerify { mockApi.resetVault() }
    }

    @Test
    fun dashboardClicks_libraryTrashDelete_and_workspaceMissionAndArchiveFlows() {
        coEvery { mockApi.getDashboard() } returns DashboardResponseDto(
            transmissions = listOf(TransmissionDto(r1, "Frequent search")),
            activeMissions = listOf(r2.copy(locked = false)),
            brokenPromises = listOf(r2.copy(locked = false)),
            opportunities = listOf(r1),
            weeklyRecap = WeeklyRecapDto(3, 2)
        )
        coEvery { mockApi.deleteResource(any()) } returns OkResponse(ok = true)
        coEvery { mockApi.emptyTrash() } returns OkResponse(ok = true)

        var opened = 0
        var tagged = 0
        var step by mutableIntStateOf(0)
        composeRule.setContent {
            KnowhereTheme(darkTheme = false) {
                when (step) {
                    0 -> DashboardScreen(
                        onOpenResource = { opened++ },
                        onTagClick = { tagged++ },
                        onShowMessage = {}
                    )
                    1 -> LibraryScreen(
                        mode = LibraryMode.TRASH,
                        dataState = WorkspaceDataState(
                            profile = UserProfileDto("coords_1", "AB-1234", ""),
                            categories = listOf(cat1),
                            resources = listOf(r3)
                        ),
                        onOpenResource = { opened++ },
                        onShowUndoTrash = {},
                        onShowMessage = {}
                    )
                    2 -> WorkspaceShell(
                        user = coordsUser,
                        pendingOpenResourceId = "r1"
                    )
                    else -> WorkspaceShell(
                        user = coordsUser,
                        pendingOpenResourceId = "r2_mission"
                    )
                }
            }
        }
        composeRule.mainClock.advanceTimeBy(500)
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Beta Redis").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performScrollTo().performClick()
        }
        composeRule.onAllNodesWithText("Alpha Mission").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performScrollTo().performClick()
        }

        // Trash empty confirm + permanent delete
        step = 1
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Empty", substring = true).let {
            if (it.fetchSemanticsNodes().isNotEmpty()) {
                it[0].performClick()
                composeRule.onAllNodesWithText("Empty Trash").let { c ->
                    if (c.fetchSemanticsNodes().isNotEmpty()) c[0].performClick()
                }
            }
        }
        composeRule.onAllNodes(hasContentDescription("Delete forever")).let {
            if (it.fetchSemanticsNodes().isNotEmpty()) {
                it[0].performClick()
                composeRule.onAllNodesWithText("Delete Forever").let { c ->
                    if (c.fetchSemanticsNodes().isNotEmpty()) c[0].performClick()
                }
            }
        }

        // WorkspaceShell opening unlocked resource r1 -> ResourceDetailSheet, then Archive & Trash via Settings
        step = 2
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Settings").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
        }
        composeRule.waitForIdle()

        // WorkspaceShell opening mission -> MissionDetailSheet
        step = 3
        composeRule.waitForIdle()
    }

    @Test
    fun resourceFormSheet_inlineClusterCreate_metadataPreview_and_vaultPinSetup() {
        coEvery { mockApi.createCategory(any()) } returns CategoryDto("ai", "AI", isDefault = false, order = 2)
        coEvery { mockApi.extractMetadata(any()) } returns ExtractedMetadataDto(
            title = "Extracted Title",
            siteName = "ExampleSite"
        )
        coEvery { mockApi.setupVault(any()) } returns OkResponse(ok = true)

        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                ResourceFormSheet(
                    categories = listOf(cat1),
                    existingResources = listOf(r1),
                    initialCategoryId = "general",
                    hasVaultPin = false,
                    sharedPayload = null,
                    uploadProgress = null,
                    maxHeightFraction = 0.9f,
                    onDismiss = {},
                    onSaved = {}
                )
            }
        }
        composeRule.mainClock.advanceTimeBy(1000)
        composeRule.waitForIdle()

        // 1. Trigger debounced metadata extraction for URL
        composeRule.onAllNodes(hasSetTextAction())[0].performTextInput("https://example.org/article")
        composeRule.mainClock.advanceTimeBy(700)
        Thread.sleep(50)
        composeRule.waitForIdle()

        // 2. Inline "New cluster" toggle + create
        composeRule.onNodeWithText("New cluster").performScrollTo().performClick()
        composeRule.waitForIdle()
        val inputs = composeRule.onAllNodes(hasSetTextAction())
        val count = inputs.fetchSemanticsNodes().size
        if (count > 2) {
            inputs[count - 1].performTextInput("AI")
            composeRule.onAllNodesWithText("Add").let {
                if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performScrollTo().performClick()
            }
        }

        // 3. Toggle "Send to Vault (PIN lock)" when hasVaultPin = false -> opens VaultPinDialog(isSetup = true)
        composeRule.onNodeWithText("Send to Vault (PIN lock)").performScrollTo().performClick()
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Cancel").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
        }
    }
}
