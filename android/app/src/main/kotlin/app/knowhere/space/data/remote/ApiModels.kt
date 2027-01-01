package app.knowhere.space.data.remote

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

@Serializable
data class HealthResponse(
    val ok: Boolean
)

@Serializable
data class ApiErrorResponse(
    val error: String? = null
)

@Serializable
data class OkResponse(
    val ok: Boolean = false,
    val created: Boolean? = null,
    val needsEmail: Boolean? = null,
    val coords: String? = null,
    val message: String? = null,
    val error: String? = null
)

@Serializable
data class CoordsSuggestionsResponse(
    val suggestions: List<String> = emptyList()
)

@Serializable
data class SessionRequest(
    val idToken: String
)

@Serializable
data class CoordsEnterRequest(
    val coords: String,
    val email: String? = null,
    val idToken: String? = null
)

@Serializable
data class CoordsRecoverPrepareRequest(
    val email: String
)

@Serializable
data class CoordsRecoverCompleteRequest(
    val idToken: String,
    val coords: String? = null,
    val revokePasskeys: Boolean? = null
)

@Serializable
data class RecoverIdentifyResponse(
    val ok: Boolean = false,
    val coords: String = "",
    val hasPasskeys: Boolean = false
)

@Serializable
data class LinkGoogleResponse(
    val ok: Boolean = false,
    val linkedGoogleEmail: String? = null,
    val email: String = ""
)

@Serializable
data class PasskeyRegisterOptionsRequest(
    val coords: String,
    val email: String? = null
)

@Serializable
data class PasskeyChallengeResponse(
    val challengeId: String,
    val options: JsonObject
)

@Serializable
data class PasskeyVerifyRequest(
    val challengeId: String,
    val response: JsonObject,
    val deviceName: String? = null
)

@Serializable
data class PasskeyLoginOptionsRequest(
    val coords: String? = null
)

@Serializable
data class PasskeyLoginOptionsResponse(
    val challengeId: String? = null,
    val options: JsonObject? = null,
    val isNewCoords: Boolean = false,
    val legacyNoPasskey: Boolean = false
)

@Serializable
data class PasskeyItemDto(
    val credentialId: String,
    val deviceName: String = "Passkey",
    val createdAt: String = ""
)

@Serializable
data class PasskeysListResponse(
    val recoveryEmail: String? = null,
    val passkeys: List<PasskeyItemDto> = emptyList()
)

@Serializable
data class AddPasskeyResponse(
    val ok: Boolean = false,
    val passkey: PasskeyItemDto? = null
)

@Serializable
data class RecoveryEmailRequest(
    val email: String
)

@Serializable
data class RecoveryEmailResponse(
    val ok: Boolean = false,
    val recoveryEmail: String = ""
)

@Serializable
data class UserPreferencesDto(
    val density: String = "comfortable",
    val view: String = "grid",
    val lastCategoryId: String? = null
)

@Serializable
data class ProfilePatchRequest(
    val onboardingComplete: Boolean? = null,
    val preferences: UserPreferencesPatch? = null,
    val timezone: String? = null
)

@Serializable
data class UserPreferencesPatch(
    val density: String? = null,
    val view: String? = null,
    val lastCategoryId: String? = null
)

@Serializable
data class UserProfileDto(
    val uid: String,
    val displayName: String,
    val email: String,
    val photoURL: String? = null,
    val onboardingComplete: Boolean = false,
    val hasVaultPin: Boolean = false,
    val preferences: UserPreferencesDto = UserPreferencesDto(),
    val createdAt: String = "",
    val updatedAt: String = ""
)

@Serializable
data class AuthMeResponse(
    val uid: String,
    val displayName: String,
    val email: String,
    val photoURL: String? = null,
    val authProvider: String = "google",
    val linkedGoogleEmail: String? = null,
    val profile: UserProfileDto? = null
)

@Serializable
data class CategoryDto(
    val id: String,
    val name: String,
    val normalizedName: String = "",
    val order: Int = 0,
    val isDefault: Boolean = false,
    val createdAt: String = "",
    val updatedAt: String = ""
)

@Serializable
data class CreateCategoryRequest(
    val name: String
)

@Serializable
data class ReorderCategoriesRequest(
    val order: List<String>
)

@Serializable
data class DeleteCategoryRequest(
    val destinationId: String
)

@Serializable
data class ExtractedMetadataDto(
    val title: String? = null,
    val description: String? = null,
    val imageUrl: String? = null,
    val faviconUrl: String? = null,
    val siteName: String? = null,
    val author: String? = null,
    val caption: String? = null,
    val tags: List<String>? = null,
    val content: String? = null,
    val previewUnavailable: Boolean? = null
)

@Serializable
data class MetadataExtractRequest(
    val url: String
)

@Serializable
data class MilestoneDto(
    val id: String,
    val text: String,
    val completed: Boolean = false
)

@Serializable
data class ResourceDto(
    val id: String,
    val ownerId: String = "",
    val type: String,
    val title: String = "",
    val description: String = "",
    val aiDescription: String? = null,
    val categoryId: String = "",
    val url: String? = null,
    val noteBody: String? = null,
    val fileName: String? = null,
    val fileSize: Long? = null,
    val contentType: String? = null,
    val storagePath: String? = null,
    val downloadUrl: String? = null,
    val metadata: ExtractedMetadataDto? = null,
    val source: ResourceSourceDto? = null,
    val favorite: Boolean = false,
    val archived: Boolean = false,
    val locked: Boolean = false,
    val intentType: String = "unclassified",
    val actionStatus: String = "saved",
    val lastViewedAt: String? = null,
    val viewCount: Int = 0,
    val tags: List<String> = emptyList(),
    val lastStatusChangeAt: String? = null,
    val targetDate: String? = null,
    val remindAt: String? = null,
    val milestones: List<MilestoneDto> = emptyList(),
    val deletedAt: String? = null,
    val createdAt: String = "",
    val updatedAt: String = ""
)

