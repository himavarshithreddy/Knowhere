package app.knowhere.space.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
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
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.ui.components.KnowhereFilterPill
import app.knowhere.space.ui.components.resourceDisplayTitle
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.launch

private enum class MissionTab(val label: String) {
    ACTIVE("Active"),
    PLANNED("Planned"),
    COMPLETED("Completed"),
    DORMANT("Dormant"),
    ALL("All")
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MissionsScreen(
    dataState: WorkspaceDataState,
    onOpenMission: (ResourceDto) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalKnowhereColors.current
    val scope = rememberCoroutineScope()
    val dataRepo = KnowhereApp.instance.dataRepository
    var tab by remember { mutableStateOf(MissionTab.ACTIVE) }

    val missions = remember(dataState.resources) {
        dataState.resources.filter { it.deletedAt == null && !it.archived && it.intentType == "mission" }
    }

    val active = remember(missions) { missions.filter { it.actionStatus == "in_progress" } }
    val planned = remember(missions) { missions.filter { it.actionStatus == "saved" } }
    val completed = remember(missions) { missions.filter { it.actionStatus == "completed" } }
    val dormant = remember(missions) { missions.filter { it.actionStatus == "dormant" } }

    val displayed = when (tab) {
        MissionTab.ACTIVE -> active
        MissionTab.PLANNED -> planned
        MissionTab.COMPLETED -> completed
        MissionTab.DORMANT -> dormant
        MissionTab.ALL -> missions
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Column(modifier = Modifier.padding(top = 8.dp)) {
            Text("ACTION CENTER", style = MaterialTheme.typography.labelSmall, color = colors.accent)
            Text("Missions", style = MaterialTheme.typography.headlineMedium, color = colors.text)
        }

        FlowRow(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            MissionTab.entries.forEach { item ->
                val count = when (item) {
                    MissionTab.ACTIVE -> active.size
                    MissionTab.PLANNED -> planned.size
                    MissionTab.COMPLETED -> completed.size
                    MissionTab.DORMANT -> dormant.size
                    MissionTab.ALL -> missions.size
                }
                KnowhereFilterPill(
                    label = item.label,
                    count = count,
                    selected = tab == item,
                    onClick = { tab = item }
                )
            }
        }

        if (displayed.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.padding(horizontal = 24.dp)
                ) {
                    Text(
                        text = "No ${tab.label.lowercase()} missions.",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.text
                    )
                    Text(
                        text = "Open any discovery in Library and set its intent to Mission.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.muted
                    )
                }
            }
        } else {
            LazyColumn(
                contentPadding = PaddingValues(bottom = 96.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.weight(1f)
            ) {
                items(displayed, key = { it.id }) { mission ->
                    val isDone = mission.actionStatus == "completed"
                    val totalM = mission.milestones.size
                    val doneM = mission.milestones.count { it.completed }
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenMission(mission) },
                        colors = CardDefaults.cardColors(containerColor = colors.surface),
                        border = BorderStroke(1.dp, colors.line),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Checkbox(
                                checked = isDone,
                                onCheckedChange = {
                                    scope.launch {
                                        dataRepo.updateResource(
                                            mission.id,
                                            mapOf("actionStatus" to if (isDone) "in_progress" else "completed")
                                        )
                                    }
                                }
                            )
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    text = resourceDisplayTitle(mission),
                                    style = MaterialTheme.typography.titleMedium.copy(
                                        textDecoration = if (isDone) TextDecoration.LineThrough else TextDecoration.None
                                    ),
                                    color = if (isDone) colors.muted else colors.text
                                )
                                if (totalM > 0) {
                                    LinearProgressIndicator(
                                        progress = { doneM.toFloat() / totalM.toFloat() },
                                        modifier = Modifier.fillMaxWidth(),
                                        color = colors.accent
                                    )
                                    Text(
                                        text = "$doneM/$totalM milestones",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = colors.muted
                                    )
                                }
                                mission.targetDate?.take(10)?.let { date ->
                                    Text("Due $date", style = MaterialTheme.typography.labelSmall, color = colors.accent)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
