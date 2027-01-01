package app.knowhere.space.data.repository

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import app.knowhere.space.data.local.OfflineDatabase
import app.knowhere.space.worker.SyncWorker
import app.knowhere.space.data.remote.ApiErrorResponse
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.CreateCategoryRequest
import app.knowhere.space.data.remote.CreateResourceRequest
import app.knowhere.space.data.remote.DashboardResponseDto
import app.knowhere.space.data.remote.DeleteCategoryRequest
import app.knowhere.space.data.remote.ExportResponseDto
import app.knowhere.space.data.remote.ExtractedMetadataDto
import app.knowhere.space.data.remote.InterestClusterDto
import app.knowhere.space.data.remote.KnowhereApi
import app.knowhere.space.data.remote.MilestoneDto
import app.knowhere.space.data.remote.ProfilePatchRequest
import app.knowhere.space.data.remote.RecordViewRequest
import app.knowhere.space.data.remote.ReorderCategoriesRequest
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.remote.TrackSearchRequest
import app.knowhere.space.data.remote.UserPreferencesPatch
import app.knowhere.space.data.remote.UserProfileDto
import app.knowhere.space.data.remote.VaultPinRequest
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.encodeToJsonElement
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okio.BufferedSink
import retrofit2.HttpException

data class WorkspaceDataState(
    val profile: UserProfileDto? = null,
    val categories: List<CategoryDto> = emptyList(),
    val resources: List<ResourceDto> = emptyList(),
    val loading: Boolean = false,
    val error: String? = null,
    val uploadProgress: Float? = null
)

