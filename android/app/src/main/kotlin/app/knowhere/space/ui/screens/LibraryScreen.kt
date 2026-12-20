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
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ViewList
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.ViewAgenda
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.knowhere.space.KnowhereApp
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.ui.components.ResourceCard
import app.knowhere.space.ui.components.resourceDisplayTitle
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.Instant

enum class LibraryMode { LIBRARY, FAVORITES, ARCHIVE, TRASH }

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun LibraryScreen(
    mode: LibraryMode,
    dataState: WorkspaceDataState,
    initialTagFilter: String? = null,
    onClearInitialTag: () -> Unit = {},
    onOpenResource: (ResourceDto) -> Unit,
    onShowUndoTrash: (ResourceDto) -> Unit,
    onShowMessage: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalKnowhereColors.current
    val scope = rememberCoroutineScope()
    val dataRepo = KnowhereApp.instance.dataRepository

    var query by remember { mutableStateOf("") }
    var browseMode by remember(mode) { mutableStateOf("categories") }
    var selectedCategoryId by remember(mode) { mutableStateOf<String?>(null) }
    var intentFilter by remember { mutableStateOf("all") }
    var selectedTag by remember { mutableStateOf<String?>(null) }
    var sortOrder by remember { mutableStateOf("newest") }
    var showEmptyTrashConfirm by remember { mutableStateOf(false) }
    var pendingPermanentDelete by remember { mutableStateOf<ResourceDto?>(null) }

    LaunchedEffect(initialTagFilter) {
        if (!initialTagFilter.isNullOrBlank()) {
            selectedTag = initialTagFilter
            browseMode = "resources"
            onClearInitialTag()
        }
    }

    val viewMode = dataState.profile?.preferences?.view ?: "grid"
    val categoriesById = remember(dataState.categories) {
        dataState.categories.associateBy { it.id }
    }

    val baseResources = remember(dataState.resources, mode) {
        when (mode) {
            LibraryMode.TRASH -> dataState.resources.filter { it.deletedAt != null }
            LibraryMode.FAVORITES -> dataState.resources.filter { it.deletedAt == null && it.favorite }
            LibraryMode.ARCHIVE -> dataState.resources.filter { it.deletedAt == null && it.archived }
            LibraryMode.LIBRARY -> dataState.resources.filter { it.deletedAt == null && !it.archived }
        }
    }

    val isSearching = query.isNotBlank() || selectedTag != null || intentFilter != "all"
    val showingCategories = mode == LibraryMode.LIBRARY &&
        browseMode == "categories" &&
        selectedCategoryId == null &&
        !isSearching

    val filteredResources = remember(
        baseResources,
        selectedCategoryId,
        intentFilter,
        selectedTag,
        query,
        sortOrder,
        categoriesById
    ) {
        var list = baseResources
        if (selectedCategoryId != null) {
            list = list.filter { it.categoryId == selectedCategoryId }
        }
        if (intentFilter != "all") {
            list = list.filter { it.intentType == intentFilter }
        }
        if (selectedTag != null) {
            list = list.filter { it.tags.contains(selectedTag) }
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
        when (sortOrder) {
            "oldest" -> list.sortedBy { it.createdAt }
            "az" -> list.sortedBy { resourceDisplayTitle(it).lowercase() }
            else -> list.sortedByDescending { it.createdAt }
        }
    }

    LaunchedEffect(query, filteredResources.size) {
        if (query.trim().isNotEmpty()) {
            delay(1500)
            dataRepo.trackSearch(query.trim(), filteredResources.size)
        }
    }

    if (showEmptyTrashConfirm) {
        AlertDialog(
            onDismissRequest = { showEmptyTrashConfirm = false },
            title = { Text("Empty Trash?") },
            text = { Text("Permanently delete all ${baseResources.size} items in Trash? This cannot be undone.") },
            confirmButton = {
                TextButton(onClick = {
                    showEmptyTrashConfirm = false
                    scope.launch {
                        dataRepo.emptyTrash()
                            .onSuccess { onShowMessage("Trash emptied.") }
                            .onFailure { onShowMessage(it.message ?: "Failed to empty trash.") }
                    }
                }) { Text("Empty Trash", color = colors.danger) }
            },
            dismissButton = {
                TextButton(onClick = { showEmptyTrashConfirm = false }) { Text("Cancel") }
            }
        )
    }

    pendingPermanentDelete?.let { target ->
        AlertDialog(
            onDismissRequest = { pendingPermanentDelete = null },
            title = { Text("Delete forever?") },
            text = { Text("Permanently delete \"${resourceDisplayTitle(target)}\"?") },
            confirmButton = {
                TextButton(onClick = {
                    pendingPermanentDelete = null
                    scope.launch {
                        dataRepo.permanentlyDelete(target.id)
                            .onSuccess { onShowMessage("Deleted permanently.") }
                    }
                }) { Text("Delete", color = colors.danger) }
            },
            dismissButton = {
                TextButton(onClick = { pendingPermanentDelete = null }) { Text("Cancel") }
            }
        )
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (selectedCategoryId != null && mode == LibraryMode.LIBRARY) {
                    IconButton(onClick = { selectedCategoryId = null }) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "All clusters", tint = colors.text)
                    }
                }
                Column {
                    val eyebrow = when {
                        showingCategories -> "${dataState.categories.size} CLUSTERS"
                        else -> "${filteredResources.size} DISCOVERIES"
                    }
                    Text(eyebrow, style = MaterialTheme.typography.labelSmall, color = colors.accent)
                    val heading = when {
                        selectedCategoryId != null -> categoriesById[selectedCategoryId]?.name ?: "Cluster"
                        mode == LibraryMode.FAVORITES -> "Favorites"
                        mode == LibraryMode.ARCHIVE -> "Archive"
                        mode == LibraryMode.TRASH -> "Trash"
                        else -> "Discoveries"
                    }
                    Text(heading, style = MaterialTheme.typography.headlineMedium, color = colors.text)
                }
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                if (mode == LibraryMode.TRASH && baseResources.isNotEmpty()) {
                    OutlinedButton(onClick = { showEmptyTrashConfirm = true }) {
                        Icon(Icons.Rounded.DeleteSweep, contentDescription = null, tint = colors.danger, modifier = Modifier.size(18.dp))
                        Text(" Empty", color = colors.danger)
                    }
                }
                IconButton(onClick = {
                    val next = when (viewMode) {
                        "grid" -> "list"
                        "list" -> if (showingCategories) "grid" else "detail"
                        else -> "grid"
                    }
                    scope.launch { dataRepo.updatePreferences(view = next) }
                }) {
                    val icon = when (viewMode) {
                        "list" -> Icons.AutoMirrored.Rounded.ViewList
                        "detail" -> Icons.Rounded.ViewAgenda
                        else -> Icons.Rounded.GridView
                    }
                    Icon(icon, contentDescription = "Switch view", tint = colors.text)
                }
            }
        }

        // Search
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            placeholder = { Text("Scan for signals...") },
            leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = colors.muted) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        // Browse toggle & filters
        if (mode == LibraryMode.LIBRARY) {
            SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                SegmentedButton(
                    selected = browseMode == "categories" && selectedCategoryId == null,
                    onClick = { browseMode = "categories"; selectedCategoryId = null },
                    shape = SegmentedButtonDefaults.itemShape(0, 2)
                ) { Text("Clusters") }
                SegmentedButton(
                    selected = browseMode == "resources" || selectedCategoryId != null,
                    onClick = { browseMode = "resources"; selectedCategoryId = null },
                    shape = SegmentedButtonDefaults.itemShape(1, 2)
                ) { Text("All discoveries") }
            }
        }

        if (!showingCategories) {
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                if (selectedTag != null) {
                    FilterChip(
                        selected = true,
                        onClick = { selectedTag = null },
                        label = { Text("#$selectedTag ×") }
                    )
                }
                listOf("all" to "All intents", "knowledge" to "Knowledge", "mission" to "Mission").forEach { (key, label) ->
                    FilterChip(
                        selected = intentFilter == key,
                        onClick = { intentFilter = key },
                        label = { Text(label) }
                    )
                }
                listOf("newest" to "Newest", "oldest" to "Oldest", "az" to "A-Z").forEach { (key, label) ->
                    FilterChip(
                        selected = sortOrder == key,
                        onClick = { sortOrder = key },
                        label = { Text(label) }
                    )
                }
            }
        }

        // Content
        when {
            dataState.loading && dataState.resources.isEmpty() -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = colors.accent)
                }
            }
            showingCategories -> {
                val sortedCategories = remember(dataState.categories, sortOrder) {
                    if (sortOrder == "az") dataState.categories.sortedBy { it.name.lowercase() }
                    else dataState.categories.sortedBy { it.order }
                }
                LazyVerticalGrid(
                    columns = GridCells.Fixed(2),
                    contentPadding = PaddingValues(bottom = 96.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    items(sortedCategories, key = { it.id }) { cat ->
                        val count = baseResources.count { it.categoryId == cat.id }
                        CategoryGridCard(
                            category = cat,
                            count = count,
                            onClick = { selectedCategoryId = cat.id }
                        )
                    }
                }
            }
            filteredResources.isEmpty() -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(
                        text = if (query.isNotBlank()) "No discoveries match \"$query\"." else "Nothing here yet.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.muted
                    )
                }
            }
            viewMode == "list" -> {
                LazyColumn(
                    contentPadding = PaddingValues(bottom = 96.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    items(filteredResources, key = { it.id }) { item ->
                        ResourceCard(
                            resource = item,
                            category = categoriesById[item.categoryId],
                            viewMode = "list",
                            isTrashMode = mode == LibraryMode.TRASH,
                            onOpen = { onOpenResource(item) },
                            onFavorite = {
                                scope.launch { dataRepo.updateResource(item.id, mapOf("favorite" to !item.favorite)) }
                            },
                            onArchive = {
                                scope.launch { dataRepo.updateResource(item.id, mapOf("archived" to !item.archived)) }
                            },
                            onTrashOrRestore = {
                                scope.launch {
                                    if (mode == LibraryMode.TRASH) {
                                        dataRepo.updateResource(item.id, mapOf("deletedAt" to null))
                                        onShowMessage("Restored.")
                                    } else {
                                        dataRepo.updateResource(item.id, mapOf("deletedAt" to Instant.now().toString()))
                                        onShowUndoTrash(item)
                                    }
                                }
                            },
                            onPermanentDelete = { pendingPermanentDelete = item }
                        )
                    }
                }
            }
            else -> {
                LazyVerticalGrid(
                    columns = GridCells.Fixed(if (viewMode == "detail") 1 else 2),
                    contentPadding = PaddingValues(bottom = 96.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    items(filteredResources, key = { it.id }) { item ->
                        ResourceCard(
                            resource = item,
                            category = categoriesById[item.categoryId],
                            viewMode = viewMode,
                            isTrashMode = mode == LibraryMode.TRASH,
                            onOpen = { onOpenResource(item) },
                            onFavorite = {
                                scope.launch { dataRepo.updateResource(item.id, mapOf("favorite" to !item.favorite)) }
                            },
                            onArchive = {
                                scope.launch { dataRepo.updateResource(item.id, mapOf("archived" to !item.archived)) }
                            },
                            onTrashOrRestore = {
                                scope.launch {
                                    if (mode == LibraryMode.TRASH) {
                                        dataRepo.updateResource(item.id, mapOf("deletedAt" to null))
                                        onShowMessage("Restored.")
                                    } else {
                                        dataRepo.updateResource(item.id, mapOf("deletedAt" to Instant.now().toString()))
                                        onShowUndoTrash(item)
                                    }
                                }
                            },
                            onPermanentDelete = { pendingPermanentDelete = item }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CategoryGridCard(
    category: CategoryDto,
    count: Int,
    onClick: () -> Unit
) {
    val colors = LocalKnowhereColors.current
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
        colors = CardDefaults.cardColors(containerColor = colors.surface),
        border = BorderStroke(1.dp, colors.line)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(Icons.Rounded.Folder, contentDescription = null, tint = colors.accent)
            Text(
                text = category.name,
                style = MaterialTheme.typography.titleMedium,
                color = colors.text,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = "$count discoveries",
                style = MaterialTheme.typography.labelSmall,
                color = colors.muted
            )
        }
    }
}
