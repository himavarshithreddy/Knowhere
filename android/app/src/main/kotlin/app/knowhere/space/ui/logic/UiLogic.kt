package app.knowhere.space.ui.logic

import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.ui.components.resourceDisplayTitle
import app.knowhere.space.ui.screens.LibraryMode
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter

sealed interface ResourceValidationResult {
    data object Valid : ResourceValidationResult
    data object DuplicateUrl : ResourceValidationResult
    data class Invalid(val message: String) : ResourceValidationResult
}

fun validateResourceForm(
    type: String,
    selectedCategoryId: String,
    url: String,
    noteBody: String,
    hasSelectedFile: Boolean,
    existingResources: List<ResourceDto>,
    duplicateConfirmed: Boolean
): ResourceValidationResult {
    if (selectedCategoryId.isBlank()) {
        return ResourceValidationResult.Invalid("Select a cluster first.")
    }
    when (type) {
        "link" -> {
            val trimmed = url.trim()
            if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
                return ResourceValidationResult.Invalid("Enter a valid http:// or https:// URL.")
            }
            val isDuplicate = existingResources.any {
                it.deletedAt == null && it.url?.equals(trimmed, ignoreCase = true) == true
            }
            if (isDuplicate && !duplicateConfirmed) {
                return ResourceValidationResult.DuplicateUrl
            }
        }
        "note" -> if (noteBody.isBlank()) {
            return ResourceValidationResult.Invalid("Enter note content.")
        }
        "image", "pdf" -> if (!hasSelectedFile) {
            return ResourceValidationResult.Invalid("Select a file to upload.")
        }
    }
    return ResourceValidationResult.Valid
}

fun resolvePickedFileType(mimeType: String?): String? {
    if (mimeType == null) return "image"
    return when {
        mimeType == "application/pdf" -> "pdf"
        mimeType.startsWith("image/") -> "image"
        else -> null
    }
}

fun computeRemindAtIso(
    reminderMode: String,
    now: ZonedDateTime = ZonedDateTime.now(),
    customDateTime: ZonedDateTime? = null
): String? {
    val target = when (reminderMode) {
        "tonight" -> now.withHour(22).withMinute(0).withSecond(0).withNano(0)
        "tomorrow" -> now.plusDays(1).withHour(11).withMinute(0).withSecond(0).withNano(0)
        "day_after" -> now.plusDays(2).withHour(11).withMinute(0).withSecond(0).withNano(0)
        "custom" -> customDateTime ?: return null
        else -> return null
    }
    return DateTimeFormatter.ISO_INSTANT.format(target.toInstant())
}

fun filterBaseResources(
    resources: List<ResourceDto>,
    mode: LibraryMode
): List<ResourceDto> {
    return when (mode) {
        LibraryMode.TRASH -> resources.filter { it.deletedAt != null }
        LibraryMode.FAVORITES -> resources.filter { it.deletedAt == null && it.favorite }
        LibraryMode.ARCHIVE -> resources.filter { it.deletedAt == null && it.archived }
        LibraryMode.LIBRARY -> resources.filter { it.deletedAt == null && !it.archived }
    }
}

fun filterAndSortResources(
    baseResources: List<ResourceDto>,
    selectedCategoryId: String?,
    intentFilter: String,
    selectedTags: Set<String>,
    query: String,
    sortOrder: String,
    categoriesById: Map<String, CategoryDto>
): List<ResourceDto> {
    var list = baseResources
    if (selectedCategoryId != null) {
        list = list.filter { it.categoryId == selectedCategoryId }
    }
    if (intentFilter != "all") {
        list = list.filter { it.intentType == intentFilter }
    }
    if (selectedTags.isNotEmpty()) {
        list = list.filter { r -> r.tags.any { it in selectedTags } }
    }
    if (query.isNotBlank()) {
        val q = query.trim().lowercase()
        list = list.filter { r ->
            val catName = categoriesById[r.categoryId]?.name.orEmpty().lowercase()
            resourceDisplayTitle(r).lowercase().contains(q) ||
                r.description.lowercase().contains(q) ||
                (r.aiDescription?.lowercase()?.contains(q) == true) ||
                (r.url?.lowercase()?.contains(q) == true) ||
                (r.noteBody?.lowercase()?.contains(q) == true) ||
                catName.contains(q) ||
                r.tags.any { it.lowercase().contains(q) }
        }
    }
    return when (sortOrder) {
        "oldest" -> list.sortedBy { it.createdAt }
        "az" -> list.sortedBy { resourceDisplayTitle(it).lowercase() }
        else -> list.sortedByDescending { it.createdAt }
    }
}
