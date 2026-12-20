package app.knowhere.space.ui.components

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.UploadFile
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import app.knowhere.space.KnowhereApp
import app.knowhere.space.SharedPayload
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.ExtractedMetadataDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter

private val RESOURCE_TYPES = listOf("link", "note", "image", "pdf")

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ResourceFormSheet(
    categories: List<CategoryDto>,
    existingResources: List<ResourceDto>,
    initialCategoryId: String?,
    hasVaultPin: Boolean,
    sharedPayload: SharedPayload? = null,
    uploadProgress: Float?,
    maxHeightFraction: Float? = null,
    onDismiss: () -> Unit,
    onSaved: (String) -> Unit
) {
    val colors = LocalKnowhereColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val dataRepo = KnowhereApp.instance.dataRepository
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    val extractedShareUrl = remember(sharedPayload) {
        sharedPayload?.text?.let { raw ->
            Regex("https?://[^\\s]+").find(raw)?.value
        }
    }

    val initialType = when {
        sharedPayload?.fileUri != null && sharedPayload.mimeType == "application/pdf" -> "pdf"
        sharedPayload?.fileUri != null -> "image"
        extractedShareUrl != null -> "link"
        !sharedPayload?.text.isNullOrBlank() -> "note"
        else -> "link"
    }

    var type by remember { mutableStateOf(initialType) }
    var url by remember {
        mutableStateOf(
            if (initialType == "link") extractedShareUrl.orEmpty() else ""
        )
    }
    var title by remember { mutableStateOf("") }
    var noteBody by remember {
        mutableStateOf(
            if (initialType == "note") sharedPayload?.text.orEmpty() else ""
        )
    }
    var description by remember { mutableStateOf("") }
    var locked by remember { mutableStateOf(false) }
    var showPinSetup by remember { mutableStateOf(false) }
    var selectedCategoryId by remember(categories, initialCategoryId) {
        mutableStateOf(
            initialCategoryId?.takeIf { id -> categories.any { it.id == id } }
                ?: categories.firstOrNull { it.isDefault }?.id
                ?: categories.firstOrNull()?.id.orEmpty()
        )
    }
    var newCategoryName by remember { mutableStateOf("") }
    var showNewCategory by remember { mutableStateOf(false) }
    var reminderMode by remember { mutableStateOf("none") }
    var metadata by remember { mutableStateOf<ExtractedMetadataDto?>(null) }
    var previewLoading by remember { mutableStateOf(false) }
    var selectedFileUri by remember { mutableStateOf<Uri?>(sharedPayload?.fileUri) }
    var selectedFileMime by remember { mutableStateOf<String?>(sharedPayload?.mimeType) }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var showDuplicateConfirm by remember { mutableStateOf(false) }

    val filePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            val mime = context.contentResolver.getType(uri)
            selectedFileUri = uri
            selectedFileMime = mime
            type = if (mime == "application/pdf") "pdf" else "image"
            error = null
        }
    }

    // 500ms debounced metadata extraction for link URLs
    LaunchedEffect(url, type) {
        if (type != "link") return@LaunchedEffect
        val trimmed = url.trim()
        if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
            metadata = null
            return@LaunchedEffect
        }
        delay(500)
        previewLoading = true
        dataRepo.extractMetadata(trimmed)
            .onSuccess { extracted ->
                metadata = extracted
                if (title.isBlank() && !extracted.title.isNullOrBlank()) {
                    title = extracted.title
                }
            }
        previewLoading = false
    }

    fun computeRemindAt(): String? {
        val now = ZonedDateTime.now()
        val target = when (reminderMode) {
            "tonight" -> now.withHour(22).withMinute(0).withSecond(0).withNano(0)
            "tomorrow" -> now.plusDays(1).withHour(11).withMinute(0).withSecond(0).withNano(0)
            "day_after" -> now.plusDays(2).withHour(11).withMinute(0).withSecond(0).withNano(0)
            else -> return null
        }
        return target.toInstant().let { DateTimeFormatter.ISO_INSTANT.format(it) }
    }

    fun executeSave() {
        saving = true
        error = null
        scope.launch {
            dataRepo.saveResource(
                type = type,
                title = title.ifBlank { null },
                description = description,
                categoryId = selectedCategoryId,
                url = if (type == "link") url.trim() else null,
                noteBody = if (type == "note") noteBody.trim() else null,
                metadata = if (type == "link") metadata else null,
                locked = locked,
                remindAt = computeRemindAt(),
                fileUri = if (type == "image" || type == "pdf") selectedFileUri else null,
                fileMimeType = selectedFileMime
            ).onSuccess {
                onSaved("Discovery logged.")
            }.onFailure { err ->
                error = err.message ?: "Failed to save discovery."
            }
            saving = false
        }
    }

    fun validateAndSave() {
        if (selectedCategoryId.isBlank()) {
            error = "Select a cluster first."
            return
        }
        when (type) {
            "link" -> {
                val trimmed = url.trim()
                if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
                    error = "Enter a valid http:// or https:// URL."
                    return
                }
                val isDuplicate = existingResources.any {
                    it.deletedAt == null && it.url?.equals(trimmed, ignoreCase = true) == true
                }
                if (isDuplicate && !showDuplicateConfirm) {
                    showDuplicateConfirm = true
                    return
                }
            }
            "note" -> if (noteBody.isBlank()) {
                error = "Enter note content."
                return
            }
            "image", "pdf" -> if (selectedFileUri == null) {
                error = "Select a file to upload."
                return
            }
        }
        executeSave()
    }

    if (showDuplicateConfirm) {
        AlertDialog(
            onDismissRequest = { showDuplicateConfirm = false },
            title = { Text("Duplicate URL") },
            text = { Text("You already saved this link. Save another copy anyway?") },
            confirmButton = {
                TextButton(onClick = {
                    showDuplicateConfirm = false
                    executeSave()
                }) { Text("Save anyway") }
            },
            dismissButton = {
                TextButton(onClick = { showDuplicateConfirm = false }) { Text("Cancel") }
            }
        )
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = colors.surface
    ) {
        val maxSheetHeight = maxHeightFraction?.let {
            (LocalConfiguration.current.screenHeightDp * it).dp
        }
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .then(if (maxSheetHeight != null) Modifier.heightIn(max = maxSheetHeight) else Modifier)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(
                text = "Log discovery",
                style = MaterialTheme.typography.headlineMedium,
                color = colors.text
            )

            SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                RESOURCE_TYPES.forEachIndexed { index, item ->
                    SegmentedButton(
                        selected = type == item,
                        onClick = { type = item; error = null },
                        shape = SegmentedButtonDefaults.itemShape(index = index, count = RESOURCE_TYPES.size)
                    ) {
                        Text(item.replaceFirstChar { it.uppercase() })
                    }
                }
            }

            when (type) {
                "link" -> {
                    OutlinedTextField(
                        value = url,
                        onValueChange = { url = it; error = null },
                        label = { Text("URL") },
                        placeholder = { Text("https://...") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (previewLoading) {
                        LinearProgressIndicator(modifier = Modifier.fillMaxWidth(), color = colors.accent)
                    } else if (metadata != null) {
                        Surface(
                            color = colors.surface2,
                            border = BorderStroke(1.dp, colors.line),
                            shape = MaterialTheme.shapes.medium,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(metadata?.siteName ?: "Preview", style = MaterialTheme.typography.labelSmall, color = colors.accent)
                                Text(metadata?.title ?: url, style = MaterialTheme.typography.titleMedium, color = colors.text)
                            }
                        }
                    }
                }
                "note" -> {
                    OutlinedTextField(
                        value = title,
                        onValueChange = { title = it },
                        label = { Text("Title (optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = noteBody,
                        onValueChange = { noteBody = it; error = null },
                        label = { Text("Note") },
                        minLines = 4,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                "image", "pdf" -> {
                    OutlinedTextField(
                        value = title,
                        onValueChange = { title = it },
                        label = { Text("Title (optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedButton(
                        onClick = {
                            filePicker.launch(
                                if (type == "pdf") arrayOf("application/pdf")
                                else arrayOf("image/jpeg", "image/png", "image/webp", "image/gif")
                            )
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.UploadFile, contentDescription = null)
                        Spacer(Modifier.size(8.dp))
                        Text(if (selectedFileUri != null) "File selected (tap to change)" else "Choose $type (max 25 MB)")
                    }
                }
            }

            OutlinedTextField(
                value = description,
                onValueChange = { description = it },
                label = { Text("Why did you save this?") },
                minLines = 2,
                modifier = Modifier.fillMaxWidth()
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("CLUSTER", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                TextButton(onClick = { showNewCategory = !showNewCategory }) {
                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Text("New cluster")
                }
            }

            if (showNewCategory) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = newCategoryName,
                        onValueChange = { newCategoryName = it },
                        label = { Text("Cluster name") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    Button(onClick = {
                        if (newCategoryName.isNotBlank()) {
                            scope.launch {
                                dataRepo.addCategory(newCategoryName)
                                    .onSuccess { created ->
                                        selectedCategoryId = created.id
                                        newCategoryName = ""
                                        showNewCategory = false
                                    }
                                    .onFailure { error = it.message }
                            }
                        }
                    }) { Text("Add") }
                }
            }

            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                categories.forEach { cat ->
                    FilterChip(
                        selected = selectedCategoryId == cat.id,
                        onClick = { selectedCategoryId = cat.id },
                        label = { Text(cat.name) }
                    )
                }
            }

            Text("REMINDER", style = MaterialTheme.typography.labelSmall, color = colors.muted)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("none" to "None", "tonight" to "Tonight", "tomorrow" to "Tomorrow", "day_after" to "2 Days").forEach { (key, label) ->
                    FilterChip(
                        selected = reminderMode == key,
                        onClick = { reminderMode = key },
                        label = { Text(label) }
                    )
                }
            }

            if (uploadProgress != null) {
                LinearProgressIndicator(progress = { uploadProgress }, modifier = Modifier.fillMaxWidth(), color = colors.accent)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Send to Vault (PIN lock)", style = MaterialTheme.typography.bodyMedium, color = colors.text)
                Switch(
                    checked = locked,
                    onCheckedChange = { next ->
                        if (next && !hasVaultPin) {
                            showPinSetup = true
                        } else {
                            locked = next
                        }
                    }
                )
            }

            error?.let {
                Text(it, style = MaterialTheme.typography.bodySmall, color = colors.danger)
            }

            Button(
                onClick = { validateAndSave() },
                enabled = !saving,
                colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (saving) "Saving..." else "Save Discovery")
            }

            Spacer(Modifier.height(20.dp))
        }
    }

    if (showPinSetup) {
        VaultPinDialog(
            isSetup = true,
            onDismiss = { showPinSetup = false },
            onSuccess = {
                showPinSetup = false
                locked = true
            }
        )
    }
}
