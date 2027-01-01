package app.knowhere.space.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.ui.unit.dp
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Book
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.TrackChanges
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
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
    val authRepo = KnowhereApp.instance.authRepository
    val context = androidx.compose.ui.platform.LocalContext.current
    val dataState by dataRepo.state.collectAsState()
    val isDark by KnowhereApp.instance.themePreferences.isDarkTheme.collectAsState(initial = true)

    var activeTab by remember { mutableStateOf(WorkspaceTab.HOME) }
    var showCreateSheet by remember { mutableStateOf(false) }
    var activeSharePayload by remember { mutableStateOf<SharedPayload?>(null) }
    var selectedResource by remember { mutableStateOf<ResourceDto?>(null) }
    var selectedMission by remember { mutableStateOf<ResourceDto?>(null) }
    var pendingLockedResource by remember { mutableStateOf<ResourceDto?>(null) }
    var tagFilterForLibrary by remember { mutableStateOf<String?>(null) }
    var showRecoveryNudge by remember { mutableStateOf(false) }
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
        scope.launch {
            runCatching {
                val tz = java.util.TimeZone.getDefault().id
                if (tz.isNotBlank()) {
                    KnowhereApp.instance.networkModule.api.updateProfile(
                        app.knowhere.space.data.remote.ProfilePatchRequest(timezone = tz)
                    )
                }
            }
        }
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
        if (user.authProvider != "google") {
            val activity = context as? android.app.Activity
            if (activity != null && authRepo.shouldPromptDevicePasskey(user.uid)) {
                val res = snackbarHostState.showSnackbar(
                    message = "Add a passkey on this device for faster, safer sign-in?",
                    actionLabel = "Add",
                    withDismissAction = true,
                    duration = SnackbarDuration.Long
                )
                if (res == SnackbarResult.ActionPerformed) {
                    authRepo.addPasskey(activity)
                        .onSuccess { snackbarHostState.showSnackbar("Passkey added on this device.") }
                        .onFailure { snackbarHostState.showSnackbar(it.message ?: "Could not add passkey.") }
                }
            }
            if (user.email.isBlank() && authRepo.shouldNudgeRecoveryEmail(user.uid)) {
                showRecoveryNudge = true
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

    BackHandler(enabled = activeTab != WorkspaceTab.HOME) {
        activeTab = when (activeTab) {
            WorkspaceTab.ARCHIVE, WorkspaceTab.TRASH -> WorkspaceTab.SETTINGS
            else -> WorkspaceTab.HOME
        }
    }

    Scaffold(
        containerColor = colors.bg,
        snackbarHost = {
            Column {
                if (showRecoveryNudge) {
                    androidx.compose.material3.Surface(
                        color = colors.surface,
                        border = androidx.compose.foundation.BorderStroke(1.dp, colors.line),
                        tonalElevation = 2.dp,
                        shadowElevation = 6.dp,
                        shape = androidx.compose.foundation.shape.RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 6.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp)
                        ) {
                            Text(
                                text = "Add a recovery email in Settings so you don't lose your data if you lose your passkeys.",
                                style = androidx.compose.material3.MaterialTheme.typography.bodySmall,
                                color = colors.text
                            )
                            androidx.compose.foundation.layout.Row(
                                horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp, androidx.compose.ui.Alignment.End),
                                verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 6.dp)
                            ) {
                                androidx.compose.material3.TextButton(
                                    onClick = {
                                        authRepo.neverNudgeRecoveryEmail(user.uid)
                                        showRecoveryNudge = false
                                    }
                                ) {
                                    Text("Don't remind again", color = colors.muted)
                                }
                                androidx.compose.material3.FilledTonalButton(
                                    onClick = {
                                        showRecoveryNudge = false
                                        activeTab = WorkspaceTab.SETTINGS
                                    },
                                    colors = androidx.compose.material3.ButtonDefaults.filledTonalButtonColors(
                                        containerColor = colors.accent.copy(alpha = 0.14f),
                                        contentColor = colors.accent
                                    )
                                ) {
                                    Text("Settings")
                                }
                            }
                        }
                    }
                }
                SnackbarHost(
                    hostState = snackbarHostState,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                ) { data ->
                    val isError = data.visuals.message.contains("fail", ignoreCase = true) ||
                        data.visuals.message.contains("error", ignoreCase = true) ||
                        data.visuals.message.contains("could not", ignoreCase = true) ||
                        data.visuals.message.contains("denied", ignoreCase = true)
                    val indicatorColor = if (isError) colors.danger else colors.accent
                    androidx.compose.material3.Surface(
                        color = colors.surface2,
                        contentColor = colors.text,
                        border = androidx.compose.foundation.BorderStroke(
                            1.dp,
                            if (isError) colors.danger.copy(alpha = 0.45f) else colors.line
                        ),
                        shape = androidx.compose.foundation.shape.RoundedCornerShape(12.dp),
                        shadowElevation = 8.dp,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        androidx.compose.foundation.layout.Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
                            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp)
                        ) {
                            androidx.compose.foundation.layout.Box(
                                modifier = Modifier
                                    .size(8.dp)
                                    .clip(androidx.compose.foundation.shape.CircleShape)
                                    .background(indicatorColor)
                            )
                            Text(
                                text = data.visuals.message,
                                style = androidx.compose.material3.MaterialTheme.typography.bodyMedium,
                                color = colors.text,
                                modifier = Modifier.weight(1f)
                            )
                            data.visuals.actionLabel?.let { actionLabel ->
                                androidx.compose.material3.TextButton(
                                    onClick = { data.performAction() }
                                ) {
                                    Text(
                                        text = actionLabel,
                                        color = colors.accent,
                                        style = androidx.compose.material3.MaterialTheme.typography.labelLarge
                                    )
                                }
                            }
                        }
                    }
                }
            }
        },
        bottomBar = {
            Column {
                HorizontalDivider(color = colors.line)
                NavigationBar(
                    containerColor = colors.surface,
                    tonalElevation = androidx.compose.ui.unit.Dp.Hairline
                ) {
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
                                indicatorColor = colors.accent.copy(alpha = 0.14f)
                            )
                        )
                    }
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
                .statusBarsPadding()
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
