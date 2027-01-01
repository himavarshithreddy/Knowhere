package app.knowhere.space.ui.components

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.outlined.Archive
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import app.knowhere.space.KnowhereApp
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.ui.theme.LocalKnowhereColors
import coil3.compose.AsyncImage
import kotlinx.coroutines.launch
import java.time.Instant

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ResourceDetailSheet(
    resource: ResourceDto,
    categories: List<CategoryDto>,
    hasVaultPin: Boolean,
    onDismiss: () -> Unit,
    onTagClick: (String) -> Unit,
    onMessage: (String) -> Unit
) {
    val colors = LocalKnowhereColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val dataRepo = KnowhereApp.instance.dataRepository
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var title by remember(resource.id) { mutableStateOf(resourceDisplayTitle(resource)) }
    var description by remember(resource.id) { mutableStateOf(resource.description) }
    var saving by remember { mutableStateOf(false) }
    var pendingVaultAction by remember { mutableStateOf<Boolean?>(null) } // true=lock, false=unlock

    LaunchedEffect(resource.id) {
        dataRepo.recordView(resource.id, "open")
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = colors.surface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "${resource.type.uppercase()} · ${resource.viewCount} views",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.accent
                )
                Row {
                    IconButton(onClick = {
                        scope.launch {
                            dataRepo.updateResource(resource.id, mapOf("favorite" to !resource.favorite))
                        }
                    }) {
                        Icon(
                            imageVector = if (resource.favorite) Icons.Rounded.Favorite else Icons.Outlined.FavoriteBorder,
                            contentDescription = "Favorite",
                            tint = if (resource.favorite) colors.accent else colors.muted
                        )
                    }
                    IconButton(onClick = {
                        pendingVaultAction = !resource.locked
                    }) {
                        Icon(
                            imageVector = if (resource.locked) Icons.Rounded.Lock else Icons.Rounded.LockOpen,
                            contentDescription = if (resource.locked) "Remove from Vault" else "Send to Vault",
                            tint = if (resource.locked) colors.accent else colors.muted
                        )
                    }
                    IconButton(onClick = {
                        scope.launch {
                            dataRepo.updateResource(resource.id, mapOf("archived" to !resource.archived))
                            onMessage(if (resource.archived) "Unarchived." else "Archived.")
                        }
                    }) {
                        Icon(Icons.Outlined.Archive, contentDescription = "Archive", tint = colors.muted)
                    }
                    IconButton(onClick = {
                        scope.launch {
                            dataRepo.updateResource(resource.id, mapOf("deletedAt" to Instant.now().toString()))
                            onMessage("Moved to Trash.")
                            onDismiss()
                        }
                    }) {
                        Icon(Icons.Outlined.Delete, contentDescription = "Trash", tint = colors.danger)
                    }
                }
            }

            val previewUrl = resolvePreviewUrl(resource)
            if (previewUrl != null) {
                AsyncImage(
                    model = previewUrl,
                    contentDescription = title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(180.dp)
                        .clip(RoundedCornerShape(12.dp))
                )
            }

            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                label = { Text("Title") },
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = description,
                onValueChange = { description = it },
                label = { Text("Description") },
                minLines = 2,
                modifier = Modifier.fillMaxWidth()
            )

            Button(
                onClick = {
                    saving = true
                    scope.launch {
                        dataRepo.updateResource(
                            resource.id,
                            mapOf("title" to title.trim(), "description" to description.trim())
                        ).onSuccess { onMessage("Saved.") }
                        saving = false
                    }
                },
                enabled = !saving,
                shape = MaterialTheme.shapes.medium,
                colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(if (saving) "Saving..." else "Save Changes")
            }

            if (!resource.aiDescription.isNullOrBlank()) {
                Surface(
                    color = colors.surface2,
                    border = BorderStroke(1.dp, colors.accent.copy(alpha = 0.35f)),
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("AI SUMMARY", style = MaterialTheme.typography.labelSmall, color = colors.accent)
                        Text(resource.aiDescription, style = MaterialTheme.typography.bodySmall, color = colors.text)
                    }
                }
            }

            resource.source?.takeIf { it.platform == "instagram" }?.let { src ->
                Surface(
                    color = colors.surface2,
                    border = BorderStroke(1.dp, colors.line),
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "INSTAGRAM DM · ${src.contentType.uppercase()}",
                            style = MaterialTheme.typography.labelSmall,
                            color = colors.accent
                        )
                        src.mediaId?.takeIf { it.isNotBlank() }?.let { mediaId ->
                            Text("Media ID: $mediaId", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                        }
                        if (resource.url.isNullOrBlank()) {
                            Text(
                                text = "Permalink pending resolution",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.muted
                            )
                        }
                    }
                }
            }

            if (!resource.noteBody.isNullOrBlank()) {
                Surface(
                    color = colors.surface2,
                    border = BorderStroke(1.dp, colors.line),
                    shape = RoundedCornerShape(8.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = resource.noteBody,
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.text,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }

            Text("INTENT", style = MaterialTheme.typography.labelSmall, color = colors.muted)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("unclassified", "knowledge", "mission").forEach { intent ->
                    FilterChip(
                        selected = resource.intentType == intent,
                        onClick = {
                            scope.launch {
                                dataRepo.updateResource(resource.id, mapOf("intentType" to intent))
                            }
                        },
                        label = { Text(intent.replaceFirstChar { it.uppercase() }) }
                    )
                }
            }

            Text("CLUSTER", style = MaterialTheme.typography.labelSmall, color = colors.muted)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                categories.forEach { cat ->
                    FilterChip(
                        selected = resource.categoryId == cat.id,
                        onClick = {
                            scope.launch {
                                dataRepo.updateResource(resource.id, mapOf("categoryId" to cat.id))
                            }
                        },
                        label = { Text(cat.name) }
                    )
                }
            }

            if (resource.tags.isNotEmpty()) {
                Text("TAGS", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    resource.tags.forEach { tag ->
                        AssistChip(
                            onClick = { onTagClick(tag) },
                            label = { Text("#$tag") }
                        )
                    }
                }
            }

            val externalUrl = resource.url ?: resource.downloadUrl?.let {
                if (it.startsWith("/")) "${app.knowhere.space.BuildConfig.API_BASE_URL.trimEnd('/')}$it" else it
            }
            if (!externalUrl.isNullOrBlank()) {
                OutlinedButton(
                    onClick = {
                        scope.launch { dataRepo.recordView(resource.id, "use") }
                        runCatching {
                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(externalUrl)))
                        }
                    },
                    shape = MaterialTheme.shapes.medium,
                    border = BorderStroke(1.dp, colors.line),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.AutoMirrored.Rounded.OpenInNew, contentDescription = null)
                    Text("  Open Original", color = colors.text)
                }
            }

            Spacer(Modifier.height(20.dp))
        }
    }

    pendingVaultAction?.let { targetLocked ->
        VaultPinDialog(
            isSetup = targetLocked && !hasVaultPin,
            promptMessage = if (targetLocked && !hasVaultPin) {
                "Set a 4-digit PIN to add this discovery to your Vault."
            } else if (targetLocked) {
                "Verify PIN or Biometrics to add this discovery to your Vault."
            } else {
                "Verify PIN or Biometrics to remove this discovery from your Vault."
            },
            onDismiss = { pendingVaultAction = null },
            onSuccess = {
                val lockValue = targetLocked
                pendingVaultAction = null
                scope.launch {
                    dataRepo.updateResource(resource.id, mapOf("locked" to lockValue))
                        .onSuccess {
                            onMessage(if (lockValue) "Added to Vault." else "Removed from Vault.")
                        }
                }
            }
        )
    }
}
