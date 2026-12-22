package app.knowhere.space

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialResponse
import androidx.credentials.PublicKeyCredential
import androidx.test.core.app.ApplicationProvider
import androidx.work.WorkManager
import app.knowhere.space.data.local.OfflineDatabase
import app.knowhere.space.data.remote.AddPasskeyResponse
import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.CoordsSuggestionsResponse
import app.knowhere.space.data.remote.CreateResourceRequest
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.OkResponse
import app.knowhere.space.data.remote.PasskeyChallengeResponse
import app.knowhere.space.data.remote.PasskeyItemDto
import app.knowhere.space.data.remote.PasskeyLoginOptionsResponse
import app.knowhere.space.data.remote.PersistentCookieJar
import app.knowhere.space.data.remote.RecoverIdentifyResponse
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.repository.AuthRepository
import app.knowhere.space.data.repository.AuthState
import app.knowhere.space.data.repository.CoordsEnterOutcome
import app.knowhere.space.data.repository.DataRepository
import app.knowhere.space.ui.theme.KnowhereTheme
import app.knowhere.space.worker.SyncWorker
import com.google.android.gms.tasks.OnSuccessListener
import com.google.android.gms.tasks.Task
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.auth.AuthResult
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GetTokenResult
import io.mockk.coEvery
import io.mockk.every
import io.mockk.mockk
import io.mockk.mockkObject
import io.mockk.mockkStatic
import io.mockk.unmockkAll
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows
import org.robolectric.annotation.Config
import org.robolectric.util.ReflectionHelpers

@RunWith(RobolectricTestRunner::class)
@Config(application = Application::class, sdk = [35])
class ActivitiesNavigationAndAuthDeepTest {

    @get:Rule
    val composeRule = createComposeRule()

    private lateinit var ctx: Context
    private lateinit var app: KnowhereApp
    private lateinit var mockApi: KnowhereApi
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val me = AuthMeResponse(uid = "coords_1", displayName = "AB-1234", email = "a@b.com", authProvider = "coords")

    @Before
    fun setup() {
        ctx = ApplicationProvider.getApplicationContext()
        ctx.getSharedPreferences("knowhere_auth_prefs", Context.MODE_PRIVATE).edit().clear().commit()
        app = KnowhereApp()
        mockApi = mockk(relaxed = true)
        // Do NOT call app.onCreate() — it initializes real NetworkModule which makes live
        // network calls to https://theknowhere.space/api/. Set up fields manually instead.
        ReflectionHelpers.setField(app, "networkModule", mockk<app.knowhere.space.data.remote.NetworkModule>(relaxed = true).also {
            every { it.api } returns mockApi
            every { it.json } returns json
        })
        ReflectionHelpers.setField(app, "authRepository", AuthRepository(ctx, mockApi, PersistentCookieJar(ctx), json))
        ReflectionHelpers.setField(app, "dataRepository", DataRepository(ctx, mockApi, OfflineDatabase(ctx, json).apply { clearAll() }, json))
        ReflectionHelpers.setField(app, "themePreferences", mockk<app.knowhere.space.data.local.ThemePreferences>(relaxed = true))
        ReflectionHelpers.setField(app, "offlineDatabase", OfflineDatabase(ctx, json).apply { clearAll() })
        ReflectionHelpers.setField(app, "updateManager", mockk<app.knowhere.space.updater.UpdateManager>(relaxed = true))
        ReflectionHelpers.setStaticField(KnowhereApp::class.java, "instance", app)
    }

    @After
    fun tearDown() {
        unmockkAll()
        try {
            WorkManager.getInstance(ctx).cancelAllWork()
        } catch (e: Exception) {
            // WorkManager may not be initialized in all tests
        }
    }

    private fun <T> syncTask(result: T): Task<T> {
        val task = mockk<Task<T>>(relaxed = true)
        every { task.addOnSuccessListener(any()) } answers {
            firstArg<OnSuccessListener<T>>().onSuccess(result)
            task
        }
        every { task.addOnFailureListener(any()) } returns task
        return task
    }

