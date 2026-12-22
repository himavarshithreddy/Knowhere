package app.knowhere.space

import app.knowhere.space.data.DefaultDataRepository
import app.knowhere.space.data.remote.*
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.updater.AppUpdateInfo
import app.knowhere.space.updater.UpdateCheckResult
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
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

class ApiModelsComprehensiveTest {

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    @Test
    fun `serializes and deserializes auth, passkey, recovery, and push DTOs`() {
        val health = json.decodeFromString<HealthResponse>("""{"ok":true}""")
        assertTrue(health.ok)

        val err = ApiErrorResponse(error = "Unauthorized")
        assertEquals("Unauthorized", json.decodeFromString<ApiErrorResponse>(json.encodeToString(err)).error)

        val ok = OkResponse(ok = true, created = true, needsEmail = false, coords = "AB-1234", message = "ok")
        assertEquals("AB-1234", json.decodeFromString<OkResponse>(json.encodeToString(ok)).coords)

        val suggestions = CoordsSuggestionsResponse(listOf("AB-1234", "CD-5678"))
        assertEquals(2, json.decodeFromString<CoordsSuggestionsResponse>(json.encodeToString(suggestions)).suggestions.size)

        val sess = SessionRequest("id-tok")
        assertEquals("id-tok", json.decodeFromString<SessionRequest>(json.encodeToString(sess)).idToken)

        val enter = CoordsEnterRequest("AB-1234", "a@b.com", "tok")
        assertEquals("a@b.com", json.decodeFromString<CoordsEnterRequest>(json.encodeToString(enter)).email)

        val recPrep = CoordsRecoverPrepareRequest("a@b.com")
        assertEquals("a@b.com", json.decodeFromString<CoordsRecoverPrepareRequest>(json.encodeToString(recPrep)).email)

        val recComp = CoordsRecoverCompleteRequest("tok", "CD-5678", true)
        assertEquals(true, json.decodeFromString<CoordsRecoverCompleteRequest>(json.encodeToString(recComp)).revokePasskeys)

        val recId = RecoverIdentifyResponse(ok = true, coords = "AB-1234", hasPasskeys = true)
        assertTrue(json.decodeFromString<RecoverIdentifyResponse>(json.encodeToString(recId)).hasPasskeys)

        val linkG = LinkGoogleResponse(ok = true, linkedGoogleEmail = "g@gmail.com", email = "a@b.com")
        assertEquals("g@gmail.com", json.decodeFromString<LinkGoogleResponse>(json.encodeToString(linkG)).linkedGoogleEmail)

        val pkRegOpt = PasskeyRegisterOptionsRequest("AB-1234", "a@b.com")
        assertEquals("AB-1234", json.decodeFromString<PasskeyRegisterOptionsRequest>(json.encodeToString(pkRegOpt)).coords)

        val pkChallenge = PasskeyChallengeResponse("ch1", buildJsonObject { put("challenge", "abc") })
        assertEquals("ch1", json.decodeFromString<PasskeyChallengeResponse>(json.encodeToString(pkChallenge)).challengeId)

        val pkVer = PasskeyVerifyRequest("ch1", buildJsonObject { put("id", "cred1") }, "Pixel")
        assertEquals("Pixel", json.decodeFromString<PasskeyVerifyRequest>(json.encodeToString(pkVer)).deviceName)

        val pkLogOpt = PasskeyLoginOptionsRequest("AB-1234")
        assertEquals("AB-1234", json.decodeFromString<PasskeyLoginOptionsRequest>(json.encodeToString(pkLogOpt)).coords)

        val pkLogRes = PasskeyLoginOptionsResponse(challengeId = "ch2", isNewCoords = false, legacyNoPasskey = false)
        assertEquals("ch2", json.decodeFromString<PasskeyLoginOptionsResponse>(json.encodeToString(pkLogRes)).challengeId)

        val pkItem = PasskeyItemDto("cred1", "Phone", "2026-01-01")
        val pkList = PasskeysListResponse(recoveryEmail = "a@b.com", passkeys = listOf(pkItem))
        assertEquals(1, json.decodeFromString<PasskeysListResponse>(json.encodeToString(pkList)).passkeys.size)

        val addPk = AddPasskeyResponse(ok = true, passkey = pkItem)
        assertNotNull(json.decodeFromString<AddPasskeyResponse>(json.encodeToString(addPk)).passkey)

        val recEmail = RecoveryEmailResponse(ok = true, recoveryEmail = "r@b.com")
        assertEquals("r@b.com", json.decodeFromString<RecoveryEmailResponse>(json.encodeToString(recEmail)).recoveryEmail)
        assertEquals("r@b.com", RecoveryEmailRequest("r@b.com").email)

        val fcm = FcmTokenRequest("fcm-1")
        assertEquals("fcm-1", json.decodeFromString<FcmTokenRequest>(json.encodeToString(fcm)).token)

        val pushTest = PushTestResponse(ok = true, sentCount = 2, failCount = 0, webSent = 1, fcmSent = 1)
        assertEquals(2, json.decodeFromString<PushTestResponse>(json.encodeToString(pushTest)).sentCount)
    }

