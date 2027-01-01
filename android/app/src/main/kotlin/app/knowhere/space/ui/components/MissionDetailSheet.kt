package app.knowhere.space.ui.components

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
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import app.knowhere.space.KnowhereApp
import app.knowhere.space.data.remote.MilestoneDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.launch
import java.util.UUID

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun MissionDetailSheet(
    resource: ResourceDto,
    onDismiss: () -> Unit,
    onMessage: (String) -> Unit
) {
    val colors = LocalKnowhereColors.current
    val scope = rememberCoroutineScope()
    val dataRepo = KnowhereApp.instance.dataRepository
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var title by remember(resource.id) { mutableStateOf(resourceDisplayTitle(resource)) }
    var newMilestoneText by remember { mutableStateOf("") }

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
            Text("MISSION CONTROL", style = MaterialTheme.typography.labelSmall, color = colors.accent)

            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                label = { Text("Mission Title") },
                modifier = Modifier.fillMaxWidth()
            )
            Button(
                onClick = {
                    scope.launch {
                        dataRepo.updateResource(resource.id, mapOf("title" to title.trim()))
                            .onSuccess { onMessage("Mission updated.") }
                    }
                },
                shape = MaterialTheme.shapes.medium,
                colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
                modifier = Modifier.fillMaxWidth()
            ) { Text("Save Title") }

            Text("STATUS PROGRESSION", style = MaterialTheme.typography.labelSmall, color = colors.muted)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                    "saved" to "Planned",
                    "reviewed" to "Reviewed",
                    "in_progress" to "Active",
                    "completed" to "Completed"
                ).forEach { (status, label) ->
                    FilterChip(
                        selected = resource.actionStatus == status,
                        onClick = {
                            scope.launch {
                                dataRepo.updateResource(resource.id, mapOf("actionStatus" to status))
                            }
                        },
                        label = { Text(label) }
                    )
                }
            }

            Text("MILESTONES", style = MaterialTheme.typography.labelSmall, color = colors.muted)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = newMilestoneText,
                    onValueChange = { newMilestoneText = it },
                    placeholder = { Text("Add a milestone...") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                IconButton(onClick = {
                    val trimmed = newMilestoneText.trim()
                    if (trimmed.isNotEmpty()) {
                        val updated = resource.milestones + MilestoneDto(
                            id = "m_${System.currentTimeMillis()}_${UUID.randomUUID().toString().take(4)}",
                            text = trimmed,
                            completed = false
                        )
                        newMilestoneText = ""
                        scope.launch { dataRepo.updateMilestones(resource.id, updated) }
                    }
                }) {
                    Icon(Icons.Rounded.Add, contentDescription = "Add milestone", tint = colors.accent)
                }
            }

            if (resource.milestones.isEmpty()) {
                Text("No milestones yet.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
            } else {
                Surface(
                    color = colors.surface2,
                    border = BorderStroke(1.dp, colors.line),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(8.dp)) {
                        resource.milestones.forEach { milestone ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Checkbox(
                                    checked = milestone.completed,
                                    onCheckedChange = { checked ->
                                        val updated = resource.milestones.map {
                                            if (it.id == milestone.id) it.copy(completed = checked) else it
                                        }
                                        scope.launch { dataRepo.updateMilestones(resource.id, updated) }
                                    }
                                )
                                Text(
                                    text = milestone.text,
                                    style = MaterialTheme.typography.bodyMedium.copy(
                                        textDecoration = if (milestone.completed) TextDecoration.LineThrough else TextDecoration.None
                                    ),
                                    color = if (milestone.completed) colors.muted else colors.text,
                                    modifier = Modifier.weight(1f)
                                )
                                IconButton(onClick = {
                                    val updated = resource.milestones.filterNot { it.id == milestone.id }
                                    scope.launch { dataRepo.updateMilestones(resource.id, updated) }
                                }) {
                                    Icon(Icons.Rounded.Delete, contentDescription = "Remove", tint = colors.muted)
                                }
                            }
                        }
                    }
                }
            }

            if (resource.description.isNotBlank()) {
                Text("NOTES", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                Text(resource.description, style = MaterialTheme.typography.bodySmall, color = colors.text)
            }

            Spacer(Modifier.height(20.dp))
        }
    }
}