    @Test
    fun authRepository_passkeys_google_and_recoveryComplete_succeed() = runTest {
        mockkObject(CredentialManager.Companion)
        mockkStatic(FirebaseAuth::class)
        mockkObject(GoogleIdTokenCredential.Companion)

        val credMgr = mockk<CredentialManager>(relaxed = true)
        every { CredentialManager.create(any()) } returns credMgr

        val fbAuth = mockk<FirebaseAuth>(relaxed = true)
        val fbUser = mockk<FirebaseUser>(relaxed = true)
        val tokenRes = mockk<GetTokenResult>(relaxed = true)
        val authRes = mockk<AuthResult>(relaxed = true)
        every { FirebaseAuth.getInstance() } returns fbAuth
        every { fbAuth.currentUser } returns fbUser
        every { authRes.user } returns fbUser
        every { tokenRes.token } returns "fb-id-token"
        every { fbUser.getIdToken(false) } returns syncTask(tokenRes)
        every { fbAuth.signInWithCredential(any()) } returns syncTask(authRes)
        every { fbAuth.signInWithEmailLink(any(), any()) } returns syncTask(authRes)
        every { fbAuth.createUserWithEmailAndPassword(any(), any()) } returns syncTask(authRes)

        val googleCred = CustomCredential(GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL, Bundle())
        val parsedGoogle = mockk<GoogleIdTokenCredential>(relaxed = true)
        every { parsedGoogle.idToken } returns "google-id-token"
        every { GoogleIdTokenCredential.createFrom(any()) } returns parsedGoogle

        val authRepo = AuthRepository(ctx, mockApi, PersistentCookieJar(ctx), json)
        val activity = mockk<Activity>(relaxed = true)
        coEvery { mockApi.getMe() } returns me

        // Google sign-in & linkGoogle
        coEvery { credMgr.getCredential(context = any(), request = any()) } returns GetCredentialResponse(googleCred)
        assertTrue(authRepo.signInWithGoogle(activity).isSuccess)
        assertTrue(authRepo.linkGoogleAccount(activity).isSuccess)

        // Passkey register & add & sign-in
        val opts = buildJsonObject {
            put("challenge", "dGVzdC1jaGFsbGVuZ2U")
            putJsonObject("rp") { put("id", "theknowhere.space"); put("name", "Knowhere") }
            putJsonObject("user") { put("id", "dXNlcjE"); put("name", "AB-1234"); put("displayName", "AB-1234") }
            putJsonArray("pubKeyCredParams") { addJsonObject { put("type", "public-key"); put("alg", -7) } }
        }
        coEvery { mockApi.passkeyRegisterOptions(any()) } returns PasskeyChallengeResponse("ch1", opts)
        coEvery { mockApi.passkeyRegisterVerify(any()) } returns OkResponse(ok = true, created = true)
        coEvery { credMgr.createCredential(any(), any()) } returns CreatePublicKeyCredentialResponse("""{"id":"pk1"}""")
        assertEquals(CoordsEnterOutcome.Success(true), authRepo.registerCoordsWithPasskey(activity, "AB-1234", "a@b.com").getOrThrow())

        coEvery { mockApi.addPasskeyOptions() } returns PasskeyChallengeResponse("ch2", opts)
        coEvery { mockApi.addPasskeyVerify(any()) } returns AddPasskeyResponse(true, PasskeyItemDto("pk2", "Android", "2026-01-01"))
        assertEquals("pk2", authRepo.addPasskey(activity).getOrThrow().credentialId)

        coEvery { mockApi.passkeyLoginOptions(any()) } returns PasskeyLoginOptionsResponse("ch3", opts, isNewCoords = false, legacyNoPasskey = false)
        coEvery { mockApi.passkeyLoginVerify(any()) } returns OkResponse(ok = true)
        coEvery { credMgr.getCredential(context = any(), request = any()) } returns GetCredentialResponse(PublicKeyCredential("""{"id":"pk1"}"""))
        assertEquals(CoordsEnterOutcome.Success(false), authRepo.signInWithPasskey(activity, "AB-1234").getOrThrow())
        assertEquals(CoordsEnterOutcome.Success(false), authRepo.enterWithCoords(activity, "AB-1234", null).getOrThrow())

        // Recovery identify & complete
        coEvery { mockApi.recoverIdentify(any()) } returns RecoverIdentifyResponse(true, "AB-1234", true)
        assertEquals("AB-1234", authRepo.verifyRecoveryLink("https://theknowhere.space/recover", "a@b.com").getOrThrow().coords)
        assertTrue(authRepo.completeCoordsRecovery("AB-1234", revokePasskeys = true).isSuccess)
    }

