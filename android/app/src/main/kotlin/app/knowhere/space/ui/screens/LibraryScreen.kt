package app.knowhere.space.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.knowhere.space.KnowhereApp
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.ui.components.KnowhereFilterPill
import app.knowhere.space.ui.components.KnowhereSearchBar
import app.knowhere.space.ui.components.KnowhereSegmentedBar
import app.knowhere.space.ui.components.ResourceCard
import app.knowhere.space.ui.components.resourceDisplayTitle
import app.knowhere.space.ui.logic.filterAndSortResources
import app.knowhere.space.ui.logic.filterBaseResources
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.Instant

enum class LibraryMode { LIBRARY, FAVORITES, ARCHIVE, TRASH }

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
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
    var selectedTags by remember { mutableStateOf<Set<String>>(emptySet()) }
    var sortOrder by remember { mutableStateOf("newest") }
    var showFiltersSheet by remember { mutableStateOf(false) }
    var showEmptyTrashConfirm by remember { mutableStateOf(false) }
    var pendingPermanentDelete by remember { mutableStateOf<ResourceDto?>(null) }

    LaunchedEffect(initialTagFilter) {
        if (!initialTagFilter.isNullOrBlank()) {
            selectedTags = setOf(initialTagFilter)
            browseMode = "resources"
            onClearInitialTag()
        }
    }

    val viewMode = dataState.profile?.preferences?.view ?: "grid"
    val categoriesById = remember(dataState.categories) {
        dataState.categories.associateBy { it.id }
    }

    val baseResources = remember(dataState.resources, mode) {
        filterBaseResources(dataState.resources, mode)
    }

    val availableTags = remember(baseResources) {
        baseResources.flatMap { it.tags }.map { it.trim() }.filter { it.isNotEmpty() }.distinct().sorted()
    }

    val hasActiveFilters = selectedCategoryId != null ||
        intentFilter != "all" ||
        selectedTags.isNotEmpty() ||
        sortOrder != "newest"

    val isSearching = query.isNotBlank() || selectedTags.isNotEmpty() || intentFilter != "all"
    val showingCategories = mode == LibraryMode.LIBRARY &&
        browseMode == "categories" &&
        selectedCategoryId == null &&
        !isSearching

    BackHandler(enabled = mode == LibraryMode.LIBRARY && (selectedCategoryId != null || browseMode == "resources")) {
        if (selectedCategoryId != null) {
            selectedCategoryId = null
        } else if (browseMode == "resources") {
            browseMode = "categories"
        }
    }

    val filteredResources = remember(
        baseResources,
        selectedCategoryId,
        intentFilter,
        selectedTags,
        query,
        sortOrder,
        categoriesById
    ) {
        filterAndSortResources(
            baseResources = baseResources,
            selectedCategoryId = selectedCategoryId,
            intentFilter = intentFilter,
            selectedTags = selectedTags,
            query = query,
            sortOrder = sortOrder,
            categoriesById = categoriesById
        )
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
                Surface(
                    color = if (hasActiveFilters) colors.accent.copy(alpha = 0.14f) else colors.surface,
                    border = BorderStroke(1.dp, if (hasActiveFilters) colors.accent else colors.line),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Box {
                        IconButton(onClick = { showFiltersSheet = true }) {
                            Icon(
                                imageVector = Icons.Rounded.Tune,
                                contentDescription = "Filter, sort, and layout",
                                tint = colors.accent
                            )
                        }
                        if (hasActiveFilters) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .padding(8.dp)
                                    .size(7.dp)
                                    .background(colors.accent, CircleShape)
                            )
                        }
                    }
                }
            }
        }

        // Modern Search Toolbar
        KnowhereSearchBar(
            query = query,
            onQueryChange = { query = it }
        )

        // Modern Segmented Switch (Clusters / All discoveries)
        if (mode == LibraryMode.LIBRARY) {
            KnowhereSegmentedBar(
                options = listOf("Clusters", "All discoveries"),
                selectedIndex = if (browseMode == "categories" && selectedCategoryId == null) 0 else 1,
                onSelect = { idx ->
                    browseMode = if (idx == 0) "categories" else "resources"
                    selectedCategoryId = null
                }
            )
        }

        if (hasActiveFilters) {
            FlowRow(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                selectedCategoryId?.let { catId ->
                    KnowhereFilterPill(
                        label = "${categoriesById[catId]?.name ?: "Cluster"} ×",
                        selected = true,
                        onClick = { selectedCategoryId = null }
                    )
                }
                if (intentFilter != "all") {
                    KnowhereFilterPill(
                        label = "${intentFilter.replaceFirstChar { it.uppercase() }} ×",
                        selected = true,
                        onClick = { intentFilter = "all" }
                    )
                }
                if (sortOrder != "newest") {
                    val sortLabel = if (sortOrder == "oldest") "Oldest" else "A-Z"
                    KnowhereFilterPill(
                        label = "$sortLabel ×",
                        selected = true,
                        onClick = { sortOrder = "newest" }
                    )
                }
                selectedTags.forEach { tag ->
                    KnowhereFilterPill(
                        label = "#$tag ×",
                        selected = true,
                        onClick = { selectedTags = selectedTags - tag }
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
                if (viewMode == "list") {
                    LazyColumn(
                        contentPadding = PaddingValues(bottom = 96.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        items(sortedCategories, key = { it.id }) { cat ->
                            val count = baseResources.count { it.categoryId == cat.id }
                            CategoryListRow(
                                category = cat,
                                count = count,
                                onClick = { selectedCategoryId = cat.id }
                            )
                        }
                    }
                } else {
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

    if (showFiltersSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showFiltersSheet = false },
            sheetState = sheetState,
            containerColor = colors.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Text("Filters & Layout", style = MaterialTheme.typography.headlineSmall, color = colors.text)

                // Layout
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("LAYOUT", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                    val layoutOptions = if (showingCategories) {
                        listOf("grid" to "Grid", "list" to "List")
                    } else {
                        listOf("grid" to "Grid", "list" to "List", "detail" to "Detail")
                    }
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        layoutOptions.forEach { (key, label) ->
                            val isSelected = if (showingCategories && viewMode == "detail") key == "grid" else viewMode == key
                            KnowhereFilterPill(
                                label = label,
                                selected = isSelected,
                                onClick = { scope.launch { dataRepo.updatePreferences(view = key) } }
                            )
                        }
                    }
                }

                // Cluster
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("CLUSTER", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        KnowhereFilterPill(
                            label = "All clusters",
                            selected = selectedCategoryId == null,
                            onClick = { selectedCategoryId = null }
                        )
                        dataState.categories.forEach { cat ->
                            KnowhereFilterPill(
                                label = cat.name,
                                selected = selectedCategoryId == cat.id,
                                onClick = {
                                    selectedCategoryId = cat.id
                                    if (mode == LibraryMode.LIBRARY) browseMode = "resources"
                                }
                            )
                        }
                    }
                }

                // Intent
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("INTENT", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf("all" to "All intents", "knowledge" to "Knowledge", "mission" to "Mission").forEach { (key, label) ->
                            KnowhereFilterPill(
                                label = label,
                                selected = intentFilter == key,
                                onClick = { intentFilter = key }
                            )
                        }
                    }
                }

                // Sort
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("SORT BY", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                    val sortOptions = if (showingCategories) {
                        listOf("newest" to "Default order", "az" to "A-Z")
                    } else {
                        listOf("newest" to "Newest", "oldest" to "Oldest", "az" to "A-Z")
                    }
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        sortOptions.forEach { (key, label) ->
                            KnowhereFilterPill(
                                label = label,
                                selected = sortOrder == key,
                                onClick = { sortOrder = key }
                            )
                        }
                    }
                }

                // Tags
                if (availableTags.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("TAGS", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            availableTags.forEach { tag ->
                                val selected = tag in selectedTags
                                KnowhereFilterPill(
                                    label = "#$tag",
                                    selected = selected,
                                    onClick = {
                                        selectedTags = if (selected) selectedTags - tag else selectedTags + tag
                                    }
                                )
                            }
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    OutlinedButton(
                        onClick = {
                            selectedCategoryId = null
                            intentFilter = "all"
                            selectedTags = emptySet()
                            sortOrder = "newest"
                        },
                        shape = MaterialTheme.shapes.medium,
                        border = BorderStroke(1.dp, colors.line),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = colors.text),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Reset all")
                    }
                    Button(
                        onClick = { showFiltersSheet = false },
                        shape = MaterialTheme.shapes.medium,
                        colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Done")
                    }
                }
            }
        }
    }
}

