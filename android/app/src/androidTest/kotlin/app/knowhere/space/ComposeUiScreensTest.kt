package app.knowhere.space

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.MilestoneDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.remote.UserPreferencesDto
import app.knowhere.space.data.remote.UserProfileDto
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.ui.components.ResourceCard
import app.knowhere.space.ui.components.VaultPinDialog
import app.knowhere.space.ui.screens.LibraryMode
import app.knowhere.space.ui.screens.LibraryScreen
import app.knowhere.space.ui.screens.MissionsScreen
import app.knowhere.space.ui.theme.KnowhereTheme
import org.junit.Rule
import org.junit.Test

class ComposeUiScreensTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun resourceCard_rendersNormalAndLockedVaultStates() {
        val cat = CategoryDto(id = "c1", name = "Engineering")
        val unlocked = ResourceDto(
            id = "r1",
            type = "link",
            title = "Jetpack Compose Guide",
            description = "Official docs",
            categoryId = "c1"
        )
        val locked = unlocked.copy(id = "r2", locked = true, title = "Secret Key")

        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                androidx.compose.foundation.layout.Column {
                    ResourceCard(
                        resource = unlocked,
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
        }

        composeRule.onNodeWithText("Jetpack Compose Guide").assertIsDisplayed()
        composeRule.onNodeWithText("Vault").assertIsDisplayed()
        composeRule.onNodeWithText("Locked discovery").assertIsDisplayed()
    }

    @Test
    fun libraryScreen_switchesClustersAndFiltersSearch() {
        val cat = CategoryDto(id = "c1", name = "Android", order = 0, isDefault = true)
        val res1 = ResourceDto(id = "r1", type = "link", title = "Kotlin Coroutines", categoryId = "c1", createdAt = "2026-12-20T10:00:00Z")
        val res2 = ResourceDto(id = "r2", type = "note", title = "Grocery List", categoryId = "c1", createdAt = "2026-12-20T09:00:00Z")
        val state = WorkspaceDataState(
            profile = UserProfileDto(uid = "u1", displayName = "AB-1234", email = "a@b.com", preferences = UserPreferencesDto(view = "grid")),
            categories = listOf(cat),
            resources = listOf(res1, res2)
        )

        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                LibraryScreen(
                    mode = LibraryMode.LIBRARY,
                    dataState = state,
                    onOpenResource = {},
                    onShowUndoTrash = {},
                    onShowMessage = {}
                )
            }
        }

        composeRule.onNodeWithText("Discoveries").assertIsDisplayed()
        composeRule.onNodeWithText("Android").assertIsDisplayed()
        composeRule.onNodeWithText("All discoveries").performClick()
        composeRule.onNodeWithText("Kotlin Coroutines").assertIsDisplayed()
        composeRule.onNodeWithText("Grocery List").assertIsDisplayed()

        composeRule.onNodeWithText("Search links, notes, and transcripts...").performTextInput("Kotlin")
        composeRule.onNodeWithText("Kotlin Coroutines").assertIsDisplayed()
    }

    @Test
    fun missionsScreen_displaysTabsAndMilestones() {
        val mission = ResourceDto(
            id = "m1",
            type = "link",
            title = "Launch Knowhere Android",
            categoryId = "c1",
            intentType = "mission",
            actionStatus = "in_progress",
            targetDate = "2026-12-31T00:00:00Z",
            milestones = listOf(
                MilestoneDto("1", "Build UI", true),
                MilestoneDto("2", "Run tests", false)
            )
        )
        val state = WorkspaceDataState(resources = listOf(mission))

        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                MissionsScreen(dataState = state, onOpenMission = {})
            }
        }

        composeRule.onNodeWithText("Missions").assertIsDisplayed()
        composeRule.onNodeWithText("Active").assertIsDisplayed()
        composeRule.onAllNodes(androidx.compose.ui.test.hasText("1"))[0].assertIsDisplayed()
        composeRule.onNodeWithText("Launch Knowhere Android").assertIsDisplayed()
        composeRule.onNodeWithText("1/2 milestones").assertIsDisplayed()
        composeRule.onNodeWithText("Due 2026-12-31").assertIsDisplayed()
    }

    @Test
    fun vaultPinDialog_rendersSetupPromptAndButtons() {
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                VaultPinDialog(
                    isSetup = true,
                    onDismiss = {},
                    onSuccess = {}
                )
            }
        }

        composeRule.onNodeWithText("Set Vault PIN").assertIsDisplayed()
        composeRule.onNodeWithText("Save PIN").assertIsDisplayed()
        composeRule.onNodeWithText("Cancel").assertIsDisplayed()
    }
}