    @Test
    fun dataRepository_uploadFile_and_syncWorker_mutations_executeCleanly() = runTest {
        val db = OfflineDatabase(ctx, json).apply { clearAll() }
        val fileUri = Uri.parse("content://app.knowhere.space.test/sample.png")
        val shadowResolver = Shadows.shadowOf(ctx.contentResolver)
        shadowResolver.registerInputStream(fileUri, "fake-image-bytes".byteInputStream())

        val created = ResourceDto(id = "r_img", type = "image", title = "Diagram", categoryId = "general")
        coEvery { mockApi.createResource(any()) } returns created
        coEvery { mockApi.uploadResourceFile("r_img", any()) } answers {
            secondArg<okhttp3.MultipartBody.Part>().body.writeTo(okio.Buffer())
            created
        }
        coEvery { mockApi.updateResource(any(), any()) } returns created
        coEvery { mockApi.deleteResource(any()) } returns OkResponse(true)
        coEvery { mockApi.getCategories() } returns listOf(CategoryDto("general", "General", isDefault = true))
        coEvery { mockApi.getResources() } returns listOf(created)

        val repo = DataRepository(ctx, mockApi, db, json)
        val saved = repo.saveResource("image", "Diagram", "desc", "general", fileUri = fileUri, fileMimeType = "image/png")
        assertTrue(saved.isSuccess)

        // SyncWorker CREATE, UPDATE, DELETE success paths
        db.enqueueMutation("CREATE", "local_1", json.encodeToString(CreateResourceRequest.serializer(), CreateResourceRequest(type = "note", title = "N", description = "", categoryId = "general")))
        db.enqueueMutation("UPDATE", "r_img", """{"favorite":true}""")
        db.enqueueMutation("DELETE", "r_img", "{}")
        ReflectionHelpers.setField(app, "networkModule", mockk<app.knowhere.space.data.remote.NetworkModule>(relaxed = true).also {
            every { it.api } returns mockApi
            every { it.json } returns json
        })
        ReflectionHelpers.setField(app, "dataRepository", repo)

        val worker = androidx.work.testing.TestListenableWorkerBuilder<SyncWorker>(ctx).build()
        assertEquals(androidx.work.ListenableWorker.Result.success(), worker.doWork())
        assertTrue(db.getPendingMutations().isEmpty())
    }

    @Test
    fun mainNavigation_transitionsThroughLoadingUnauthenticatedAndAuthenticated() {
        coEvery { mockApi.getMe() } throws RuntimeException("guest")
        coEvery { mockApi.getCoordsSuggestions(any()) } returns CoordsSuggestionsResponse(listOf("AB-1234"))
        val authRepo = AuthRepository(ctx, mockApi, PersistentCookieJar(ctx), json)
        val stateFlow = MutableStateFlow<AuthState>(AuthState.Loading)
        ReflectionHelpers.setField(authRepo, "_authState", stateFlow)
        ReflectionHelpers.setField(authRepo, "authState", stateFlow)
        ReflectionHelpers.setField(app, "authRepository", authRepo)

        composeRule.setContent {
            KnowhereTheme(darkTheme = true) {
                MainNavigation()
            }
        }
        composeRule.waitForIdle()
        stateFlow.value = AuthState.Unauthenticated
        composeRule.waitForIdle()
        stateFlow.value = AuthState.Authenticated(me)
        composeRule.waitForIdle()
    }
}
