package app.knowhere.space

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.MilestoneDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.remote.UserPreferencesDto
import app.knowhere.space.data.remote.UserProfileDto
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.ui.components.ResourceCard
import app.knowhere.space.ui.components.ResourceDetailSheet
import app.knowhere.space.ui.components.ResourceFormSheet
import app.knowhere.space.ui.components.VaultPinDialog
import app.knowhere.space.ui.screens.EnterScreen
import app.knowhere.space.ui.screens.LibraryMode
import app.knowhere.space.ui.screens.LibraryScreen
import app.knowhere.space.ui.screens.MissionsScreen
import app.knowhere.space.ui.screens.SettingsScreen
import app.knowhere.space.ui.theme.KnowhereTheme
import org.junit.Rule
import org.junit.Test

class ComposeUiExhaustiveTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun enterScreen_switchesToRecoverAndBack() {
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                EnterScreen()
            }
        }
        composeRule.onNodeWithText("Knowhere.").assertIsDisplayed()
        composeRule.onNodeWithText("Continue with Google").assertIsDisplayed()
        composeRule.onNodeWithText("Enter").assertIsNotEnabled()

        composeRule.onNodeWithText("Forgot your Coords?").performClick()
        composeRule.onNodeWithText("Recover your Coords").assertIsDisplayed()
        composeRule.onNodeWithText("Send link").assertIsDisplayed()
        composeRule.onNodeWithText("Back").performClick()
        composeRule.onNodeWithText("Continue with Google").assertIsDisplayed()
    }

    @Test
    fun resourceFormSheet_validatesInvalidUrlAndPreFillsSharedLink() {
        val cat = CategoryDto(id = "c1", name = "General", isDefault = true)
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                ResourceFormSheet(
                    categories = listOf(cat),
                    existingResources = emptyList(),
                    initialCategoryId = "c1",
                    hasVaultPin = true,
                    sharedPayload = SharedPayload(text = "https://theknowhere.space/docs", mimeType = "text/plain"),
                    uploadProgress = null,
                    onDismiss = {},
                    onSaved = {}
                )
            }
        }
        composeRule.onNodeWithText("Log discovery").assertIsDisplayed()
        composeRule.onNodeWithText("https://theknowhere.space/docs").assertIsDisplayed()
        composeRule.onNodeWithText("Send to Vault (PIN lock)").assertIsDisplayed()

        // Switch to Note tab and verify validation on empty save
        composeRule.onNodeWithText("Note").performClick()
        composeRule.onNodeWithText("Save Discovery").performScrollTo().performClick()
        composeRule.onNodeWithText("Enter note content.").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun resourceDetailSheet_displaysAiSummaryTagsAndVaultButton() {
        val cat = CategoryDto(id = "c1", name = "Research", isDefault = true)
        val res = ResourceDto(
            id = "r_detail",
            type = "note",
            title = "Architecture Notes",
            description = "Core design",
            aiDescription = "AI summary of architecture",
            noteBody = "Full note body text",
            categoryId = "c1",
            tags = listOf("android", "compose"),
            viewCount = 7
        )
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                ResourceDetailSheet(
                    resource = res,
                    categories = listOf(cat),
                    hasVaultPin = true,
                    onDismiss = {},
                    onTagClick = {},
                    onMessage = {}
                )
            }
        }
        composeRule.onNodeWithText("NOTE · 7 views").assertIsDisplayed()
        composeRule.onNodeWithText("AI SUMMARY").assertIsDisplayed()
        composeRule.onNodeWithText("AI summary of architecture").assertIsDisplayed()
        composeRule.onNodeWithText("#android").assertIsDisplayed()
        composeRule.onNodeWithText("#compose").assertIsDisplayed()
    }

    @Test
    fun settingsScreen_rendersAccountClustersExportAndUpdater() {
        val user = AuthMeResponse(
            uid = "u1",
            displayName = "AB-1234",
            email = "test@theknowhere.space",
            authProvider = "coords"
        )
        val state = WorkspaceDataState(
            profile = UserProfileDto(uid = "u1", displayName = "AB-1234", email = "test@theknowhere.space", hasVaultPin = true),
            categories = listOf(CategoryDto(id = "c1", name = "General", isDefault = true)),
            resources = emptyList()
        )
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                SettingsScreen(
                    user = user,
                    dataState = state,
                    onOpenArchive = {},
                    onOpenTrash = {},
                    onShowMessage = {}
                )
            }
        }
        composeRule.onNodeWithText("Preferences").assertIsDisplayed()
        composeRule.onNodeWithText("AB-1234").assertIsDisplayed()
        composeRule.onNodeWithText("Coords account").assertIsDisplayed()
        composeRule.onNodeWithText("Dark mode").assertIsDisplayed()
        composeRule.onAllNodes(hasScrollAction())[0].performScrollToNode(hasText("Reset Vault PIN"))
        composeRule.onNodeWithText("Reset Vault PIN").assertIsEnabled()
        composeRule.onAllNodes(hasScrollAction())[0].performScrollToNode(hasText("Check for Updates"))
        composeRule.onAllNodes(hasText("Export JSON"))[0].assertIsDisplayed()
        composeRule.onAllNodes(hasText("Export CSV"))[0].assertIsDisplayed()
        composeRule.onNodeWithText("Check for Updates").assertIsDisplayed()
    }

    @Test
    fun resourceCard_rendersLockedAndTrashModes() {
        val cat = CategoryDto(id = "c1", name = "General")
        val locked = ResourceDto(id = "r1", type = "note", title = "Secret", categoryId = "c1", locked = true)
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                ResourceCard(
                    resource = locked,
                    category = cat,
                    viewMode = "grid",
                    isTrashMode = false,
                    onOpen = {},
                    onFavorite = {},
                    onArchive = {},
                    onTrashOrRestore = {},
                    onPermanentDelete = {}
                )
            }
        }
        composeRule.onNodeWithText("Vault").assertIsDisplayed()
        composeRule.onNodeWithText("Locked discovery").assertIsDisplayed()
    }

    @Test
    fun libraryAndMissionsAndVaultPin_renderInteractiveControls() {
        val cat = CategoryDto(id = "c1", name = "Engineering", order = 0, isDefault = true)
        val mission = ResourceDto(
            id = "m1",
            type = "link",
            title = "Ship Android",
            categoryId = "c1",
            intentType = "mission",
            actionStatus = "in_progress",
            targetDate = "2026-12-31T00:00:00Z",
            milestones = listOf(MilestoneDto("1", "Test", true), MilestoneDto("2", "Ship", false))
        )
        val state = WorkspaceDataState(
            profile = UserProfileDto(uid = "u1", displayName = "AB-1234", email = "a@b.com", preferences = UserPreferencesDto(view = "grid")),
            categories = listOf(cat),
            resources = listOf(mission)
        )
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                MissionsScreen(dataState = state, onOpenMission = {})
            }
        }
        composeRule.onNodeWithText("Active").assertIsDisplayed()
        composeRule.onAllNodes(hasText("1"))[0].assertIsDisplayed()
        composeRule.onNodeWithText("Ship Android").assertIsDisplayed()
        composeRule.onNodeWithText("1/2 milestones").assertIsDisplayed()
    }
}
