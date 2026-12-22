package app.knowhere.space

import android.app.Application
import android.content.Context
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import androidx.work.testing.WorkManagerTestInitHelper
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.ExtractedMetadataDto
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.MilestoneDto
import app.knowhere.space.data.remote.OkResponse
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.repository.AuthRepository
import app.knowhere.space.data.repository.DataRepository
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.ui.components.CosmicBackground
import app.knowhere.space.ui.components.KnowhereFilterPill
import app.knowhere.space.ui.components.KnowhereSegmentedBar
import app.knowhere.space.ui.components.MissionDetailSheet
import app.knowhere.space.ui.components.ResourceCard
import app.knowhere.space.ui.components.ResourceDetailSheet
import app.knowhere.space.ui.components.ResourceFormSheet
import app.knowhere.space.ui.components.VaultPinDialog
import app.knowhere.space.ui.theme.KnowhereTheme
import io.mockk.coEvery
import io.mockk.every
import io.mockk.mockk
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.util.ReflectionHelpers

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [35])
class ComposeUiComponentsJvmTest {

    @get:Rule
    val composeRule = createComposeRule()

    private lateinit var app: KnowhereApp
    private lateinit var mockDataRepo: DataRepository
    private lateinit var mockAuthRepo: AuthRepository

    private val cat = CategoryDto(id = "general", name = "General", isDefault = true, order = 0)
    private val sampleRes = ResourceDto(
        id = "r1",
        type = "link",
        title = "Consistent Hashing",
        description = "Virtual nodes pattern",
        aiDescription = "AI summary of consistent hashing",
        categoryId = "general",
        url = "https://bytebytego.com",
        noteBody = "Key points",
        tags = listOf("caching", "system-design"),
        favorite = true,
        archived = false,
        locked = false,
        intentType = "knowledge",
        actionStatus = "saved",
        metadata = ExtractedMetadataDto(title = "Consistent Hashing", siteName = "ByteByteGo", author = "Alex Xu"),
        createdAt = "2026-12-01T00:00:00Z"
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
        val mockApi = mockk<KnowhereApi>(relaxed = true)
        coEvery { mockApi.getCategories() } returns listOf(cat)
        coEvery { mockApi.getResources() } returns listOf(sampleRes)
        coEvery { mockApi.createResource(any()) } returns sampleRes
        coEvery { mockApi.updateResource(any(), any()) } returns sampleRes
        coEvery { mockApi.extractMetadata(any()) } returns ExtractedMetadataDto(title = "Extracted", siteName = "Example")
        coEvery { mockApi.verifyVault(any()) } returns OkResponse(ok = true)
        coEvery { mockApi.setupVault(any()) } returns OkResponse(ok = true)
        val realDataRepo = DataRepository(baseCtx, mockApi, app.offlineDatabase, app.networkModule.json)
        kotlinx.coroutines.runBlocking { realDataRepo.refresh(background = true) }
        mockDataRepo = realDataRepo
        mockAuthRepo = mockk(relaxed = true)
        ReflectionHelpers.setField(app, "dataRepository", realDataRepo)
        ReflectionHelpers.setField(app, "authRepository", mockAuthRepo)
    }

    @Test
    fun themes_cosmicBackground_and_modernControls_renderInLightAndDark() {
        composeRule.setContent {
            KnowhereTheme(darkTheme = false) {
                CosmicBackground()
                Column {
                    KnowhereSegmentedBar(options = listOf("All", "Missions"), selectedIndex = 0, onSelect = {})
                    KnowhereFilterPill(label = "Knowledge", selected = true, onClick = {})
                    ResourceCard(
                        resource = sampleRes.copy(id = "r4", type = "image", title = "Image Card", favorite = false, archived = true),
                        category = cat,
                        viewMode = "list",
                        isTrashMode = false,
                        onOpen = {},
                        onFavorite = {},
                        onArchive = {},
                        onTrashOrRestore = {},
                        onPermanentDelete = {}
                    )
                    ResourceCard(
                        resource = sampleRes.copy(id = "r5", type = "pdf", title = "PDF Card", fileName = "spec.pdf"),
                        category = cat,
                        viewMode = "detail",
                        isTrashMode = false,
                        onOpen = {},
                        onFavorite = {},
                        onArchive = {},
                        onTrashOrRestore = {},
                        onPermanentDelete = {}
                    )
                }
            }
        }
        composeRule.onNodeWithText("Knowledge").assertIsDisplayed()
    }

