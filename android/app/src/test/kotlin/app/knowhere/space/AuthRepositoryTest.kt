package app.knowhere.space

import android.app.Activity
import android.app.Application
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.CoordsSuggestionsResponse
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.OkResponse
import app.knowhere.space.data.remote.PasskeyItemDto
import app.knowhere.space.data.remote.PasskeyLoginOptionsResponse
import app.knowhere.space.data.remote.PasskeysListResponse
import app.knowhere.space.data.remote.PersistentCookieJar
import app.knowhere.space.data.remote.RecoveryEmailResponse
import app.knowhere.space.data.repository.AuthRepository
import app.knowhere.space.data.repository.AuthState
import app.knowhere.space.data.repository.CoordsEnterOutcome
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.messaging.FirebaseMessaging
import io.mockk.coEvery
import io.mockk.every
import io.mockk.mockk
import io.mockk.mockkStatic
import io.mockk.unmockkAll
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import retrofit2.HttpException
import retrofit2.Response

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [35])
class AuthRepositoryTest {

    private lateinit var ctx: Context
    private lateinit var api: KnowhereApi
    private lateinit var cookieJar: PersistentCookieJar
    private lateinit var repo: AuthRepository
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val me = AuthMeResponse(uid = "coords_1", displayName = "AB-1234", email = "a@b.com", authProvider = "coords")

    @Before
    fun setup() {
        ctx = ApplicationProvider.getApplicationContext()
        ctx.getSharedPreferences("knowhere_auth_prefs", Context.MODE_PRIVATE).edit().clear().commit()
        api = mockk(relaxed = true)
        cookieJar = PersistentCookieJar(ctx)
        repo = AuthRepository(ctx, api, cookieJar, json)
    }

    @After
    fun tearDown() {
        unmockkAll()
    }

    @Test
    fun checkSession_updatesAuthStateOnSuccessAndFailure() = runTest {
        coEvery { api.getMe() } returns me
        repo.checkSession()
        assertTrue(repo.authState.value is AuthState.Authenticated)

        coEvery { api.getMe() } throws RuntimeException("Unauthorized")
        repo.checkSession()
        assertTrue(repo.authState.value is AuthState.Unauthenticated)
    }

    @Test
    fun coordsEnter_handlesNewLegacyAndErrorPaths() = runTest {
        val activity = mockk<Activity>(relaxed = true)

        coEvery { api.getCoordsSuggestions(4) } returns CoordsSuggestionsResponse(listOf("AB-1234"))
        assertEquals(listOf("AB-1234"), repo.getCoordsSuggestions(4).getOrThrow())

        // New coords via passkeyLoginOptions
        coEvery { api.passkeyLoginOptions(any()) } returns PasskeyLoginOptionsResponse(isNewCoords = true)
        assertEquals(CoordsEnterOutcome.NeedsEmail, repo.enterWithCoords(activity, "AB-1234", null).getOrThrow())

        // Legacy no passkey -> existing space
        coEvery { api.passkeyLoginOptions(any()) } returns PasskeyLoginOptionsResponse(legacyNoPasskey = true)
        coEvery { api.enterWithCoords(any()) } returns OkResponse(ok = true, created = false)
        coEvery { api.getMe() } returns me
        val legacyOk = repo.enterWithCoords(activity, "AB-1234", null).getOrThrow()
        assertEquals(CoordsEnterOutcome.Success(false), legacyOk)

        // Legacy no passkey -> needsEmail
        coEvery { api.enterWithCoords(any()) } returns OkResponse(needsEmail = true)
        assertEquals(CoordsEnterOutcome.NeedsEmail, repo.enterWithCoords(activity, "XY-9999", null).getOrThrow())

        // Legacy enterWithCoords(coords, null)
        coEvery { api.enterWithCoords(any()) } returns OkResponse(ok = true, created = true)
        assertEquals(CoordsEnterOutcome.Success(true), repo.enterWithCoords("XY-9999", null).getOrThrow())

        // HTTP error parsing
        val httpEx = HttpException(Response.error<Any>(400, """{"error":"Bad coords"}""".toResponseBody("application/json".toMediaType())))
        coEvery { api.getPasskeys() } throws httpEx
        val err = repo.getPasskeys().exceptionOrNull()
        assertEquals("Bad coords", err?.message)
    }

    @Test
    fun passkeyManagement_nudges_and_googleUnlink_work() = runTest {
        coEvery { api.getPasskeys() } returns PasskeysListResponse(
            passkeys = listOf(PasskeyItemDto("pk1", "Pixel", "2026-01-01T00:00:00Z")),
            recoveryEmail = "a@b.com"
        )
        assertEquals(1, repo.getPasskeys().getOrThrow().passkeys.size)

        coEvery { api.deletePasskey("pk1") } returns OkResponse(true)
        assertTrue(repo.deletePasskey("pk1").isSuccess)

        coEvery { api.updateRecoveryEmail(any()) } returns RecoveryEmailResponse(ok = true, recoveryEmail = "new@b.com")
        coEvery { api.getMe() } returns me.copy(email = "new@b.com")
        assertEquals("new@b.com", repo.updateRecoveryEmail(" NEW@b.com ").getOrThrow())

        coEvery { api.unlinkGoogle() } returns OkResponse(true)
        assertTrue(repo.unlinkGoogleAccount().isSuccess)

        // Nudge preferences logic
        assertTrue(repo.shouldPromptDevicePasskey("u_new"))
        assertFalse(repo.shouldPromptDevicePasskey("u_new")) // dismissed within 7 days

        assertTrue(repo.shouldNudgeRecoveryEmail("u_new"))
        assertFalse(repo.shouldNudgeRecoveryEmail("u_new")) // nudged within 15 days
        repo.neverNudgeRecoveryEmail("u_new")
        assertFalse(repo.shouldNudgeRecoveryEmail("u_new"))
    }

    @Test
    fun recoveryHelpers_and_logout_clearState() = runTest {
        mockkStatic(FirebaseAuth::class)
        mockkStatic(FirebaseMessaging::class)
        val fbAuth = mockk<FirebaseAuth>(relaxed = true)
        every { FirebaseAuth.getInstance() } returns fbAuth
        every { fbAuth.isSignInWithEmailLink("https://theknowhere.space/recover?mode=beacon") } returns true
        every { fbAuth.currentUser } returns null
        val sendTask = mockk<com.google.android.gms.tasks.Task<Void>>(relaxed = true)
        every { sendTask.addOnSuccessListener(any()) } answers {
            firstArg<com.google.android.gms.tasks.OnSuccessListener<Void>>().onSuccess(null)
            sendTask
        }
        every { sendTask.addOnFailureListener(any()) } returns sendTask
        every { fbAuth.sendSignInLinkToEmail(any(), any()) } returns sendTask
        every { FirebaseMessaging.getInstance() } throws IllegalStateException("No FirebaseApp")

        coEvery { api.recoverPrepare(any()) } returns OkResponse(ok = true, message = "Sent!")
        assertEquals("Sent!", repo.requestCoordsRecovery("a@b.com").getOrThrow())
        assertEquals("a@b.com", repo.storedRecoveryEmail())
        assertTrue(repo.isRecoveryLink("https://theknowhere.space/recover?mode=beacon"))

        assertTrue(repo.completeCoordsRecovery("AB-1234", revokePasskeys = true).isFailure)

        coEvery { api.logout() } returns OkResponse(true)
        repo.logout()
        assertTrue(repo.authState.value is AuthState.Unauthenticated)
    }
}