    @Test
    fun `serializes profile, category, resource, dashboard, and updater models`() = runTest {
        val profile = UserProfileDto(
            uid = "u1",
            displayName = "Alex",
            email = "a@b.com",
            onboardingComplete = true,
            hasVaultPin = true,
            preferences = UserPreferencesDto(density = "compact", view = "list", lastCategoryId = "general")
        )
        assertTrue(json.decodeFromString<UserProfileDto>(json.encodeToString(profile)).hasVaultPin)

        val authMe = AuthMeResponse(uid = "u1", displayName = "Alex", email = "a@b.com", profile = profile)
        assertEquals("google", authMe.authProvider)

        val patch = ProfilePatchRequest(true, UserPreferencesPatch("compact", "list", "general"), "Asia/Kolkata")
        assertEquals("Asia/Kolkata", json.decodeFromString<ProfilePatchRequest>(json.encodeToString(patch)).timezone)

        val cat = CategoryDto("c1", "DSA", "dsa", 0, true)
        assertEquals("DSA", json.decodeFromString<CategoryDto>(json.encodeToString(cat)).name)
        assertEquals("DSA", CreateCategoryRequest("DSA").name)
        assertEquals(1, ReorderCategoriesRequest(listOf("c1")).order.size)
        assertEquals("general", DeleteCategoryRequest("general").destinationId)

        val meta = ExtractedMetadataDto(title = "Redis", siteName = "Redis", tags = listOf("cache"))
        val res = ResourceDto(
            id = "r1",
            type = "link",
            title = "Redis",
            metadata = meta,
            milestones = listOf(MilestoneDto("m1", "Step 1", true)),
            tags = listOf("redis")
        )
        val decodedRes = json.decodeFromString<ResourceDto>(json.encodeToString(res))
        assertEquals(1, decodedRes.milestones.size)
        assertFalse(decodedRes.locked)

        val createRes = CreateResourceRequest(type = "note", title = "T", categoryId = "general", noteBody = "Body")
        assertEquals("note", createRes.type)
        assertEquals("open", RecordViewRequest().type)
        assertEquals(1, RecordViewResponse(viewCount = 1).viewCount)
        assertEquals("redis", TrackSearchRequest("redis", 3).query)
        assertEquals(1, RelatedResourcesResponse(listOf(res)).related.size)
        assertEquals(1, InterestsResponseDto(listOf(InterestClusterDto("redis", 2, true))).interests.size)
        assertEquals("1234", VaultPinRequest("1234").pin)
        assertEquals("csv", ExportResponseDto("csv", "a,b").format)

        val dash = DashboardResponseDto(
            transmissions = listOf(TransmissionDto(res, "Matched")),
            activeMissions = listOf(res),
            weeklyRecap = WeeklyRecapDto(newSavesThisWeek = 2),
            intelligence = IntelligenceDto(summary = "Good", keyMetrics = listOf(KeyMetricDto("Rate", "80%", "+5%")))
        )
        assertEquals("Good", json.decodeFromString<DashboardResponseDto>(json.encodeToString(dash)).intelligence?.summary)

        val updateInfo = AppUpdateInfo(10, "1.0.10", "https://theknowhere.space/app.apk", "Notes")
        assertEquals(10, json.decodeFromString<AppUpdateInfo>(json.encodeToString(updateInfo)).versionCode)
        val avail: UpdateCheckResult = UpdateCheckResult.Available(updateInfo)
        val upToDate: UpdateCheckResult = UpdateCheckResult.UpToDate
        assertTrue(avail is UpdateCheckResult.Available)
        assertTrue(upToDate is UpdateCheckResult.UpToDate)
        assertEquals("err", UpdateCheckResult.Error("err").message)

        val state = WorkspaceDataState()
        assertNull(state.profile)
        assertTrue(state.categories.isEmpty())

        assertEquals(listOf("Android"), DefaultDataRepository().data.first())
    }
}
