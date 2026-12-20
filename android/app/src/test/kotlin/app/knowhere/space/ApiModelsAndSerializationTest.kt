package app.knowhere.space

import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.DashboardResponseDto
import app.knowhere.space.data.remote.OkResponse
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.ui.components.resourceDisplayTitle
import app.knowhere.space.updater.AppUpdateInfo
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiModelsAndSerializationTest {

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        coerceInputValues = true
    }

    @Test
    fun `resourceDto decodes full server payload and ignores unknown keys`() {
        val raw = """
            {
              "id": "res_1",
              "ownerId": "uid_1",
              "type": "link",
              "title": "",
              "description": "Saved for research",
              "categoryId": "cat_1",
              "url": "https://example.com/article",
              "metadata": {
                "title": "Example Article",
                "siteName": "Example"
              },
              "favorite": true,
              "locked": true,
              "intentType": "mission",
              "actionStatus": "in_progress",
              "milestones": [
                { "id": "m1", "text": "Read intro", "completed": true }
              ],
              "tags": ["kotlin", "android"],
              "unknownFutureField": 123
            }
        """.trimIndent()

        val dto = json.decodeFromString<ResourceDto>(raw)
        assertEquals("res_1", dto.id)
        assertEquals("link", dto.type)
        assertTrue(dto.favorite)
        assertTrue(dto.locked)
        assertEquals("mission", dto.intentType)
        assertEquals(1, dto.milestones.size)
        assertEquals("Example Article", resourceDisplayTitle(dto))
    }

    @Test
    fun `dashboardResponseDto decodes intelligence, transmissions, and missions`() {
        val raw = """
            {
              "transmissions": [
                {
                  "reason": "unopened_90d",
                  "resource": { "id": "r1", "type": "note", "title": "Old Idea", "categoryId": "c1" }
                }
              ],
              "activeMissions": [
                { "id": "m1", "type": "link", "title": "Ship Android", "categoryId": "c1", "intentType": "mission", "actionStatus": "in_progress" }
              ],
              "brokenPromises": [],
              "opportunities": [],
              "intelligence": {
                "summary": "You saved 3 Android resources this week.",
                "keyMetrics": [{ "label": "Activation", "value": "64%" }],
                "actionableAdvice": ["Finish your active mission"]
              }
            }
        """.trimIndent()

        val dash = json.decodeFromString<DashboardResponseDto>(raw)
        assertEquals(1, dash.transmissions.size)
        assertEquals("unopened_90d", dash.transmissions.first().reason)
        assertEquals(1, dash.activeMissions.size)
        assertEquals("64%", dash.intelligence?.keyMetrics?.first()?.value)
    }

    @Test
    fun `authMeResponse and appUpdateInfo decode cleanly`() {
        val meRaw = """
            {
              "uid": "coords_123",
              "displayName": "AB-1234",
              "email": "user@example.com",
              "authProvider": "coords",
              "profile": {
                "uid": "coords_123",
                "displayName": "AB-1234",
                "email": "user@example.com",
                "onboardingComplete": true,
                "hasVaultPin": true,
                "preferences": { "density": "comfortable", "view": "list" }
              }
            }
        """.trimIndent()
        val me = json.decodeFromString<AuthMeResponse>(meRaw)
        assertEquals("coords", me.authProvider)
        assertTrue(me.profile?.hasVaultPin == true)
        assertEquals("list", me.profile?.preferences?.view)

        val update = json.decodeFromString<AppUpdateInfo>(
            """{"versionCode":2,"versionName":"1.1","apkUrl":"https://theknowhere.space/app.apk"}"""
        )
        assertEquals(2, update.versionCode)
        assertFalse(json.decodeFromString<OkResponse>("""{"ok":false,"needsEmail":true}""").ok)
    }
}