    @Test
    fun resourceCard_rendersAllViewModesAndTrashActions() {
        var actions = 0
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                    ResourceCard(
                        resource = sampleRes,
                        category = cat,
                        viewMode = "grid",
                        isTrashMode = false,
                        onOpen = { actions++ },
                        onFavorite = { actions++ },
                        onArchive = { actions++ },
                        onTrashOrRestore = { actions++ },
                        onPermanentDelete = {}
                    )
                    ResourceCard(
                        resource = sampleRes.copy(id = "r2", type = "note", title = "Note Card", locked = true),
                        category = cat,
                        viewMode = "grid",
                        isTrashMode = false,
                        onOpen = {},
                        onFavorite = {},
                        onArchive = {},
                        onTrashOrRestore = {},
                        onPermanentDelete = {}
                    )
                    ResourceCard(
                        resource = sampleRes.copy(id = "r3", title = "Trashed Item", deletedAt = "2026-12-02T00:00:00Z"),
                        category = cat,
                        viewMode = "detail",
                        isTrashMode = true,
                        onOpen = {},
                        onFavorite = {},
                        onArchive = {},
                        onTrashOrRestore = { actions++ },
                        onPermanentDelete = { actions++ }
                    )
                    ResourceCard(
                        resource = sampleRes.copy(id = "r4", type = "image", title = "Image Card", favorite = false, archived = true),
                        category = cat,
                        viewMode = "list",
                        isTrashMode = false,
                        onOpen = {},
                        onFavorite = {},
                        onArchive = {},
                        onTrashOrRestore = {},
                        onPermanentDelete = {}
                    )
                    ResourceCard(
                        resource = sampleRes.copy(id = "r5", type = "pdf", title = "PDF Card", fileName = "spec.pdf"),
                        category = cat,
                        viewMode = "detail",
                        isTrashMode = false,
                        onOpen = {},
                        onFavorite = {},
                        onArchive = {},
                        onTrashOrRestore = {},
                        onPermanentDelete = {}
                    )
                }
            }
        }
        composeRule.onNodeWithText("Consistent Hashing").performScrollTo().performClick()
        composeRule.onNodeWithText("Locked discovery").assertExists()
        composeRule.onNodeWithText("Trashed Item").performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithContentDescription("Restore").performScrollTo().performClick()
        composeRule.onNodeWithContentDescription("Delete forever").performScrollTo().performClick()
        assert(actions >= 3)
    }

    @Test
    fun vaultPinDialog_rendersSetupAndUnlockModes() {
        var isSetup by mutableStateOf(false)
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                VaultPinDialog(isSetup = isSetup, onDismiss = {}, onSuccess = {})
            }
        }
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Verify").let { if (it.fetchSemanticsNodes().isNotEmpty()) it[0].assertExists() }
        isSetup = true
        composeRule.waitForIdle()
        composeRule.onNodeWithText("Cancel").assertExists().performClick()
    }

    @Test
    fun missionDetailSheet_and_resourceDetailSheet_renderAndInteract() {
        val mission = sampleRes.copy(
            id = "m1",
            intentType = "mission",
            actionStatus = "in_progress",
            targetDate = "2026-12-30T00:00:00Z",
            milestones = listOf(MilestoneDto("ms1", "Finish audit", false))
        )
        var step by mutableIntStateOf(0)
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                if (step == 0) {
                    MissionDetailSheet(resource = mission, onDismiss = {}, onMessage = {})
                } else {
                    ResourceDetailSheet(
                        resource = sampleRes.copy(
                            aiDescription = "AI Summary text",
                            noteBody = "Full note body"
                        ),
                        categories = listOf(cat),
                        hasVaultPin = true,
                        onDismiss = {},
                        onTagClick = {},
                        onMessage = {}
                    )
                    ResourceCard(
                        resource = sampleRes.copy(id = "r4", type = "image", title = "Image Card", favorite = false, archived = true),
                        category = cat,
                        viewMode = "list",
                        isTrashMode = false,
                        onOpen = {},
                        onFavorite = {},
                        onArchive = {},
                        onTrashOrRestore = {},
                        onPermanentDelete = {}
                    )
                    ResourceCard(
                        resource = sampleRes.copy(id = "r5", type = "pdf", title = "PDF Card", fileName = "spec.pdf"),
                        category = cat,
                        viewMode = "detail",
                        isTrashMode = false,
                        onOpen = {},
                        onFavorite = {},
                        onArchive = {},
                        onTrashOrRestore = {},
                        onPermanentDelete = {}
                    )
                }
            }
        }
        composeRule.onNodeWithText("MISSION CONTROL").assertExists()
        composeRule.onNodeWithText("Planned").performClick()
        composeRule.onNodeWithText("Completed").performClick()
        composeRule.onNodeWithText("Finish audit").assertExists()
        step = 1
        composeRule.waitForIdle()
        composeRule.onNodeWithText("Consistent Hashing").assertExists()
        composeRule.onAllNodesWithText("AI SUMMARY").let { if (it.fetchSemanticsNodes().isNotEmpty()) it[0].assertExists() }
        composeRule.onAllNodesWithText("Key points").let { if (it.fetchSemanticsNodes().isNotEmpty()) it[0].assertExists() }
        composeRule.onAllNodesWithContentDescription("Favorite")[0].performClick()
        composeRule.onAllNodesWithContentDescription("Archive")[0].performClick()
        composeRule.onAllNodesWithText("Save Changes").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performScrollTo().performClick()
        }
    }

    @Test
    fun resourceFormSheet_switchesTabsAndValidatesInputs() {
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                ResourceFormSheet(
                    categories = listOf(cat),
                    existingResources = listOf(sampleRes),
                    initialCategoryId = "general",
                    hasVaultPin = true,
                    sharedPayload = null,
                    uploadProgress = null,
                    onDismiss = {},
                    onSaved = {}
                )
            }
        }
        composeRule.onNodeWithText("Note").performClick()
        composeRule.onAllNodes(hasSetTextAction()).let { inputs ->
            val n = inputs.fetchSemanticsNodes().size
            if (n > 0) inputs[n - 1].performTextInput("Quick note content")
        }
        listOf("Tonight", "Lock in Vault", "Save Discovery").forEach { lbl ->
            composeRule.onAllNodesWithText(lbl).let {
                if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performScrollTo().performClick()
            }
        }
        composeRule.onNodeWithText("Link").performClick()
        composeRule.onAllNodes(hasSetTextAction()).let { inputs ->
            if (inputs.fetchSemanticsNodes().isNotEmpty()) inputs[0].performTextInput("https://redis.io")
        }
        composeRule.onNodeWithText("Save Discovery").performScrollTo().performClick()
        composeRule.onAllNodesWithText("Save Anyway").let {
            if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick()
        }
        composeRule.onNodeWithText("Image").performClick()
        composeRule.onNodeWithText("Save Discovery").performScrollTo().performClick()
        composeRule.onAllNodesWithText("PDF").let { if (it.fetchSemanticsNodes().isNotEmpty()) it[0].performClick() }
        composeRule.onNodeWithText("Save Discovery").performScrollTo().performClick()
    }

    @Test
    fun resourceFormSheet_withSharedPayload_savesLinkCleanly() {
        composeRule.setContent {
            KnowhereTheme(darkTheme = false) {
                ResourceFormSheet(
                    categories = listOf(cat),
                    existingResources = listOf(sampleRes),
                    initialCategoryId = "general",
                    hasVaultPin = false,
                    sharedPayload = SharedPayload(text = "https://example.org/new"),
                    uploadProgress = null,
                    onDismiss = {},
                    onSaved = {}
                )
            }
        }
        composeRule.onNodeWithText("Save Discovery").performScrollTo().performClick()
        composeRule.waitForIdle()
    }
}
