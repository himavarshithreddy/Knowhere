package app.knowhere.space.data.repository

import android.app.Activity
import android.content.Context
import android.os.Build
import android.util.Base64
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import app.knowhere.space.data.remote.ApiErrorResponse
import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.CoordsEnterRequest
import app.knowhere.space.data.remote.CoordsRecoverCompleteRequest
import app.knowhere.space.data.remote.CoordsRecoverPrepareRequest
import app.knowhere.space.data.remote.FcmTokenRequest
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.PasskeyItemDto
import app.knowhere.space.data.remote.PasskeyLoginOptionsRequest
import app.knowhere.space.data.remote.PasskeyRegisterOptionsRequest
import app.knowhere.space.data.remote.PasskeyVerifyRequest
import app.knowhere.space.data.remote.PasskeysListResponse
import app.knowhere.space.data.remote.PersistentCookieJar
import app.knowhere.space.data.remote.RecoverIdentifyResponse
import app.knowhere.space.data.remote.RecoveryEmailRequest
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
import kotlinx.serialization.json.jsonObject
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
            authPrefs.edit().putBoolean("device_passkey_${me.uid}", true).apply()
            _authState.value = AuthState.Authenticated(me)
            me
        }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun getCoordsSuggestions(count: Int = 4): Result<List<String>> {
        return runCatching { api.getCoordsSuggestions(count).suggestions }
            .recoverCatching { throw parseApiError(it) }
    }

    suspend fun registerCoordsWithPasskey(
        activity: Activity,
        coords: String,
        email: String? = null
    ): Result<CoordsEnterOutcome.Success> {
        return runCatching {
            val normalizedEmail = email?.trim()?.lowercase()?.takeIf { it.isNotEmpty() }
            val optRes = api.passkeyRegisterOptions(
                PasskeyRegisterOptionsRequest(coords = coords, email = normalizedEmail)
            )
            val credentialManager = CredentialManager.create(activity)
            val request = CreatePublicKeyCredentialRequest(requestJson = optRes.options.toString())
            val created = credentialManager.createCredential(activity, request)
            val responseJsonStr = (created as? CreatePublicKeyCredentialResponse)?.registrationResponseJson
                ?: throw IllegalStateException("Unexpected passkey registration response.")
            val responseJson = json.parseToJsonElement(responseJsonStr).jsonObject
            val deviceName = "${Build.MANUFACTURER} ${Build.MODEL}".trim().ifEmpty { "Android" }
            val verified = api.passkeyRegisterVerify(
                PasskeyVerifyRequest(
                    challengeId = optRes.challengeId,
                    response = responseJson,
                    deviceName = deviceName
                )
            )
            val me = api.getMe()
            authPrefs.edit().putBoolean("device_passkey_${me.uid}", true).apply()
            _authState.value = AuthState.Authenticated(me)
            CoordsEnterOutcome.Success(created = verified.created == true)
        }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun signInWithPasskey(
        activity: Activity,
        coords: String? = null
    ): Result<CoordsEnterOutcome.Success> {
        return runCatching {
            val optRes = api.passkeyLoginOptions(PasskeyLoginOptionsRequest(coords = coords))
            val challengeId = optRes.challengeId ?: throw IllegalStateException("No passkey found for these Coords.")
            val options = optRes.options ?: throw IllegalStateException("Passkey options unavailable.")
            val credentialManager = CredentialManager.create(activity)
            val getOption = GetPublicKeyCredentialOption(requestJson = options.toString())
            val result = credentialManager.getCredential(
                activity,
                GetCredentialRequest.Builder().addCredentialOption(getOption).build()
            )
            val cred = result.credential as? PublicKeyCredential
                ?: throw IllegalStateException("Unexpected passkey sign-in response.")
            val responseJson = json.parseToJsonElement(cred.authenticationResponseJson).jsonObject
            api.passkeyLoginVerify(
                PasskeyVerifyRequest(challengeId = challengeId, response = responseJson)
            )
            val me = api.getMe()
            authPrefs.edit().putBoolean("device_passkey_${me.uid}", true).apply()
            _authState.value = AuthState.Authenticated(me)
            CoordsEnterOutcome.Success(created = false)
        }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun enterWithCoords(
        activity: Activity,
        coords: String,
        email: String? = null
    ): Result<CoordsEnterOutcome> {
        if (email != null) {
            return registerCoordsWithPasskey(activity, coords, email)
        }
        return runCatching {
            val optRes = api.passkeyLoginOptions(PasskeyLoginOptionsRequest(coords = coords))
            when {
                optRes.isNewCoords -> CoordsEnterOutcome.NeedsEmail
                optRes.legacyNoPasskey -> {
                    val res = api.enterWithCoords(CoordsEnterRequest(coords = coords))
                    if (res.needsEmail == true) {
                        CoordsEnterOutcome.NeedsEmail
                    } else {
                        val me = api.getMe()
                        _authState.value = AuthState.Authenticated(me)
                        CoordsEnterOutcome.Success(created = res.created == true)
                    }
                }
                else -> {
                    val challengeId = optRes.challengeId ?: throw IllegalStateException("Passkey challenge missing.")
                    val options = optRes.options ?: throw IllegalStateException("Passkey options missing.")
                    val credentialManager = CredentialManager.create(activity)
                    val getOption = GetPublicKeyCredentialOption(requestJson = options.toString())
                    val result = credentialManager.getCredential(
                        activity,
                        GetCredentialRequest.Builder().addCredentialOption(getOption).build()
                    )
                    val cred = result.credential as? PublicKeyCredential
                        ?: throw IllegalStateException("Unexpected passkey sign-in response.")
                    val responseJson = json.parseToJsonElement(cred.authenticationResponseJson).jsonObject
                    api.passkeyLoginVerify(
                        PasskeyVerifyRequest(challengeId = challengeId, response = responseJson)
                    )
                    val me = api.getMe()
                    _authState.value = AuthState.Authenticated(me)
                    CoordsEnterOutcome.Success(created = false)
                }
            }
        }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun getPasskeys(): Result<PasskeysListResponse> {
        return runCatching { api.getPasskeys() }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun addPasskey(activity: Activity): Result<PasskeyItemDto> {
        return runCatching {
            val optRes = api.addPasskeyOptions()
            val credentialManager = CredentialManager.create(activity)
            val request = CreatePublicKeyCredentialRequest(requestJson = optRes.options.toString())
            val created = credentialManager.createCredential(activity, request)
            val responseJsonStr = (created as? CreatePublicKeyCredentialResponse)?.registrationResponseJson
                ?: throw IllegalStateException("Unexpected passkey registration response.")
            val responseJson = json.parseToJsonElement(responseJsonStr).jsonObject
            val deviceName = "${Build.MANUFACTURER} ${Build.MODEL}".trim().ifEmpty { "Android" }
            val res = api.addPasskeyVerify(
                PasskeyVerifyRequest(
                    challengeId = optRes.challengeId,
                    response = responseJson,
                    deviceName = deviceName
                )
            )
            (_authState.value as? AuthState.Authenticated)?.user?.uid?.let { uid ->
                authPrefs.edit().putBoolean("device_passkey_$uid", true).apply()
            }
            res.passkey ?: throw IllegalStateException("Could not add passkey.")
        }.recoverCatching { throw parseApiError(it) }
    }

    fun shouldPromptDevicePasskey(uid: String): Boolean {
        if (authPrefs.getBoolean("device_passkey_$uid", false)) return false
        val now = System.currentTimeMillis()
        val last = authPrefs.getLong("device_passkey_dismissed_$uid", 0L)
        if (now - last > 7L * 86_400_000L) {
            authPrefs.edit().putLong("device_passkey_dismissed_$uid", now).apply()
            return true
        }
        return false
    }

    fun shouldNudgeRecoveryEmail(uid: String): Boolean {
        if (authPrefs.getBoolean("recovery_nudge_never_$uid", false)) return false
        val now = System.currentTimeMillis()
        val last = authPrefs.getLong("recovery_nudge_$uid", 0L)
        if (now - last > 15L * 86_400_000L) {
            authPrefs.edit().putLong("recovery_nudge_$uid", now).apply()
            return true
        }
        return false
    }

    fun neverNudgeRecoveryEmail(uid: String) {
        authPrefs.edit().putBoolean("recovery_nudge_never_$uid", true).apply()
    }

    suspend fun deletePasskey(credentialId: String): Result<Unit> {
        return runCatching {
            api.deletePasskey(credentialId)
            Unit
        }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun updateRecoveryEmail(email: String): Result<String> {
        return runCatching {
            val res = api.updateRecoveryEmail(RecoveryEmailRequest(email = email.trim().lowercase()))
            val me = api.getMe()
            authPrefs.edit().putBoolean("device_passkey_${me.uid}", true).apply()
            _authState.value = AuthState.Authenticated(me)
            res.recoveryEmail
        }.recoverCatching { throw parseApiError(it) }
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

    suspend fun verifyRecoveryLink(link: String, emailHint: String? = null): Result<RecoverIdentifyResponse> {
        return runCatching {
            val email = (emailHint?.trim()?.lowercase()?.takeIf { it.isNotBlank() }
                ?: authPrefs.getString(RECOVERY_EMAIL_KEY, null)
                ?: throw IllegalStateException("Enter the recovery email address."))
            val authResult = awaitTask(firebaseAuth.signInWithEmailLink(email, link))
            authPrefs.edit().remove(RECOVERY_EMAIL_KEY).apply()
            val idToken = authResult.user?.let { awaitTask(it.getIdToken(false)).token }
                ?: throw IllegalStateException("Could not verify recovery link.")
            api.recoverIdentify(SessionRequest(idToken))
        }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun completeCoordsRecovery(coords: String? = null, revokePasskeys: Boolean = false): Result<Unit> {
        return runCatching {
            val currentUser = firebaseAuth.currentUser
                ?: throw IllegalStateException("Recovery session expired.")
            val idToken = awaitTask(currentUser.getIdToken(false)).token
                ?: throw IllegalStateException("Could not verify recovery session.")
            api.recoverComplete(
                CoordsRecoverCompleteRequest(
                    idToken = idToken,
                    coords = coords,
                    revokePasskeys = revokePasskeys
                )
            )
            firebaseAuth.signOut()
            val me = api.getMe()
            if (revokePasskeys) {
                authPrefs.edit()
                    .remove("device_passkey_${me.uid}")
                    .remove("device_passkey_dismissed_${me.uid}")
                    .apply()
            }
            _authState.value = AuthState.Authenticated(me)
            Unit
        }.recoverCatching { throw parseApiError(it) }
    }

    suspend fun linkGoogleAccount(activity: Activity): Result<AuthMeResponse> {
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

            api.linkGoogle(SessionRequest(idToken))
            firebaseAuth.signOut()
            val me = api.getMe()
            _authState.value = AuthState.Authenticated(me)
            me
        }.recoverCatching {
            firebaseAuth.signOut()
            throw parseApiError(it)
        }
    }

    suspend fun unlinkGoogleAccount(): Result<AuthMeResponse> {
        return runCatching {
            api.unlinkGoogle()
            val me = api.getMe()
            _authState.value = AuthState.Authenticated(me)
            me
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
        val msg = throwable.localizedMessage ?: "Network error."
        val lower = msg.lowercase()
        if (
            throwable is androidx.credentials.exceptions.GetCredentialCancellationException ||
            throwable is androidx.credentials.exceptions.CreateCredentialCancellationException ||
            lower.contains("cancel")
        ) {
            val friendly = if (throwable is androidx.credentials.exceptions.CreateCredentialCancellationException) {
                "Passkey setup was cancelled. You can try again anytime."
            } else {
                "Passkey sign-in was cancelled. Tap Enter to try again."
            }
            return Exception(friendly)
        }
        return Exception(msg)
    }
}
