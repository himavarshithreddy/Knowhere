package app.knowhere.space.data.remote

import kotlinx.serialization.json.JsonObject
import okhttp3.MultipartBody
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.HTTP
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

interface KnowhereApi {

    @GET("api/health")
    suspend fun health(): HealthResponse

    // Auth
    @POST("api/auth/session")
    suspend fun createSession(@Body body: SessionRequest): OkResponse

    @POST("api/auth/link-google")
    suspend fun linkGoogle(@Body body: SessionRequest): LinkGoogleResponse

    @DELETE("api/auth/link-google")
    suspend fun unlinkGoogle(): OkResponse

    @POST("api/auth/logout")
    suspend fun logout(): OkResponse

    @GET("api/auth/me")
    suspend fun getMe(): AuthMeResponse

    @GET("api/auth/coords/suggestions")
    suspend fun getCoordsSuggestions(@Query("count") count: Int = 4): CoordsSuggestionsResponse

    @POST("api/auth/coords/enter")
    suspend fun enterWithCoords(@Body body: CoordsEnterRequest): OkResponse

    @POST("api/auth/coords/recover/prepare")
    suspend fun recoverPrepare(@Body body: CoordsRecoverPrepareRequest): OkResponse

    @POST("api/auth/coords/recover/identify")
    suspend fun recoverIdentify(@Body body: SessionRequest): RecoverIdentifyResponse

    @POST("api/auth/coords/recover/complete")
    suspend fun recoverComplete(@Body body: CoordsRecoverCompleteRequest): OkResponse

    @POST("api/auth/coords/passkey/register/options")
    suspend fun passkeyRegisterOptions(@Body body: PasskeyRegisterOptionsRequest): PasskeyChallengeResponse

    @POST("api/auth/coords/passkey/register/verify")
    suspend fun passkeyRegisterVerify(@Body body: PasskeyVerifyRequest): OkResponse

    @POST("api/auth/coords/passkey/login/options")
    suspend fun passkeyLoginOptions(@Body body: PasskeyLoginOptionsRequest): PasskeyLoginOptionsResponse

    @POST("api/auth/coords/passkey/login/verify")
    suspend fun passkeyLoginVerify(@Body body: PasskeyVerifyRequest): OkResponse

    @GET("api/auth/coords/passkeys")
    suspend fun getPasskeys(): PasskeysListResponse

    @POST("api/auth/coords/passkey/add/options")
    suspend fun addPasskeyOptions(): PasskeyChallengeResponse

    @POST("api/auth/coords/passkey/add/verify")
    suspend fun addPasskeyVerify(@Body body: PasskeyVerifyRequest): AddPasskeyResponse

    @DELETE("api/auth/coords/passkeys/{credentialId}")
    suspend fun deletePasskey(@Path("credentialId") credentialId: String): OkResponse

    @POST("api/auth/coords/recovery-email")
    suspend fun updateRecoveryEmail(@Body body: RecoveryEmailRequest): RecoveryEmailResponse

    // Profile
    @GET("api/me")
    suspend fun getProfile(): UserProfileDto

    @PATCH("api/me")
    suspend fun updateProfile(@Body body: ProfilePatchRequest): UserProfileDto

    // Categories
    @GET("api/categories")
    suspend fun getCategories(): List<CategoryDto>

    @POST("api/categories")
    suspend fun createCategory(@Body body: CreateCategoryRequest): CategoryDto

    @PATCH("api/categories/{id}")
    suspend fun renameCategory(@Path("id") id: String, @Body body: CreateCategoryRequest): CategoryDto

    @PATCH("api/categories/reorder")
    suspend fun reorderCategories(@Body body: ReorderCategoriesRequest): List<CategoryDto>

    @HTTP(method = "DELETE", path = "api/categories/{id}", hasBody = true)
    suspend fun deleteCategory(@Path("id") id: String, @Body body: DeleteCategoryRequest): OkResponse

    // Resources
    @GET("api/resources")
    suspend fun getResources(
        @Query("intentType") intentType: String? = null,
        @Query("actionStatus") actionStatus: String? = null
    ): List<ResourceDto>

    @POST("api/resources")
    suspend fun createResource(@Body body: CreateResourceRequest): ResourceDto

    @PATCH("api/resources/{id}")
    suspend fun updateResource(@Path("id") id: String, @Body patch: JsonObject): ResourceDto

    @DELETE("api/resources/{id}")
    suspend fun deleteResource(@Path("id") id: String): OkResponse

    @DELETE("api/resources/trash/empty")
    suspend fun emptyTrash(): OkResponse

    @Multipart
    @POST("api/resources/{id}/upload")
    suspend fun uploadResourceFile(
        @Path("id") id: String,
        @Part file: MultipartBody.Part
    ): ResourceDto

    @POST("api/resources/{id}/view")
    suspend fun recordView(@Path("id") id: String, @Body body: RecordViewRequest): RecordViewResponse

    // Metadata & Discovery
    @POST("api/metadata/extract")
    suspend fun extractMetadata(@Body body: MetadataExtractRequest): ExtractedMetadataDto

    @POST("api/stats/search")
    suspend fun trackSearch(@Body body: TrackSearchRequest): OkResponse

    @GET("api/interests/{id}/related")
    suspend fun getRelatedResources(@Path("id") id: String): RelatedResourcesResponse

    // Dashboard & Interests
    @GET("api/rediscovery/dashboard")
    suspend fun getDashboard(): DashboardResponseDto

    @GET("api/interests")
    suspend fun getInterests(): InterestsResponseDto

    // Vault
    @POST("api/vault/setup")
    suspend fun setupVault(@Body body: VaultPinRequest): OkResponse

    @POST("api/vault/verify")
    suspend fun verifyVault(@Body body: VaultPinRequest): OkResponse

    @POST("api/vault/reset")
    suspend fun resetVault(): OkResponse

    // Export & Account
    @GET("api/export")
    suspend fun exportLibrary(@Query("format") format: String = "json"): ExportResponseDto

    @DELETE("api/account")
    suspend fun deleteAccount(): OkResponse

    // Push / FCM
    @POST("api/push/fcm-register")
    suspend fun registerFcmToken(@Body body: FcmTokenRequest): OkResponse

    @POST("api/push/fcm-unregister")
    suspend fun unregisterFcmToken(@Body body: FcmTokenRequest): OkResponse

    @POST("api/push/test")
    suspend fun sendTestPush(): PushTestResponse

    // Instagram Integration
    @GET("api/integrations/instagram")
    suspend fun getInstagramStatus(): InstagramIntegrationStatusDto

    @POST("api/integrations/instagram/pair")
    suspend fun createInstagramPairing(): InstagramPairingResponseDto

    @DELETE("api/integrations/instagram/pair")
    suspend fun cancelInstagramPairing(): OkResponse

    @DELETE("api/integrations/instagram")
    suspend fun disconnectInstagram(): OkResponse

    @PATCH("api/integrations/instagram/preferences")
    suspend fun updateInstagramPreferences(@Body body: InstagramPreferencesPatchRequest): InstagramPreferencesDto

    @GET("api/integrations/instagram/activity")
    suspend fun getInstagramActivity(): InstagramActivityResponseDto

    @POST("api/integrations/instagram/activity/{id}/retry")
    suspend fun retryInstagramActivity(@Path("id") id: String): InstagramRetryResponseDto
}