@Serializable
data class CreateResourceRequest(
    val type: String,
    val title: String? = null,
    val description: String? = null,
    val categoryId: String,
    val url: String? = null,
    val noteBody: String? = null,
    val metadata: ExtractedMetadataDto? = null,
    val locked: Boolean? = null,
    val intentType: String? = null,
    val remindAt: String? = null
)

@Serializable
data class RecordViewRequest(
    val type: String = "open"
)

@Serializable
data class RecordViewResponse(
    val ok: Boolean = true,
    val viewCount: Int = 0,
    val lastViewedAt: String? = null
)

@Serializable
data class TrackSearchRequest(
    val query: String,
    val resultsCount: Int = 0
)

@Serializable
data class RelatedResourcesResponse(
    val related: List<ResourceDto> = emptyList()
)

@Serializable
data class TransmissionDto(
    val resource: ResourceDto,
    val reason: String = ""
)

@Serializable
data class WeeklyRecapDto(
    val newSavesThisWeek: Int = 0,
    val reviewedThisWeek: Int = 0,
    val projectsStarted: Int = 0,
    val projectsCompleted: Int = 0,
    val itemsGoneDormant: Int = 0,
    val topTagsThisWeek: List<String> = emptyList()
)

@Serializable
data class KeyMetricDto(
    val label: String,
    val value: String,
    val trend: String? = null
)

@Serializable
data class IntelligenceDto(
    val summary: String = "",
    val keyMetrics: List<KeyMetricDto> = emptyList(),
    val trends: List<String> = emptyList(),
    val anomalies: List<String> = emptyList(),
    val forecasts: List<String> = emptyList(),
    val actionableAdvice: List<String> = emptyList()
)

@Serializable
data class DashboardResponseDto(
    val transmissions: List<TransmissionDto> = emptyList(),
    val activeMissions: List<ResourceDto> = emptyList(),
    val brokenPromises: List<ResourceDto> = emptyList(),
    val opportunities: List<ResourceDto> = emptyList(),
    val weeklyRecap: WeeklyRecapDto? = null,
    val intelligence: IntelligenceDto? = null
)

@Serializable
data class InterestClusterDto(
    val tag: String,
    val resourceCount: Int = 0,
    val recentActivity: Boolean = false
)

@Serializable
data class InterestsResponseDto(
    val interests: List<InterestClusterDto> = emptyList()
)

@Serializable
data class VaultPinRequest(
    val pin: String
)

@Serializable
data class ExportResponseDto(
    val format: String,
    val content: String
)

@Serializable
data class FcmTokenRequest(
    val token: String
)

@Serializable
data class PushTestResponse(
    val ok: Boolean = false,
    val sentCount: Int = 0,
    val failCount: Int = 0,
    val webSent: Int = 0,
    val fcmSent: Int = 0
)

@Serializable
data class ResourceSourceDto(
    val platform: String = "instagram",
    val ingestionMethod: String = "instagram_dm",
    val contentType: String = "reel",
    val mediaId: String? = null,
    val messageId: String? = null,
    val senderIgsid: String? = null,
    val suppliedUrl: String? = null,
    val permalinkStatus: String = "pending_resolution",
    val receivedAt: String? = null
)

@Serializable
data class InstagramPreferencesDto(
    val autoSave: Boolean = true,
    val saveReels: Boolean = true,
    val savePosts: Boolean = true,
    val defaultCategoryId: String? = null
)

@Serializable
data class InstagramPreferencesPatchRequest(
    val autoSave: Boolean? = null,
    val saveReels: Boolean? = null,
    val savePosts: Boolean? = null,
    val defaultCategoryId: String? = null
)

@Serializable
data class InstagramAccountInfoDto(
    val igsid: String,
    val username: String? = null,
    val displayName: String? = null,
    val profilePicUrl: String? = null,
    val linkedAt: String = "",
    val lastInteractionAt: String? = null
)

@Serializable
data class InstagramPendingPairingDto(
    val expiresAt: String = "",
    val createdAt: String = ""
)

@Serializable
data class InstagramIntegrationStatusDto(
    val configured: Boolean = false,
    val connected: Boolean = false,
    val instagramHandle: String = "knowhere.space",
    val tokenStatus: String = "unconfigured",
    val account: InstagramAccountInfoDto? = null,
    val pendingPairing: InstagramPendingPairingDto? = null,
    val preferences: InstagramPreferencesDto = InstagramPreferencesDto()
)

@Serializable
data class InstagramPairingResponseDto(
    val code: String = "",
    val expiresAt: String = "",
    val ttlSeconds: Int = 600,
    val instagramHandle: String = "knowhere.space"
)

@Serializable
data class InstagramActivityItemDto(
    val id: String,
    val mid: String = "",
    val classification: String = "",
    val status: String = "",
    val title: String? = null,
    val mediaId: String? = null,
    val resourceId: String? = null,
    val error: String? = null,
    val replyStatus: String = "none",
    val canRetry: Boolean = false,
    val receivedAt: String = "",
    val processedAt: String? = null
)

@Serializable
data class InstagramActivityResponseDto(
    val activity: List<InstagramActivityItemDto> = emptyList()
)

@Serializable
data class InstagramRetryResponseDto(
    val ok: Boolean = false,
    val status: String = ""
)
