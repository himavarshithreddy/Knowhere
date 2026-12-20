package app.knowhere.space.ui.screens

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Book
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.TrackChanges
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import app.knowhere.space.KnowhereApp
import app.knowhere.space.SharedPayload
import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.ui.components.MissionDetailSheet
import app.knowhere.space.ui.components.ResourceDetailSheet
import app.knowhere.space.ui.components.ResourceFormSheet
import app.knowhere.space.ui.components.VaultPinDialog
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.launch

private enum class WorkspaceTab { HOME, MISSIONS, LIBRARY, FAVORITES, SETTINGS, ARCHIVE, TRASH }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WorkspaceShell(
    user: AuthMeResponse,
    pendingShare: SharedPayload? = null,
    onConsumeShare: () -> Unit = {},
    pendingOpenResourceId: String? = null,
    onConsumeOpenResource: () -> Unit = {}
) {
    val colors = LocalKnowhereColors.current
    val scope = rememberCoroutineScope()
    val dataRepo = KnowhereApp.instance.dataRepository
    val dataState by dataRepo.state.collectAsState()
    val isDark by KnowhereApp.instance.themePreferences.isDarkTheme.collectAsState(initial = true)

    var activeTab by remember { mutableStateOf(WorkspaceTab.HOME) }
    var showCreateSheet by remember { mutableStateOf(false) }
    var activeSharePayload by remember { mutableStateOf<SharedPayload?>(null) }
    var selectedResource by remember { mutableStateOf<ResourceDto?>(null) }
    var selectedMission by remember { mutableStateOf<ResourceDto?>(null) }
    var pendingLockedResource by remember { mutableStateOf<ResourceDto?>(null) }
    var tagFilterForLibrary by remember { mutableStateOf<String?>(null) }
    val snackbarHostState = remember { SnackbarHostState() }

    fun openResourceWithVaultCheck(resource: ResourceDto) {
        if (resource.locked) {
            pendingLockedResource = resource
        } else {
            selectedResource = resource
        }
    }

    LaunchedEffect(user.uid) {
        dataRepo.refresh()
        runCatching {
            com.google.firebase.messaging.FirebaseMessaging.getInstance().token
                .addOnSuccessListener { fcmToken ->
                    if (!fcmToken.isNullOrBlank()) {
                        scope.launch {
                            runCatching {
                                KnowhereApp.instance.networkModule.api.registerFcmToken(
                                    app.knowhere.space.data.remote.FcmTokenRequest(fcmToken)
                                )
                            }
                        }
                    }
                }
        }
    }

    LaunchedEffect(pendingShare) {
        if (pendingShare != null) {
            activeSharePayload = pendingShare
            showCreateSheet = true
            onConsumeShare()
        }
    }

    LaunchedEffect(pendingOpenResourceId, dataState.resources) {
        val targetId = pendingOpenResourceId ?: return@LaunchedEffect
        val found = dataState.resources.find { it.id == targetId }
        if (found != null) {
            openResourceWithVaultCheck(found)
            onConsumeOpenResource()
        }
    }

    fun showMessage(msg: String) {
        scope.launch {
            snackbarHostState.showSnackbar(msg, duration = SnackbarDuration.Short)
        }
    }

    fun showUndoTrash(resource: ResourceDto) {
        scope.launch {
            val res = snackbarHostState.showSnackbar(
                message = "Moved to trash.",
                actionLabel = "Undo",
                duration = SnackbarDuration.Long
            )
            if (res == SnackbarResult.ActionPerformed) {
                dataRepo.updateResource(resource.id, mapOf("deletedAt" to null))
            }
        }
    }

    Scaffold(
        containerColor = colors.bg,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = "Knowhere",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.text
                    )
                },
                actions = {
                    IconButton(onClick = {
                        scope.launch { KnowhereApp.instance.themePreferences.setDarkTheme(!isDark) }
                    }) {
                        Icon(
                            imageVector = if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                            contentDescription = "Toggle theme",
                            tint = colors.accent
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = colors.bg)
            )
        },
        bottomBar = {
            NavigationBar(containerColor = colors.surface) {
                val items = listOf(
                    Triple(WorkspaceTab.HOME, "Home", Icons.Rounded.Explore),
                    Triple(WorkspaceTab.MISSIONS, "Missions", Icons.Rounded.TrackChanges),
                    Triple(WorkspaceTab.LIBRARY, "Library", Icons.Rounded.Book),
                    Triple(WorkspaceTab.FAVORITES, "Favorites", Icons.Rounded.Favorite),
                    Triple(WorkspaceTab.SETTINGS, "Settings", Icons.Rounded.Settings)
                )
                items.forEach { (tab, label, icon) ->
                    NavigationBarItem(
                        selected = activeTab == tab,
                        onClick = { activeTab = tab },
                        icon = { Icon(icon, contentDescription = label) },
                        label = { Text(label) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = colors.accent,
                            selectedTextColor = colors.accent,
                            unselectedIconColor = colors.muted,
                            unselectedTextColor = colors.muted,
                            indicatorColor = colors.surface2
                        )
                    )
                }
            }
        },
        floatingActionButton = {
            if (activeTab == WorkspaceTab.HOME || activeTab == WorkspaceTab.LIBRARY) {
                FloatingActionButton(
                    onClick = {
                        activeSharePayload = null
                        showCreateSheet = true
                    },
                    containerColor = colors.accent,
                    contentColor = colors.onAccent
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = "Log discovery")
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            when (activeTab) {
                WorkspaceTab.HOME -> {
                    DashboardScreen(
                        onOpenResource = ::openResourceWithVaultCheck,
                        onTagClick = { tag ->
                            tagFilterForLibrary = tag
                            activeTab = WorkspaceTab.LIBRARY
                        },
                        onShowMessage = ::showMessage
                    )
                }
                WorkspaceTab.MISSIONS -> {
                    MissionsScreen(
                        dataState = dataState,
                        onOpenMission = { selectedMission = it }
                    )
                }
                WorkspaceTab.LIBRARY -> {
                    LibraryScreen(
                        mode = LibraryMode.LIBRARY,
                        dataState = dataState,
                        initialTagFilter = tagFilterForLibrary,
                        onClearInitialTag = { tagFilterForLibrary = null },
                        onOpenResource = ::openResourceWithVaultCheck,
                        onShowUndoTrash = ::showUndoTrash,
                        onShowMessage = ::showMessage
                    )
                }
                WorkspaceTab.FAVORITES -> {
                    LibraryScreen(
                        mode = LibraryMode.FAVORITES,
                        dataState = dataState,
                        onOpenResource = ::openResourceWithVaultCheck,
                        onShowUndoTrash = ::showUndoTrash,
                        onShowMessage = ::showMessage
                    )
                }
                WorkspaceTab.ARCHIVE -> {
                    LibraryScreen(
                        mode = LibraryMode.ARCHIVE,
                        dataState = dataState,
                        onOpenResource = ::openResourceWithVaultCheck,
                        onShowUndoTrash = ::showUndoTrash,
                        onShowMessage = ::showMessage
                    )
                }
                WorkspaceTab.TRASH -> {
                    LibraryScreen(
                        mode = LibraryMode.TRASH,
                        dataState = dataState,
                        onOpenResource = ::openResourceWithVaultCheck,
                        onShowUndoTrash = ::showUndoTrash,
                        onShowMessage = ::showMessage
                    )
                }
                WorkspaceTab.SETTINGS -> {
                    SettingsScreen(
                        user = user,
                        dataState = dataState,
                        onOpenArchive = { activeTab = WorkspaceTab.ARCHIVE },
                        onOpenTrash = { activeTab = WorkspaceTab.TRASH },
                        onShowMessage = ::showMessage
                    )
                }
            }
        }
    }

    if (showCreateSheet) {
        ResourceFormSheet(
            categories = dataState.categories,
            existingResources = dataState.resources,
            initialCategoryId = dataState.profile?.preferences?.lastCategoryId,
            hasVaultPin = dataState.profile?.hasVaultPin == true,
            sharedPayload = activeSharePayload,
            uploadProgress = dataState.uploadProgress,
            onDismiss = {
                showCreateSheet = false
                activeSharePayload = null
            },
            onSaved = { msg ->
                showCreateSheet = false
                activeSharePayload = null
                showMessage(msg)
            }
        )
    }

    pendingLockedResource?.let { lockedRes ->
        VaultPinDialog(
            isSetup = false,
            onDismiss = { pendingLockedResource = null },
            onSuccess = {
                val target = lockedRes
                pendingLockedResource = null
                selectedResource = target
            }
        )
    }

    selectedResource?.let { res ->
        val latest = dataState.resources.find { it.id == res.id } ?: res
        ResourceDetailSheet(
            resource = latest,
            categories = dataState.categories,
            hasVaultPin = dataState.profile?.hasVaultPin == true,
            onDismiss = { selectedResource = null },
            onTagClick = { tag ->
                selectedResource = null
                tagFilterForLibrary = tag
                activeTab = WorkspaceTab.LIBRARY
            },
            onMessage = ::showMessage
        )
    }

    selectedMission?.let { mission ->
        val latest = dataState.resources.find { it.id == mission.id } ?: mission
        MissionDetailSheet(
            resource = latest,
            onDismiss = { selectedMission = null },
            onMessage = ::showMessage
        )
    }
}