@Composable
private fun CategoryListRow(
    category: CategoryDto,
    count: Int,
    onClick: () -> Unit
) {
    val colors = LocalKnowhereColors.current
    val countLabel = if (count == 1) "1 discovery" else "$count discoveries"
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = colors.surface),
        border = BorderStroke(1.dp, colors.line)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .background(colors.accent.copy(alpha = 0.12f), CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Rounded.Folder, contentDescription = null, tint = colors.accent, modifier = Modifier.size(18.dp))
            }
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = category.name,
                    style = MaterialTheme.typography.titleMedium,
                    color = colors.text,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = countLabel,
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.muted
                )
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
    val countLabel = if (count == 1) "1 item" else "$count items"
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = colors.surface),
        border = BorderStroke(1.dp, colors.line)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(36.dp)
                        .background(colors.accent.copy(alpha = 0.12f), CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Rounded.Folder, contentDescription = null, tint = colors.accent, modifier = Modifier.size(18.dp))
                }
                Surface(
                    color = colors.surface2,
                    shape = RoundedCornerShape(999.dp),
                    border = BorderStroke(1.dp, colors.line)
                ) {
                    Text(
                        text = countLabel,
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.muted,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }
            Text(
                text = category.name,
                style = MaterialTheme.typography.titleMedium,
                color = colors.text,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
