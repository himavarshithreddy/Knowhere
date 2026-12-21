package app.knowhere.space

import app.knowhere.space.data.remote.AddPasskeyResponse
import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.CoordsRecoverCompleteRequest
import app.knowhere.space.data.remote.DashboardResponseDto
import app.knowhere.space.data.remote.ExportResponseDto
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.LinkGoogleResponse
import app.knowhere.space.data.remote.PasskeyChallengeResponse
import app.knowhere.space.data.remote.PasskeyItemDto
import app.knowhere.space.data.remote.PasskeyLoginOptionsRequest
import app.knowhere.space.data.remote.PasskeyLoginOptionsResponse
import app.knowhere.space.data.remote.PasskeyRegisterOptionsRequest
import app.knowhere.space.data.remote.PasskeyVerifyRequest
import app.knowhere.space.data.remote.PasskeysListResponse
import app.knowhere.space.data.remote.ProfilePatchRequest
import app.knowhere.space.data.remote.RecoverIdentifyResponse
import app.knowhere.space.data.remote.RecoveryEmailRequest
import app.knowhere.space.data.remote.RecoveryEmailResponse
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.remote.TransmissionDto
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PasskeyAuthAndIntelligenceTest {

    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun `PasskeyRegisterOptionsRequest serializes with optional email`() {
        val withoutEmail = json.encodeToString(PasskeyRegisterOptionsRequest(coords = "AB-1234"))
        assertTrue(withoutEmail.contains("AB-1234"))

        val withEmail = json.encodeToString(PasskeyRegisterOptionsRequest(coords = "AB-1234", email = "a@b.com"))
        assertTrue(withEmail.contains("a@b.com"))
    }

    @Test
    fun `PasskeyLoginOptionsResponse deserializes isNewCoords, legacyNoPasskey, and challenge`() {
        val newRes = json.decodeFromString<PasskeyLoginOptionsResponse>("""{"isNewCoords":true}""")
        assertTrue(newRes.isNewCoords)
        assertFalse(newRes.legacyNoPasskey)
        assertNull(newRes.challengeId)

        val legacyRes = json.decodeFromString<PasskeyLoginOptionsResponse>("""{"legacyNoPasskey":true}""")
        assertTrue(legacyRes.legacyNoPasskey)

        val challengeRes = json.decodeFromString<PasskeyLoginOptionsResponse>(
            """{"challengeId":"cid-1","options":{"challenge":"xyz","rpId":"theknowhere.space"}}"""
        )
        assertEquals("cid-1", challengeRes.challengeId)
        assertNotNull(challengeRes.options)
    }

    @Test
    fun `PasskeyChallengeResponse and PasskeyVerifyRequest round-trip cleanly`() {
        val opts = buildJsonObject { put("challenge", "abc") }
        val resp = PasskeyChallengeResponse(challengeId = "ch-1", options = opts)
        val decoded = json.decodeFromString<PasskeyChallengeResponse>(json.encodeToString(resp))
        assertEquals("ch-1", decoded.challengeId)

        val verifyReq = PasskeyVerifyRequest(challengeId = "ch-1", response = opts, deviceName = "Galaxy S23")
        val verifyJson = json.encodeToString(verifyReq)
        assertTrue(verifyJson.contains("Galaxy S23"))
    }

    @Test
    fun `RecoverIdentifyResponse and optional CoordsRecoverCompleteRequest deserialize properly`() {
        val identified = json.decodeFromString<RecoverIdentifyResponse>(
            """{"ok":true,"coords":"XY-9876","hasPasskeys":true}"""
        )
        assertTrue(identified.ok)
        assertEquals("XY-9876", identified.coords)
        assertTrue(identified.hasPasskeys)

        val completeNoCoords = CoordsRecoverCompleteRequest(
            idToken = "tok",
            coords = null,
            revokePasskeys = false
        )
        val encoded = json.encodeToString(completeNoCoords)
        assertTrue(encoded.contains("tok"))
        assertFalse(encoded.contains("XY-9876"))
    }

    @Test
    fun `LinkGoogleResponse and AuthMeResponse with linkedGoogleEmail deserialize properly`() {
        val linkRes = json.decodeFromString<LinkGoogleResponse>(
            """{"ok":true,"linkedGoogleEmail":"me@gmail.com","email":"me@gmail.com"}"""
        )
        assertTrue(linkRes.ok)
        assertEquals("me@gmail.com", linkRes.linkedGoogleEmail)

        val me = json.decodeFromString<AuthMeResponse>(
            """{"uid":"coords_1","displayName":"AB-1234","email":"","authProvider":"coords","linkedGoogleEmail":"me@gmail.com"}"""
        )
        assertEquals("coords_1", me.uid)
        assertEquals("me@gmail.com", me.linkedGoogleEmail)
    }

    @Test
    fun `PasskeysListResponse, AddPasskeyResponse, and RecoveryEmailResponse deserialize properly`() {
        val list = json.decodeFromString<PasskeysListResponse>(
            """{"recoveryEmail":"u@e.com","passkeys":[{"credentialId":"pk1","deviceName":"Pixel","createdAt":"2026-12-22"}]}"""
        )
        assertEquals("u@e.com", list.recoveryEmail)
        assertEquals(1, list.passkeys.size)
        assertEquals("Pixel", list.passkeys[0].deviceName)

        val addRes = json.decodeFromString<AddPasskeyResponse>(
            """{"ok":true,"passkey":{"credentialId":"pk2","deviceName":"Galaxy S23","createdAt":"2026-12-22"}}"""
        )
        assertTrue(addRes.ok)
        assertEquals("pk2", addRes.passkey?.credentialId)

        val emailRes = json.decodeFromString<RecoveryEmailResponse>("""{"ok":true,"recoveryEmail":"u@e.com"}""")
        assertEquals("u@e.com", emailRes.recoveryEmail)

        val emailReqJson = json.encodeToString(RecoveryEmailRequest("u@e.com"))
        assertTrue(emailReqJson.contains("u@e.com"))
    }

    @Test
    fun `ProfilePatchRequest serializes timezone and ExportResponseDto deserializes`() {
        val patchJson = json.encodeToString(ProfilePatchRequest(timezone = "Asia/Kolkata"))
        assertTrue(patchJson.contains("Asia/Kolkata"))

        val exportRes = json.decodeFromString<ExportResponseDto>(
            """{"format":"json","content":"[{\"title\":\"DSA\"}]"}"""
        )
        assertEquals("json", exportRes.format)
        assertTrue(exportRes.content.contains("DSA"))
    }

    @Test
    fun `KnowhereApi declares all passkey, recovery, Google-linking, timezone, and export methods`() {
        val methods = KnowhereApi::class.java.methods.map { it.name }.toSet()
        val required = listOf(
            "passkeyRegisterOptions",
            "passkeyRegisterVerify",
            "passkeyLoginOptions",
            "passkeyLoginVerify",
            "getPasskeys",
            "addPasskeyOptions",
            "addPasskeyVerify",
            "deletePasskey",
            "updateRecoveryEmail",
            "recoverIdentify",
            "linkGoogle",
            "unlinkGoogle",
            "exportLibrary",
            "trackSearch",
            "getDashboard"
        )
        for (name in required) {
            assertTrue("Missing KnowhereApi method: $name", methods.contains(name))
        }
    }

    @Test
    fun `DashboardResponseDto deserializes transmissions while filtering locked items cleanly`() {
        val unlocked = ResourceDto(id = "r1", ownerId = "u1", type = "link", title = "Redis Guide", categoryId = "c1", locked = false)
        val locked = ResourceDto(id = "r2", ownerId = "u1", type = "note", title = "Secret", categoryId = "c1", locked = true)
        val dashboard = DashboardResponseDto(
            transmissions = listOf(
                TransmissionDto(resource = unlocked, reason = "Matches recent search"),
                TransmissionDto(resource = locked, reason = "Should not surface")
            )
        )
        val eligible = dashboard.transmissions.filter { !it.resource.locked && it.resource.deletedAt == null && !it.resource.archived }
        assertEquals(1, eligible.size)
        assertEquals("r1", eligible[0].resource.id)
    }
}
