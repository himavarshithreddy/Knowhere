package app.knowhere.space.data.repository

import android.app.Activity
import android.content.Context
import android.util.Base64
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import app.knowhere.space.data.remote.ApiErrorResponse
import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.CoordsEnterRequest
import app.knowhere.space.data.remote.CoordsRecoverCompleteRequest
import app.knowhere.space.data.remote.CoordsRecoverPrepareRequest
import app.knowhere.space.data.remote.FcmTokenRequest
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.PersistentCookieJar
import app.knowhere.space.data.remote.SessionRequest
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.auth.ActionCodeSettings
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.GoogleAuthProvider
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.serialization.json.Json
import retrofit2.HttpException
import java.security.SecureRandom
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

sealed interface AuthState {
    data object Loading : AuthState
    data object Unauthenticated : AuthState
    data class Authenticated(val user: AuthMeResponse) : AuthState
}

sealed interface CoordsEnterOutcome {
    data class Success(val created: Boolean) : CoordsEnterOutcome
    data object NeedsEmail : CoordsEnterOutcome
}

private const val WEB_CLIENT_ID = "1045770058684-8iu20nijh6lhkfq0u9qlg19sdf3g0j15.apps.googleusercontent.com"
private const val RECOVERY_EMAIL_KEY = "knowhereRecoveryEmail"

