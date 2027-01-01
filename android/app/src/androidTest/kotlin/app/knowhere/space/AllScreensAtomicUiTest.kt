package app.knowhere.space

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.MilestoneDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.ui.components.MissionDetailSheet
import app.knowhere.space.ui.components.ResourceFormSheet
import app.knowhere.space.ui.components.VaultPinDialog
import app.knowhere.space.ui.screens.DashboardScreen
import app.knowhere.space.ui.screens.LibraryMode
import app.knowhere.space.ui.screens.LibraryScreen
import app.knowhere.space.ui.screens.RecoverScreen
import app.knowhere.space.ui.theme.KnowhereTheme
import org.junit.Rule
import org.junit.Test

class AllScreensAtomicUiTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun recoverScreen_defaultStateDisplaysInstructionsAndBack() {
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                RecoverScreen(recoveryLink = null, onBackToEnter = {})
            }
        }
        composeRule.onNodeWithText("ACCOUNT RECOVERY").assertIsDisplayed()
        composeRule.onNodeWithText("Confirm your Coords.").assertIsDisplayed()
        composeRule.onNodeWithText("Back to Enter").assertIsDisplayed()
    }

    @Test
    fun dashboardScreen_rendersHeaderAndRefresh() {
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                DashboardScreen(onOpenResource = {}, onTagClick = {}, onShowMessage = {})
            }
        }
        composeRule.onNodeWithText("MEMORY SYSTEM").assertIsDisplayed()
        composeRule.onNodeWithText("Dashboard").assertIsDisplayed()
    }

    @Test
    fun missionDetailSheet_rendersStatusChipsAndMilestones() {
        val mission = ResourceDto(
            id = "m_detail",
            type = "link",
            title = "Build Native Android",
            categoryId = "c1",
            intentType = "mission",
            actionStatus = "in_progress",
            milestones = listOf(MilestoneDto("1", "Write tests", false))
        )
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                MissionDetailSheet(resource = mission, onDismiss = {}, onMessage = {})
            }
        }
        composeRule.onNodeWithText("MISSION CONTROL").assertIsDisplayed()
        composeRule.onNodeWithText("Planned").assertIsDisplayed()
        composeRule.onNodeWithText("Active").assertIsDisplayed()
        composeRule.onNodeWithText("Completed").assertIsDisplayed()
        composeRule.onNodeWithText("Write tests").assertIsDisplayed()
    }

    @Test
    fun resourceFormSheet_validatesMissingImageFileAndDuplicateUrl() {
        val cat = CategoryDto(id = "c1", name = "General", isDefault = true)
        val existing = ResourceDto(id = "e1", type = "link", title = "Existing", categoryId = "c1", url = "https://dup.com")
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                ResourceFormSheet(
                    categories = listOf(cat),
                    existingResources = listOf(existing),
                    initialCategoryId = "c1",
                    hasVaultPin = false,
                    sharedPayload = SharedPayload(text = "https://dup.com", mimeType = "text/plain"),
                    uploadProgress = null,
                    onDismiss = {},
                    onSaved = {}
                )
            }
        }
        composeRule.onNodeWithText("Save Discovery").performScrollTo().performClick()
        composeRule.onNodeWithText("Duplicate URL").assertIsDisplayed()
        composeRule.onNodeWithText("Cancel").performClick()

        composeRule.onNodeWithText("Image").performClick()
        composeRule.onNodeWithText("Save Discovery").performScrollTo().performClick()
        composeRule.onNodeWithText("Select a file to upload.").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun libraryScreen_trashModeDisplaysEmptyTrashButton() {
        val trashed = ResourceDto(
            id = "t1",
            type = "note",
            title = "Old Note",
            categoryId = "c1",
            deletedAt = "2026-12-20T00:00:00Z"
        )
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                LibraryScreen(
                    mode = LibraryMode.TRASH,
                    dataState = WorkspaceDataState(resources = listOf(trashed)),
                    onOpenResource = {},
                    onShowUndoTrash = {},
                    onShowMessage = {}
                )
            }
        }
        composeRule.onNodeWithText("Trash").assertIsDisplayed()
        composeRule.onNodeWithText(" Empty").assertIsDisplayed()
        composeRule.onNodeWithText("Old Note").assertIsDisplayed()
    }

    @Test
    fun vaultPinDialog_verifyButtonDisabledUntilFourDigits() {
        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                VaultPinDialog(isSetup = false, onDismiss = {}, onSuccess = {})
            }
        }
        composeRule.onNodeWithText("Verify").assertIsNotEnabled()
    }
}