class DataRepository(
    private val context: Context,
    private val api: KnowhereApi,
    private val offlineDb: OfflineDatabase,
    private val json: Json
) {
    private val _state = MutableStateFlow(WorkspaceDataState())
    val state: StateFlow<WorkspaceDataState> = _state.asStateFlow()

    suspend fun refresh(background: Boolean = false) {
        if (_state.value.resources.isEmpty()) {
            val cachedCats = offlineDb.getCategories()
            val cachedRes = offlineDb.getResources()
            if (cachedCats.isNotEmpty() || cachedRes.isNotEmpty()) {
                _state.value = _state.value.copy(
                    categories = cachedCats,
                    resources = cachedRes
                )
            }
        }

        if (!background) {
            _state.value = _state.value.copy(loading = true, error = null)
        }
        runCatching {
            coroutineScope {
                val profileDeferred = async { api.getProfile() }
                val categoriesDeferred = async { api.getCategories() }
                val resourcesDeferred = async { api.getResources() }
                val dashboardDeferred = async { runCatching { api.getDashboard() }.getOrNull() }
                val profile = profileDeferred.await()
                val categories = categoriesDeferred.await()
                val resources = resourcesDeferred.await()
                val dashboard = dashboardDeferred.await()
                listOf(profile, categories, resources, dashboard)
            }
        }.onSuccess { list ->
            @Suppress("UNCHECKED_CAST")
            val profile = list[0] as UserProfileDto
            @Suppress("UNCHECKED_CAST")
            val categories = list[1] as List<CategoryDto>
            @Suppress("UNCHECKED_CAST")
            val resources = list[2] as List<ResourceDto>
            val dashboard = list[3] as app.knowhere.space.data.remote.DashboardResponseDto?

            val sortedCats = categories.sortedBy { it.order }
            offlineDb.replaceCategories(sortedCats)
            offlineDb.replaceResources(resources)
            app.knowhere.space.ShareShortcuts.sync(context, sortedCats)
            if (dashboard != null) {
                app.knowhere.space.widget.RandomResourceWidget.cacheRecommendations(context, dashboard)
            }
            app.knowhere.space.widget.RandomResourceWidget.refreshAll(context)
            _state.value = _state.value.copy(
                profile = profile,
                categories = sortedCats,
                resources = resources,
                loading = false,
                error = null
            )
        }.onFailure { err ->
            _state.value = _state.value.copy(
                loading = false,
                error = if (_state.value.resources.isNotEmpty()) null else parseErrorMessage(err)
            )
        }
    }

    fun clear() {
        offlineDb.clearAll()
        _state.value = WorkspaceDataState()
    }

    suspend fun extractMetadata(url: String): Result<ExtractedMetadataDto> {
        return runCatching { api.extractMetadata(app.knowhere.space.data.remote.MetadataExtractRequest(url)) }
            .recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun saveResource(
        type: String,
        title: String?,
        description: String,
        categoryId: String,
        url: String? = null,
        noteBody: String? = null,
        metadata: ExtractedMetadataDto? = null,
        locked: Boolean = false,
        intentType: String = "unclassified",
        remindAt: String? = null,
        fileUri: Uri? = null,
        fileMimeType: String? = null
    ): Result<ResourceDto> {
        var createdId: String? = null
        val createReq = CreateResourceRequest(
            type = type,
            title = title?.takeIf { it.isNotBlank() },
            description = description.trim(),
            categoryId = categoryId,
            url = url?.takeIf { it.isNotBlank() },
            noteBody = noteBody?.takeIf { it.isNotBlank() },
            metadata = metadata,
            locked = locked,
            intentType = intentType,
            remindAt = remindAt
        )
        return runCatching {
            val created = api.createResource(createReq)
            createdId = created.id

            val finalResource = if (fileUri != null) {
                uploadFile(created.id, fileUri, fileMimeType)
            } else {
                created
            }

            offlineDb.upsertResource(finalResource)
            _state.value = _state.value.copy(
                resources = listOf(finalResource) + _state.value.resources.filterNot { it.id == finalResource.id }
            )
            refresh(background = true)
            finalResource
        }.recoverCatching { err ->
            createdId?.let { id -> runCatching { api.deleteResource(id) } }
            if (err !is HttpException && fileUri == null) {
                val localId = "local_${System.currentTimeMillis()}"
                val nowIso = java.time.Instant.now().toString()
                val localRes = ResourceDto(
                    id = localId,
                    type = type,
                    title = title?.takeIf { it.isNotBlank() } ?: url ?: "Offline $type",
                    description = description.trim(),
                    categoryId = categoryId,
                    url = url,
                    noteBody = noteBody,
                    metadata = metadata,
                    locked = locked,
                    intentType = intentType,
                    remindAt = remindAt,
                    createdAt = nowIso,
                    updatedAt = nowIso
                )
                offlineDb.upsertResource(localRes)
                offlineDb.enqueueMutation(
                    operation = "CREATE",
                    resourceId = localId,
                    payloadJson = json.encodeToString(CreateResourceRequest.serializer(), createReq)
                )
                SyncWorker.schedule(context)
                _state.value = _state.value.copy(
                    resources = listOf(localRes) + _state.value.resources
                )
                return@recoverCatching localRes
            }
            throw Exception(parseErrorMessage(err))
        }.also {
            _state.value = _state.value.copy(uploadProgress = null)
        }
    }

    private suspend fun uploadFile(resourceId: String, uri: Uri, mimeType: String?): ResourceDto {
        val resolver = context.contentResolver
        val resolvedMime = mimeType ?: resolver.getType(uri) ?: "application/octet-stream"
        val fileName = queryFileName(uri) ?: "upload"
        val bytes = resolver.openInputStream(uri)?.use { it.readBytes() }
            ?: throw IllegalStateException("Unable to read selected file.")

        if (bytes.size > 25 * 1024 * 1024) {
            throw IllegalArgumentException("File exceeds the 25 MB limit.")
        }

        val requestBody = object : RequestBody() {
            override fun contentType() = resolvedMime.toMediaTypeOrNull()
            override fun contentLength() = bytes.size.toLong()
            override fun writeTo(sink: BufferedSink) {
                val chunkSize = 16 * 1024
                var offset = 0
                while (offset < bytes.size) {
                    val toWrite = minOf(chunkSize, bytes.size - offset)
                    sink.write(bytes, offset, toWrite)
                    offset += toWrite
                    _state.value = _state.value.copy(
                        uploadProgress = offset.toFloat() / bytes.size.toFloat()
                    )
                }
            }
        }
        val part = MultipartBody.Part.createFormData("file", fileName, requestBody)
        return api.uploadResourceFile(resourceId, part)
    }

    private fun queryFileName(uri: Uri): String? {
        return context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
            val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (idx >= 0 && cursor.moveToFirst()) cursor.getString(idx) else null
        }
    }

    suspend fun updateResource(id: String, fields: Map<String, Any?>): Result<ResourceDto> {
        val patch = JsonObject(fields.mapValues { (_, v) -> toJsonElement(v) })
        return runCatching {
            val updated = api.updateResource(id, patch)
            offlineDb.upsertResource(updated)
            _state.value = _state.value.copy(
                resources = _state.value.resources.map { if (it.id == id) updated else it }
            )
            refresh(background = true)
            updated
        }.recoverCatching { err ->
            if (err !is HttpException) {
                val existing = _state.value.resources.find { it.id == id }
                if (existing != null) {
                    offlineDb.enqueueMutation("UPDATE", id, patch.toString())
                    SyncWorker.schedule(context)
                    return@recoverCatching existing
                }
            }
            throw Exception(parseErrorMessage(err))
        }
    }

    suspend fun permanentlyDelete(id: String): Result<Unit> {
        return runCatching {
            api.deleteResource(id)
            _state.value = _state.value.copy(
                resources = _state.value.resources.filterNot { it.id == id }
            )
            refresh(background = true)
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun emptyTrash(): Result<Unit> {
        return runCatching {
            api.emptyTrash()
            refresh(background = false)
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun recordView(id: String, type: String = "open") {
        runCatching { api.recordView(id, RecordViewRequest(type)) }
            .onSuccess { res ->
                _state.value = _state.value.copy(
                    resources = _state.value.resources.map {
                        if (it.id == id) it.copy(viewCount = res.viewCount, lastViewedAt = res.lastViewedAt) else it
                    }
                )
            }
    }

    suspend fun addCategory(name: String): Result<CategoryDto> {
        return runCatching {
            val created = api.createCategory(CreateCategoryRequest(name.trim()))
            _state.value = _state.value.copy(
                categories = (_state.value.categories + created).sortedBy { it.order }
            )
            created
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun updatePreferences(view: String? = null, density: String? = null): Result<UserProfileDto> {
        return runCatching {
            val updated = api.updateProfile(
                ProfilePatchRequest(preferences = UserPreferencesPatch(density = density, view = view))
            )
            _state.value = _state.value.copy(profile = updated)
            updated
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun trackSearch(query: String, resultsCount: Int) {
        if (query.isBlank()) return
        runCatching { api.trackSearch(TrackSearchRequest(query, resultsCount)) }
    }

    suspend fun getDashboard(): Result<DashboardResponseDto> {
        return runCatching { api.getDashboard() }
            .recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun getInterests(): Result<List<InterestClusterDto>> {
        return runCatching { api.getInterests().interests }
            .recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun updateMilestones(resourceId: String, milestones: List<MilestoneDto>): Result<ResourceDto> {
        return runCatching {
            val patch = JsonObject(mapOf("milestones" to json.encodeToJsonElement(milestones)))
            val updated = api.updateResource(resourceId, patch)
            _state.value = _state.value.copy(
                resources = _state.value.resources.map { if (it.id == resourceId) updated else it }
            )
            refresh(background = true)
            updated
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun setupVault(pin: String): Result<Unit> {
        return runCatching {
            api.setupVault(VaultPinRequest(pin))
            refresh(background = true)
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun verifyVault(pin: String): Result<Unit> {
        return runCatching {
            api.verifyVault(VaultPinRequest(pin))
            Unit
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun resetVault(): Result<Unit> {
        return runCatching {
            api.resetVault()
            refresh(background = false)
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun renameCategory(id: String, name: String): Result<CategoryDto> {
        return runCatching {
            val updated = api.renameCategory(id, CreateCategoryRequest(name.trim()))
            _state.value = _state.value.copy(
                categories = _state.value.categories.map { if (it.id == id) updated else it }
            )
            updated
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun reorderCategories(orderIds: List<String>): Result<List<CategoryDto>> {
        return runCatching {
            val updated = api.reorderCategories(ReorderCategoriesRequest(orderIds)).sortedBy { it.order }
            _state.value = _state.value.copy(categories = updated)
            updated
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun deleteCategory(id: String, destinationId: String): Result<Unit> {
        return runCatching {
            api.deleteCategory(id, DeleteCategoryRequest(destinationId))
            refresh(background = false)
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun exportLibrary(format: String): Result<ExportResponseDto> {
        return runCatching { api.exportLibrary(format) }
            .recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun sendTestPush(): Result<app.knowhere.space.data.remote.PushTestResponse> {
        return runCatching { api.sendTestPush() }
            .recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun deleteAccount(): Result<Unit> {
        return runCatching {
            api.deleteAccount()
            Unit
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun getInstagramStatus(): Result<app.knowhere.space.data.remote.InstagramIntegrationStatusDto> {
        return runCatching { api.getInstagramStatus() }
            .recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun createInstagramPairing(): Result<app.knowhere.space.data.remote.InstagramPairingResponseDto> {
        return runCatching { api.createInstagramPairing() }
            .recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun cancelInstagramPairing(): Result<Unit> {
        return runCatching {
            api.cancelInstagramPairing()
            Unit
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun disconnectInstagram(): Result<Unit> {
        return runCatching {
            api.disconnectInstagram()
            Unit
        }.recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun updateInstagramPreferences(
        patch: app.knowhere.space.data.remote.InstagramPreferencesPatchRequest
    ): Result<app.knowhere.space.data.remote.InstagramPreferencesDto> {
        return runCatching { api.updateInstagramPreferences(patch) }
            .recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun getInstagramActivity(): Result<List<app.knowhere.space.data.remote.InstagramActivityItemDto>> {
        return runCatching { api.getInstagramActivity().activity }
            .recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    suspend fun retryInstagramActivity(id: String): Result<String> {
        return runCatching { api.retryInstagramActivity(id).status }
            .recoverCatching { throw Exception(parseErrorMessage(it)) }
    }

    private fun toJsonElement(value: Any?): JsonElement = when (value) {
        null -> JsonNull
        is Boolean -> JsonPrimitive(value)
        is Number -> JsonPrimitive(value)
        is String -> JsonPrimitive(value)
        else -> JsonPrimitive(value.toString())
    }

    private fun parseErrorMessage(throwable: Throwable): String {
        if (throwable is HttpException) {
            val raw = throwable.response()?.errorBody()?.string()
            val msg = raw?.let {
                runCatching { json.decodeFromString<ApiErrorResponse>(it).error }.getOrNull()
            }
            return msg ?: "Request failed (${throwable.code()})."
        }
        return throwable.localizedMessage ?: "Network error."
    }
}