class AuthRepository(
    private val context: Context,
    private val api: KnowhereApi,
    private val cookieJar: PersistentCookieJar,
    private val json: Json
) {
    private val _authState = MutableStateFlow<AuthState>(AuthState.Loading)
    val authState: StateFlow<AuthState> = _authState.asStateFlow()

    private val authPrefs = context.getSharedPreferences("knowhere_auth_prefs", Context.MODE_PRIVATE)
    private val firebaseAuth: FirebaseAuth by lazy { FirebaseAuth.getInstance() }

    suspend fun checkSession() {
        _authState.value = AuthState.Loading
        runCatching { api.getMe() }
            .onSuccess { me -> _authState.value = AuthState.Authenticated(me) }
            .onFailure { _authState.value = AuthState.Unauthenticated }
    }

    suspend fun signInWithGoogle(activity: Activity): Result<AuthMeResponse> {
        return runCatching {
            val credentialManager = CredentialManager.create(activity)
            val googleIdOption = GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)
                .setServerClientId(WEB_CLIENT_ID)
                .setAutoSelectEnabled(false)
                .build()
            val request = GetCredentialRequest.Builder()
                .addCredentialOption(googleIdOption)
                .build()

            val result = credentialManager.getCredential(activity, request)
            val credential = result.credential
            if (credential !is CustomCredential ||
                credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
            ) {
                throw IllegalStateException("Unexpected Google credential type.")
            }
            val googleIdToken = GoogleIdTokenCredential.createFrom(credential.data).idToken
            val firebaseCred = GoogleAuthProvider.getCredential(googleIdToken, null)
            val authResult = awaitTask(firebaseAuth.signInWithCredential(firebaseCred))
            val firebaseUser = authResult.user ?: throw IllegalStateException("Firebase sign-in failed.")
            val idToken = awaitTask(firebaseUser.getIdToken(false)).token
                ?: throw IllegalStateException("Could not obtain Firebase ID token.")

            api.createSession(SessionRequest(idToken))
            val me = api.getMe()
            _authState.value = AuthState.Authenticated(me)
            me
        }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun getCoordsSuggestions(count: Int = 4): Result<List<String>> {
        return runCatching { api.getCoordsSuggestions(count).suggestions }
            .recoverCatching { throw parseApiError(it) }
    }

    suspend fun enterWithCoords(
        coords: String,
        email: String? = null
    ): Result<CoordsEnterOutcome> {
        return runCatching {
            if (!email.isNullOrBlank()) {
                val normalizedEmail = email.trim().lowercase()
                val randomBytes = ByteArray(32).also { SecureRandom().nextBytes(it) }
                val tempPassword = Base64.encodeToString(randomBytes, Base64.URL_SAFE or Base64.NO_WRAP)

                val createdUser = awaitTask(
                    firebaseAuth.createUserWithEmailAndPassword(normalizedEmail, tempPassword)
                ).user ?: throw IllegalStateException("Could not create verification account.")

                val idToken = awaitTask(createdUser.getIdToken(false)).token
                    ?: throw IllegalStateException("Could not obtain ID token.")

                try {
                    val res = api.enterWithCoords(
                        CoordsEnterRequest(coords = coords, email = normalizedEmail, idToken = idToken)
                    )
                    firebaseAuth.signOut()
                    val me = api.getMe()
                    _authState.value = AuthState.Authenticated(me)
                    CoordsEnterOutcome.Success(created = res.created == true)
                } catch (e: Throwable) {
                    firebaseAuth.signOut()
                    throw e
                }
            } else {
                val res = api.enterWithCoords(CoordsEnterRequest(coords = coords))
                if (res.needsEmail == true) {
                    CoordsEnterOutcome.NeedsEmail
                } else {
                    val me = api.getMe()
                    _authState.value = AuthState.Authenticated(me)
                    CoordsEnterOutcome.Success(created = res.created == true)
                }
            }
        }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun requestCoordsRecovery(email: String): Result<String> {
        return runCatching {
            val normalized = email.trim().lowercase()
            val res = api.recoverPrepare(CoordsRecoverPrepareRequest(email = normalized))
            authPrefs.edit().putString(RECOVERY_EMAIL_KEY, normalized).apply()
            val actionSettings = ActionCodeSettings.newBuilder()
                .setUrl("https://theknowhere.space/recover?mode=beacon")
                .setHandleCodeInApp(true)
                .setAndroidPackageName("app.knowhere.space", true, null)
                .build()
            runCatching {
                awaitTask(firebaseAuth.sendSignInLinkToEmail(normalized, actionSettings))
            }
            res.message ?: "If an account exists for that email, a recovery link is on its way."
        }.recoverCatching { throw parseApiError(it) }
    }

    fun isRecoveryLink(link: String): Boolean = firebaseAuth.isSignInWithEmailLink(link)

    fun storedRecoveryEmail(): String? = authPrefs.getString(RECOVERY_EMAIL_KEY, null)

    suspend fun verifyRecoveryLink(link: String, emailHint: String? = null): Result<String> {
        return runCatching {
            val email = (emailHint?.trim()?.lowercase()?.takeIf { it.isNotBlank() }
                ?: authPrefs.getString(RECOVERY_EMAIL_KEY, null)
                ?: throw IllegalStateException("Enter the recovery email address."))
            awaitTask(firebaseAuth.signInWithEmailLink(email, link))
            authPrefs.edit().remove(RECOVERY_EMAIL_KEY).apply()
            email
        }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun completeCoordsRecovery(coords: String): Result<Unit> {
        return runCatching {
            val currentUser = firebaseAuth.currentUser
                ?: throw IllegalStateException("Recovery session expired.")
            val idToken = awaitTask(currentUser.getIdToken(false)).token
                ?: throw IllegalStateException("Could not verify recovery session.")
            api.recoverComplete(CoordsRecoverCompleteRequest(idToken = idToken, coords = coords))
            firebaseAuth.signOut()
            val me = api.getMe()
            _authState.value = AuthState.Authenticated(me)
            Unit
        }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun logout() {
        runCatching {
            val fcmToken = awaitTask(com.google.firebase.messaging.FirebaseMessaging.getInstance().token)
            if (!fcmToken.isNullOrBlank()) {
                api.unregisterFcmToken(FcmTokenRequest(fcmToken))
            }
        }
        runCatching { api.logout() }
        runCatching { firebaseAuth.signOut() }
        cookieJar.clear()
        _authState.value = AuthState.Unauthenticated
    }

    private suspend fun <T> awaitTask(task: com.google.android.gms.tasks.Task<T>): T =
        suspendCancellableCoroutine { cont ->
            task.addOnSuccessListener { res -> cont.resume(res) }
                .addOnFailureListener { ex -> cont.resumeWithException(ex) }
        }

    private fun parseApiError(throwable: Throwable): Exception {
        if (throwable is HttpException) {
            val raw = throwable.response()?.errorBody()?.string()
            val msg = raw?.let {
                runCatching { json.decodeFromString<ApiErrorResponse>(it).error }.getOrNull()
            }
            return Exception(msg ?: "Request failed (${throwable.code()}).")
        }
        return Exception(throwable.localizedMessage ?: "Network error.")
    }
}
