package app.knowhere.space.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.knowhere.space.KnowhereApp
import app.knowhere.space.data.remote.DashboardResponseDto
import app.knowhere.space.data.remote.InterestClusterDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.ui.components.resourceDisplayTitle
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import java.time.Instant

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DashboardScreen(
    onOpenResource: (ResourceDto) -> Unit,
    onTagClick: (String) -> Unit,
    onShowMessage: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalKnowhereColors.current
    val scope = rememberCoroutineScope()
    val dataRepo = KnowhereApp.instance.dataRepository

    var dashboard by remember { mutableStateOf<DashboardResponseDto?>(null) }
    var interests by remember { mutableStateOf<List<InterestClusterDto>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }

    fun loadDashboard() {
        loading = dashboard == null
        error = null
        scope.launch {
            val dashDeferred = async { dataRepo.getDashboard() }
            val interestsDeferred = async { dataRepo.getInterests() }
            dashDeferred.await()
                .onSuccess { dashboard = it }
                .onFailure { error = it.message }
            interestsDeferred.await()
                .onSuccess { interests = it }
            loading = false
        }
    }

    LaunchedEffect(Unit) {
        loadDashboard()
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("MEMORY SYSTEM", style = MaterialTheme.typography.labelSmall, color = colors.accent)
                    Text("Dashboard", style = MaterialTheme.typography.headlineMedium, color = colors.text)
                }
                IconButton(onClick = { loadDashboard() }) {
                    Icon(Icons.Rounded.Refresh, contentDescription = "Refresh", tint = colors.accent)
                }
            }
        }

        if (loading && dashboard == null) {
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(48.dp),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator(color = colors.accent)
                }
            }
        } else if (error != null && dashboard == null) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(error ?: "Failed to load dashboard.", color = colors.danger)
                    OutlinedButton(onClick = { loadDashboard() }) {
                        Text("Retry")
                    }
                }
            }
        }

        dashboard?.let { data ->
            data.intelligence?.let { intel ->
                item {
                    Surface(
                        color = colors.accent.copy(alpha = 0.08f),
                        border = BorderStroke(1.dp, colors.accent.copy(alpha = 0.28f)),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text("INTELLIGENCE", style = MaterialTheme.typography.labelSmall, color = colors.accent)
                            if (intel.summary.isNotBlank()) {
                                Text(intel.summary, style = MaterialTheme.typography.bodyMedium, color = colors.text)
                            }
                            if (intel.keyMetrics.isNotEmpty()) {
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    intel.keyMetrics.forEach { metric ->
                                        Surface(
                                            color = colors.surface,
                                            border = BorderStroke(1.dp, colors.line),
                                            shape = RoundedCornerShape(8.dp)
                                        ) {
                                            Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                                                Text(metric.label, style = MaterialTheme.typography.labelSmall, color = colors.muted)
                                                Text(metric.value, style = MaterialTheme.typography.titleMedium, color = colors.text)
                                            }
                                        }
                                    }
                                }
                            }
                            if (intel.actionableAdvice.isNotEmpty()) {
                                intel.actionableAdvice.take(2).forEach { advice ->
                                    Text("• $advice", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                                }
                            }
                        }
                    }
                }
            }

            if (data.transmissions.isNotEmpty()) {
                item {
                    SectionHeader("TRANSMISSIONS")
                }
                items(data.transmissions.size) { idx ->
                    val tx = data.transmissions[idx]
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenResource(tx.resource) },
                        colors = CardDefaults.cardColors(containerColor = colors.surface),
                        border = BorderStroke(1.dp, colors.line)
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            if (tx.reason.isNotBlank()) {
                                Text(tx.reason.uppercase(), style = MaterialTheme.typography.labelSmall, color = colors.accent)
                            }
                            Text(resourceDisplayTitle(tx.resource), style = MaterialTheme.typography.titleMedium, color = colors.text)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(onClick = {
                                    scope.launch {
                                        dataRepo.updateResource(tx.resource.id, mapOf("actionStatus" to "reviewed"))
                                        onShowMessage("Marked reviewed.")
                                        loadDashboard()
                                    }
                                }) { Text("Mark Reviewed") }
                                TextButton(onClick = {
                                    dashboard = data.copy(
                                        transmissions = data.transmissions.filterNot { it.resource.id == tx.resource.id }
                                    )
                                }) { Text("Dismiss") }
                            }
                        }
                    }
                }
            }

            if (interests.isNotEmpty()) {
                item {
                    SectionHeader("INTEREST MAP")
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.padding(top = 8.dp)
                    ) {
                        interests.forEach { cluster ->
                            AssistChip(
                                onClick = { onTagClick(cluster.tag) },
                                label = { Text("#${cluster.tag} (${cluster.resourceCount})") }
                            )
                        }
                    }
                }
            }

            if (data.transmissions.isEmpty() &&
                data.activeMissions.isEmpty() &&
                data.brokenPromises.isEmpty() &&
                data.opportunities.isEmpty()
            ) {
                item {
                    Surface(
                        color = colors.surface,
                        border = BorderStroke(1.dp, colors.line),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text("Your archive is quiet", style = MaterialTheme.typography.titleMedium, color = colors.text)
                            Text(
                                text = "Tap + to save your first link, video, or note — relevant signals and active missions will appear here.",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.muted
                            )
                        }
                    }
                }
            }

            item {
                SectionHeader("ACTIVE MISSIONS (${data.activeMissions.size})")
            }
            if (data.activeMissions.isEmpty()) {
                item {
                    Text(
                        text = "No active missions. Start a project or goal from your library.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.muted
                    )
                }
            } else {
                items(data.activeMissions.size) { idx ->
                    val mission = data.activeMissions[idx]
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onOpenResource(mission) },
                        colors = CardDefaults.cardColors(containerColor = colors.surface),
                        border = BorderStroke(1.dp, colors.line)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(resourceDisplayTitle(mission), style = MaterialTheme.typography.titleMedium, color = colors.text)
                                Text(
                                    text = "${mission.milestones.count { it.completed }}/${mission.milestones.size} milestones",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.muted
                                )
                            }
                            TextButton(onClick = {
                                scope.launch {
                                    dataRepo.updateResource(mission.id, mapOf("actionStatus" to "completed"))
                                    onShowMessage("Mission completed!")
                                    loadDashboard()
                                }
                            }) { Text("Complete") }
                        }
                    }
                }
            }

            if (data.brokenPromises.isNotEmpty()) {
                item { SectionHeader("BROKEN PROMISES") }
                items(data.brokenPromises.size) { idx ->
                    val item = data.brokenPromises[idx]
                    ActionableCard(
                        resource = item,
                        primaryLabel = "Start",
                        secondaryLabel = "Shelve",
                        onOpen = { onOpenResource(item) },
                        onPrimary = {
                            scope.launch {
                                dataRepo.updateResource(item.id, mapOf("actionStatus" to "in_progress"))
                                loadDashboard()
                            }
                        },
                        onSecondary = {
                            scope.launch {
                                dataRepo.updateResource(item.id, mapOf("actionStatus" to "archived"))
                                loadDashboard()
                            }
                        },
                        onTrash = {
                            scope.launch {
                                dataRepo.updateResource(item.id, mapOf("deletedAt" to Instant.now().toString()))
                                loadDashboard()
                            }
                        }
                    )
                }
            }

            if (data.opportunities.isNotEmpty()) {
                item { SectionHeader("OPPORTUNITIES") }
                items(data.opportunities.size) { idx ->
                    val item = data.opportunities[idx]
                    ActionableCard(
                        resource = item,
                        primaryLabel = "Explore",
                        secondaryLabel = "Park It",
                        onOpen = { onOpenResource(item) },
                        onPrimary = {
                            scope.launch {
                                dataRepo.updateResource(item.id, mapOf("actionStatus" to "reviewed"))
                                loadDashboard()
                            }
                        },
                        onSecondary = {
                            scope.launch {
                                dataRepo.updateResource(item.id, mapOf("actionStatus" to "archived"))
                                loadDashboard()
                            }
                        },
                        onTrash = {
                            scope.launch {
                                dataRepo.updateResource(item.id, mapOf("deletedAt" to Instant.now().toString()))
                                loadDashboard()
                            }
                        }
                    )
                }
            }
        }
    }
}

@Composable
private fun SectionHeader(title: String) {
    val colors = LocalKnowhereColors.current
    Text(
        text = title,
        style = MaterialTheme.typography.labelSmall,
        color = colors.accent
    )
}

@Composable
private fun ActionableCard(
    resource: ResourceDto,
    primaryLabel: String,
    secondaryLabel: String,
    onOpen: () -> Unit,
    onPrimary: () -> Unit,
    onSecondary: () -> Unit,
    onTrash: () -> Unit
) {
    val colors = LocalKnowhereColors.current
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onOpen),
        colors = CardDefaults.cardColors(containerColor = colors.surface),
        border = BorderStroke(1.dp, colors.line)
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(resourceDisplayTitle(resource), style = MaterialTheme.typography.titleMedium, color = colors.text)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = onPrimary) { Text(primaryLabel) }
                TextButton(onClick = onSecondary) { Text(secondaryLabel) }
                TextButton(onClick = onTrash) { Text("Trash", color = colors.danger) }
            }
        }
    }
}
