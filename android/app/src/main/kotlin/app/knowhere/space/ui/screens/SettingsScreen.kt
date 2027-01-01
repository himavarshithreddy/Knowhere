package app.knowhere.space.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Archive
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.knowhere.space.BuildConfig
import app.knowhere.space.KnowhereApp
import app.knowhere.space.data.remote.AuthMeResponse
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.repository.WorkspaceDataState
import app.knowhere.space.ui.theme.LocalKnowhereColors
import app.knowhere.space.updater.AppUpdateInfo
import app.knowhere.space.updater.UpdateCheckResult
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(
    user: AuthMeResponse,
    dataState: WorkspaceDataState,
    onOpenArchive: () -> Unit,
    onOpenTrash: () -> Unit,
    onShowMessage: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalKnowhereColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val dataRepo = KnowhereApp.instance.dataRepository
    val authRepo = KnowhereApp.instance.authRepository
    val isDark by KnowhereApp.instance.themePreferences.isDarkTheme.collectAsState(initial = true)

    var newCategoryName by remember { mutableStateOf("") }
    var pendingDeleteCluster by remember { mutableStateOf<CategoryDto?>(null) }
    var showResetVaultConfirm by remember { mutableStateOf(false) }
    var showDeleteAccountConfirm by remember { mutableStateOf(false) }
    var updateStatus by remember { mutableStateOf<String?>(null) }
    var availableUpdate by remember { mutableStateOf<AppUpdateInfo?>(null) }
    var checkingUpdate by remember { mutableStateOf(false) }
    var showDiagnostics by remember { mutableStateOf(false) }
    var sendingTestPush by remember { mutableStateOf(false) }
    var testPushStatus by remember { mutableStateOf<String?>(null) }
    val isCoordsAccount = user.authProvider != "google"
    var recoveryEmailInput by remember(user.email) { mutableStateOf(user.email) }
    var passkeys by remember { mutableStateOf<List<app.knowhere.space.data.remote.PasskeyItemDto>>(emptyList()) }
    var securityBusy by remember { mutableStateOf(false) }
    var exporting by remember { mutableStateOf(false) }
    var pendingExportContent by remember { mutableStateOf<String?>(null) }

    var igStatus by remember { mutableStateOf<app.knowhere.space.data.remote.InstagramIntegrationStatusDto?>(null) }
    var igPairing by remember { mutableStateOf<app.knowhere.space.data.remote.InstagramPairingResponseDto?>(null) }
    var igActivity by remember { mutableStateOf<List<app.knowhere.space.data.remote.InstagramActivityItemDto>>(emptyList()) }
    var igLoading by remember { mutableStateOf(true) }
    var igBusy by remember { mutableStateOf(false) }
    var igError by remember { mutableStateOf<String?>(null) }
    var showDisconnectIgConfirm by remember { mutableStateOf(false) }
    var igNowMs by remember { mutableStateOf(System.currentTimeMillis()) }

    val jsonExportLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        val content = pendingExportContent
        pendingExportContent = null
        if (uri != null && content != null) {
            runCatching {
                context.contentResolver.openOutputStream(uri)?.use { stream ->
                    stream.write(content.toByteArray(Charsets.UTF_8))
                }
            }.onSuccess { onShowMessage("Export saved.") }
                .onFailure { onShowMessage(it.message ?: "Failed to save export.") }
        }
    }

    val csvExportLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("text/csv")
    ) { uri ->
        val content = pendingExportContent
        pendingExportContent = null
        if (uri != null && content != null) {
            runCatching {
                context.contentResolver.openOutputStream(uri)?.use { stream ->
                    stream.write(content.toByteArray(Charsets.UTF_8))
                }
            }.onSuccess { onShowMessage("Export saved.") }
                .onFailure { onShowMessage(it.message ?: "Failed to save export.") }
        }
    }

    fun startExport(format: String) {
        if (exporting) return
        exporting = true
        onShowMessage("Preparing export...")
        scope.launch {
            dataRepo.exportLibrary(format)
                .onSuccess { res ->
                    pendingExportContent = res.content
                    val date = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
                    val fileName = "knowhere-export-$date.$format"
                    if (format == "json") {
                        jsonExportLauncher.launch(fileName)
                    } else {
                        csvExportLauncher.launch(fileName)
                    }
                }
                .onFailure { err ->
                    onShowMessage(err.message ?: "Export failed.")
                }
            exporting = false
        }
    }

    androidx.compose.runtime.LaunchedEffect(isCoordsAccount) {
        if (isCoordsAccount) {
            authRepo.getPasskeys().onSuccess { res ->
                passkeys = res.passkeys
                if (!res.recoveryEmail.isNullOrBlank()) {
                    recoveryEmailInput = res.recoveryEmail
                }
            }
        }
    }

    androidx.compose.runtime.LaunchedEffect(user.uid) {
        igLoading = true
        dataRepo.getInstagramStatus()
            .onSuccess { res ->
                igStatus = res
                igError = null
                if (res.connected) {
                    dataRepo.getInstagramActivity().onSuccess { igActivity = it }
                }
            }
            .onFailure { err ->
                igError = err.message ?: "Could not load Instagram status."
            }
        igLoading = false
    }

    val activeIgExpiresAt = igPairing?.expiresAt ?: igStatus?.pendingPairing?.expiresAt
    val isIgPairingActive = igStatus?.connected != true && !activeIgExpiresAt.isNullOrBlank() &&
        runCatching { java.time.Instant.parse(activeIgExpiresAt).toEpochMilli() > igNowMs }.getOrDefault(false)

    androidx.compose.runtime.LaunchedEffect(isIgPairingActive, activeIgExpiresAt) {
        if (!isIgPairingActive) return@LaunchedEffect
        var tick = 0
        while (true) {
            kotlinx.coroutines.delay(1000)
            igNowMs = System.currentTimeMillis()
            tick++
            if (tick % 3 == 0) {
                dataRepo.getInstagramStatus().onSuccess { res ->
                    igStatus = res
                    if (res.connected) {
                        igPairing = null
                        onShowMessage("Instagram account connected to Knowhere!")
                        dataRepo.getInstagramActivity().onSuccess { igActivity = it }
                    } else if (res.pendingPairing == null) {
                        igPairing = null
                    }
                }
            }
        }
    }

    pendingDeleteCluster?.let { cat ->
        val generalId = dataState.categories.firstOrNull { it.isDefault }?.id
        AlertDialog(
            onDismissRequest = { pendingDeleteCluster = null },
            containerColor = colors.surface,
            titleContentColor = colors.text,
            textContentColor = colors.muted,
            title = { Text("Delete cluster \"${cat.name}\"?", style = MaterialTheme.typography.titleMedium) },
            text = { Text("Its discoveries will be moved to General.", style = MaterialTheme.typography.bodyMedium) },
            confirmButton = {
                TextButton(onClick = {
                    pendingDeleteCluster = null
                    if (generalId != null) {
                        scope.launch {
                            dataRepo.deleteCategory(cat.id, generalId)
                                .onSuccess { onShowMessage("Cluster deleted.") }
                                .onFailure { onShowMessage(it.message ?: "Failed.") }
                        }
                    }
                }) { Text("Delete", color = colors.danger) }
            },
            dismissButton = {
                TextButton(onClick = { pendingDeleteCluster = null }) { Text("Cancel", color = colors.muted) }
            }
        )
    }

    if (showResetVaultConfirm) {
        AlertDialog(
            onDismissRequest = { showResetVaultConfirm = false },
            containerColor = colors.surface,
            titleContentColor = colors.text,
            textContentColor = colors.muted,
            title = { Text("Reset Vault PIN?", style = MaterialTheme.typography.titleMedium) },
            text = { Text("Resetting your Vault PIN will permanently delete all locked discoveries. This cannot be undone.", style = MaterialTheme.typography.bodyMedium) },
            confirmButton = {
                TextButton(onClick = {
                    showResetVaultConfirm = false
                    scope.launch {
                        dataRepo.resetVault()
                            .onSuccess { onShowMessage("Vault reset.") }
                            .onFailure { onShowMessage(it.message ?: "Failed to reset vault.") }
                    }
                }) { Text("Reset Vault", color = colors.danger) }
            },
            dismissButton = {
                TextButton(onClick = { showResetVaultConfirm = false }) { Text("Cancel", color = colors.muted) }
            }
        )
    }

    if (showDeleteAccountConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteAccountConfirm = false },
            containerColor = colors.surface,
            titleContentColor = colors.text,
            textContentColor = colors.muted,
            title = { Text("Delete account?", style = MaterialTheme.typography.titleMedium) },
            text = { Text("This permanently deletes your Knowhere account, clusters, resources, and uploaded files.", style = MaterialTheme.typography.bodyMedium) },
            confirmButton = {
                TextButton(onClick = {
                    showDeleteAccountConfirm = false
                    scope.launch {
                        dataRepo.deleteAccount()
                            .onSuccess {
                                authRepo.logout()
                                dataRepo.clear()
                            }
                            .onFailure { onShowMessage(it.message ?: "Failed to delete account.") }
                    }
                }) { Text("Delete Forever", color = colors.danger) }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteAccountConfirm = false }) { Text("Cancel", color = colors.muted) }
            }
        )
    }

    if (showDisconnectIgConfirm) {
        AlertDialog(
            onDismissRequest = { showDisconnectIgConfirm = false },
            containerColor = colors.surface,
            titleContentColor = colors.text,
            textContentColor = colors.muted,
            title = { Text("Disconnect Instagram?", style = MaterialTheme.typography.titleMedium) },
            text = { Text("Unlink your Instagram account from Knowhere? Previously saved discoveries will stay in your library.", style = MaterialTheme.typography.bodyMedium) },
            confirmButton = {
                TextButton(onClick = {
                    showDisconnectIgConfirm = false
                    igBusy = true
                    scope.launch {
                        dataRepo.disconnectInstagram()
                            .onSuccess {
                                igPairing = null
                                dataRepo.getInstagramStatus().onSuccess { igStatus = it }
                                onShowMessage("Instagram account disconnected.")
                            }
                            .onFailure { onShowMessage(it.message ?: "Could not disconnect Instagram.") }
                        igBusy = false
                    }
                }) { Text("Disconnect", color = colors.danger) }
            },
            dismissButton = {
                TextButton(onClick = { showDisconnectIgConfirm = false }) { Text("Cancel", color = colors.muted) }
            }
        )
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("SETTINGS", style = MaterialTheme.typography.labelSmall, color = colors.accent)
                Text("Preferences", style = MaterialTheme.typography.headlineMedium, color = colors.text)
            }
        }

        // Account
        item {
            SettingsCard(
                title = "ACCOUNT",
                subtitle = "Your identity and Knowhere space",
                icon = Icons.Rounded.Person
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(colors.surface2)
                        .border(1.dp, colors.line, RoundedCornerShape(10.dp))
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .clip(CircleShape)
                            .background(colors.accent.copy(alpha = 0.16f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = user.displayName.firstOrNull()?.uppercase() ?: "K",
                            style = MaterialTheme.typography.titleMedium,
                            color = colors.accent,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = user.displayName,
                            style = MaterialTheme.typography.titleMedium,
                            color = colors.text,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = user.email.ifBlank { "No recovery email set" },
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Text(
                        text = if (user.authProvider == "google") "Google verified" else "Coords account",
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.accent
                    )
                }
                OutlinedButton(
                    onClick = {
                        scope.launch {
                            authRepo.logout()
                            dataRepo.clear()
                        }
                    },
                    shape = RoundedCornerShape(8.dp),
                    border = BorderStroke(1.dp, colors.line),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.AutoMirrored.Rounded.Logout, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Sign Out", maxLines = 1, softWrap = false)
                }
            }
        }

        if (isCoordsAccount) {
            item {
                SettingsCard(
                    title = "PASSKEYS & RECOVERY",
                    subtitle = "Protect your Coords with passkeys and recovery email",
                    icon = Icons.Rounded.Key
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        OutlinedTextField(
                            value = recoveryEmailInput,
                            onValueChange = { recoveryEmailInput = it },
                            label = { Text("Recovery email (optional)") },
                            placeholder = { Text("you@example.com") },
                            singleLine = true,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                        Button(
                            onClick = {
                                if (recoveryEmailInput.trim().isNotEmpty() && !securityBusy) {
                                    securityBusy = true
                                    scope.launch {
                                        authRepo.updateRecoveryEmail(recoveryEmailInput)
                                            .onSuccess { onShowMessage("Recovery email saved.") }
                                            .onFailure { onShowMessage(it.message ?: "Failed to save email.") }
                                        securityBusy = false
                                    }
                                }
                            },
                            enabled = !securityBusy && recoveryEmailInput.trim().isNotEmpty(),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Save recovery email")
                        }
                    }
                    if (user.email.isBlank()) {
                        Text(
                            text = "No recovery email set. Without one, losing all passkeys means permanently losing your data.",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted
                        )
                    }
                    if (passkeys.isNotEmpty()) {
                        HorizontalDivider(color = colors.line)
                    }
                    passkeys.forEach { pk ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 2.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = pk.deviceName,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = colors.text,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text("Added ${pk.createdAt.take(10)}", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            }
                            if (passkeys.size > 1) {
                                TextButton(
                                    onClick = {
                                        if (!securityBusy) {
                                            securityBusy = true
                                            scope.launch {
                                                authRepo.deletePasskey(pk.credentialId)
                                                    .onSuccess {
                                                        passkeys = passkeys.filterNot { it.credentialId == pk.credentialId }
                                                        onShowMessage("Passkey removed.")
                                                    }
                                                    .onFailure { onShowMessage(it.message ?: "Failed to remove passkey.") }
                                                securityBusy = false
                                            }
                                        }
                                    },
                                    enabled = !securityBusy
                                ) {
                                    Text("Remove", color = colors.danger)
                                }
                            }
                        }
                    }
                    OutlinedButton(
                        onClick = {
                            val activity = context as? android.app.Activity
                            if (activity != null && !securityBusy) {
                                securityBusy = true
                                scope.launch {
                                    authRepo.addPasskey(activity)
                                        .onSuccess { added ->
                                            passkeys = passkeys + added
                                            onShowMessage("Passkey added on this device.")
                                        }
                                        .onFailure { onShowMessage(it.message ?: "Could not add passkey.") }
                                    securityBusy = false
                                }
                            }
                        },
                        enabled = !securityBusy,
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, colors.line),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Add passkey on this device")
                    }
                    HorizontalDivider(color = colors.line)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text("Google Account", style = MaterialTheme.typography.titleMedium, color = colors.text)
                            Text(
                                text = user.linkedGoogleEmail?.let { "Connected: $it" }
                                    ?: "Link Google so Continue with Google opens this Coords space.",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.muted,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        Spacer(Modifier.width(12.dp))
                        if (!user.linkedGoogleEmail.isNullOrBlank()) {
                            TextButton(
                                onClick = {
                                    if (!securityBusy) {
                                        securityBusy = true
                                        scope.launch {
                                            authRepo.unlinkGoogleAccount()
                                                .onSuccess { onShowMessage("Google account disconnected.") }
                                                .onFailure { onShowMessage(it.message ?: "Failed to disconnect Google.") }
                                            securityBusy = false
                                        }
                                    }
                                },
                                enabled = !securityBusy
                            ) {
                                Text("Disconnect", color = colors.danger)
                            }
                        } else {
                            OutlinedButton(
                                onClick = {
                                    val activity = context as? android.app.Activity
                                    if (activity != null && !securityBusy) {
                                        securityBusy = true
                                        scope.launch {
                                            authRepo.linkGoogleAccount(activity)
                                                .onSuccess { onShowMessage("Google account connected.") }
                                                .onFailure { onShowMessage(it.message ?: "Could not connect Google.") }
                                            securityBusy = false
                                        }
                                    }
                                },
                                enabled = !securityBusy,
                                shape = RoundedCornerShape(8.dp),
                                border = BorderStroke(1.dp, colors.line)
                            ) {
                                Text("Connect")
                            }
                        }
                    }
                }
            }
        }

        // Integrations · Instagram
        item {
            val handleName = igStatus?.instagramHandle ?: igPairing?.instagramHandle ?: "knowhere.space"
            SettingsCard(
                title = "INTEGRATIONS · INSTAGRAM",
                subtitle = "Send Reels and posts via DM to @$handleName to save them automatically",
                icon = Icons.Rounded.Link
            ) {
                igError?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = colors.danger)
                }

                val connectedAccount = igStatus?.account
                when {
                    igLoading -> {
                        Text("Checking Instagram connection...", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                    igStatus?.connected == true && connectedAccount != null -> {
                        val prefs = igStatus!!.preferences
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.surface2)
                                .border(1.dp, colors.line, RoundedCornerShape(10.dp))
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = connectedAccount.username?.let { "@$it" } ?: connectedAccount.displayName ?: "Instagram Account",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = colors.text,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "Connected · ${connectedAccount.linkedAt.take(10)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.accent
                                )
                            }
                            TextButton(
                                onClick = { showDisconnectIgConfirm = true },
                                enabled = !igBusy
                            ) {
                                Text("Disconnect", color = colors.danger)
                            }
                        }

                        HorizontalDivider(color = colors.line)

                        fun updateIgPref(patch: app.knowhere.space.data.remote.InstagramPreferencesPatchRequest) {
                            igBusy = true
                            scope.launch {
                                dataRepo.updateInstagramPreferences(patch)
                                    .onSuccess { updated ->
                                        igStatus = igStatus?.copy(preferences = updated)
                                        onShowMessage("Instagram preferences saved.")
                                    }
                                    .onFailure { onShowMessage(it.message ?: "Could not update preferences.") }
                                igBusy = false
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Auto-save shared content", style = MaterialTheme.typography.titleSmall, color = colors.text)
                                Text("Save supported DMs automatically", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            }
                            Switch(
                                checked = prefs.autoSave,
                                enabled = !igBusy,
                                onCheckedChange = { updateIgPref(app.knowhere.space.data.remote.InstagramPreferencesPatchRequest(autoSave = it)) }
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Save Instagram Reels", style = MaterialTheme.typography.bodyMedium, color = colors.text)
                            Switch(
                                checked = prefs.saveReels,
                                enabled = !igBusy && prefs.autoSave,
                                onCheckedChange = { updateIgPref(app.knowhere.space.data.remote.InstagramPreferencesPatchRequest(saveReels = it)) }
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Save Instagram posts", style = MaterialTheme.typography.bodyMedium, color = colors.text)
                            Switch(
                                checked = prefs.savePosts,
                                enabled = !igBusy && prefs.autoSave,
                                onCheckedChange = { updateIgPref(app.knowhere.space.data.remote.InstagramPreferencesPatchRequest(savePosts = it)) }
                            )
                        }

                        Text("DEFAULT CLUSTER", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(
                                selected = prefs.defaultCategoryId == null,
                                onClick = {
                                    if (!igBusy) {
                                        igBusy = true
                                        scope.launch {
                                            dataRepo.updateInstagramPreferences(
                                                app.knowhere.space.data.remote.InstagramPreferencesPatchRequest(defaultCategoryId = null)
                                            ).onSuccess { updated ->
                                                igStatus = igStatus?.copy(preferences = updated)
                                            }
                                            igBusy = false
                                        }
                                    }
                                },
                                label = { Text("General (Default)") }
                            )
                            dataState.categories.forEach { cat ->
                                FilterChip(
                                    selected = prefs.defaultCategoryId == cat.id,
                                    onClick = { updateIgPref(app.knowhere.space.data.remote.InstagramPreferencesPatchRequest(defaultCategoryId = cat.id)) },
                                    label = { Text(cat.name) }
                                )
                            }
                        }

                        HorizontalDivider(color = colors.line)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Recent activity", style = MaterialTheme.typography.labelMedium, color = colors.muted)
                            TextButton(onClick = {
                                scope.launch {
                                    dataRepo.getInstagramActivity().onSuccess { igActivity = it }
                                }
                            }) {
                                Text("Refresh")
                            }
                        }
                        if (igActivity.isEmpty()) {
                            Text("No Instagram messages received yet.", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                        } else {
                            igActivity.take(5).forEach { act ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(colors.surface2)
                                        .border(1.dp, colors.line, RoundedCornerShape(8.dp))
                                        .padding(10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text(
                                            text = act.title ?: "Instagram ${act.classification}",
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = colors.text,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Text(
                                            text = "${act.status.uppercase()} · ${act.receivedAt.take(10)}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (act.status == "saved") colors.accent else colors.muted
                                        )
                                    }
                                    if (act.canRetry) {
                                        TextButton(onClick = {
                                            scope.launch {
                                                dataRepo.retryInstagramActivity(act.id)
                                                    .onSuccess {
                                                        onShowMessage("Retry queued.")
                                                        dataRepo.getInstagramActivity().onSuccess { igActivity = it }
                                                    }
                                                    .onFailure { onShowMessage(it.message ?: "Retry failed.") }
                                            }
                                        }) {
                                            Text("Retry")
                                        }
                                    }
                                }
                            }
                        }
                    }
                    isIgPairingActive && activeIgExpiresAt != null -> {
                        val remainSec = runCatching {
                            maxOf(0L, (java.time.Instant.parse(activeIgExpiresAt).toEpochMilli() - igNowMs) / 1000L)
                        }.getOrDefault(0L)
                        val countdown = "%d:%02d".format(remainSec / 60L, remainSec % 60L)
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(colors.surface2)
                                .border(1.dp, colors.line, RoundedCornerShape(10.dp))
                                .padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("One-time pairing code", style = MaterialTheme.typography.titleSmall, color = colors.text)
                                Text("Expires in $countdown", style = MaterialTheme.typography.labelSmall, color = colors.accent)
                            }
                            igPairing?.code?.takeIf { it.isNotBlank() }?.let { code ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(colors.surface)
                                        .border(1.dp, colors.accent.copy(alpha = 0.4f), RoundedCornerShape(8.dp))
                                        .padding(horizontal = 12.dp, vertical = 10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(code, style = MaterialTheme.typography.titleLarge, color = colors.text, fontWeight = FontWeight.Bold)
                                    IconButton(onClick = {
                                        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                                        cm?.setPrimaryClip(ClipData.newPlainText("Knowhere Instagram Pairing Code", code))
                                        onShowMessage("Code copied.")
                                    }) {
                                        Icon(Icons.Rounded.ContentCopy, contentDescription = "Copy pairing code", tint = colors.accent)
                                    }
                                }
                            }
                            Text(
                                text = "Send this code as a DM to @$handleName on Instagram.",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.muted
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = {
                                        runCatching {
                                            context.startActivity(
                                                Intent(Intent.ACTION_VIEW, Uri.parse("https://www.instagram.com/${Uri.encode(handleName)}/"))
                                            )
                                        }
                                    },
                                    shape = RoundedCornerShape(8.dp),
                                    border = BorderStroke(1.dp, colors.line),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(Icons.AutoMirrored.Rounded.OpenInNew, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Open IG")
                                }
                                OutlinedButton(
                                    onClick = {
                                        igBusy = true
                                        scope.launch {
                                            dataRepo.getInstagramStatus()
                                                .onSuccess { res ->
                                                    igStatus = res
                                                    if (res.connected) {
                                                        igPairing = null
                                                        onShowMessage("Instagram connected!")
                                                    }
                                                }
                                                .onFailure { onShowMessage(it.message ?: "Refresh failed.") }
                                            igBusy = false
                                        }
                                    },
                                    enabled = !igBusy,
                                    shape = RoundedCornerShape(8.dp),
                                    border = BorderStroke(1.dp, colors.line),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Check")
                                }
                            }
                            TextButton(
                                onClick = {
                                    igBusy = true
                                    scope.launch {
                                        dataRepo.cancelInstagramPairing()
                                            .onSuccess {
                                                igPairing = null
                                                dataRepo.getInstagramStatus().onSuccess { igStatus = it }
                                            }
                                            .onFailure { onShowMessage(it.message ?: "Could not cancel pairing.") }
                                        igBusy = false
                                    }
                                },
                                enabled = !igBusy
                            ) { Text("Cancel pairing", color = colors.muted) }
                        }
                    }
                    else -> {
                        Button(
                            onClick = {
                                igBusy = true
                                igError = null
                                scope.launch {
                                    dataRepo.createInstagramPairing()
                                        .onSuccess { res ->
                                            igPairing = res
                                            igNowMs = System.currentTimeMillis()
                                            dataRepo.getInstagramStatus().onSuccess { igStatus = it }
                                        }
                                        .onFailure { err ->
                                            igError = err.message ?: "Could not start Instagram pairing."
                                        }
                                    igBusy = false
                                }
                            },
                            enabled = !igBusy,
                            shape = RoundedCornerShape(8.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (igBusy) "Generating code..." else "Connect Instagram")
                        }
                    }
                }
            }
        }

        // Appearance
        item {
            SettingsCard(
                title = "APPEARANCE",
                subtitle = "Theme and visual surface",
                icon = Icons.Rounded.DarkMode
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("Dark mode", style = MaterialTheme.typography.titleMedium, color = colors.text)
                        Text(if (isDark) "Obsidian Archive" else "Archival Linen", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                    Switch(
                        checked = isDark,
                        onCheckedChange = { checked ->
                            scope.launch { KnowhereApp.instance.themePreferences.setDarkTheme(checked) }
                        }
                    )
                }
            }
        }

        // Clusters
        item {
            SettingsCard(
                title = "CLUSTERS (${dataState.categories.size})",
                subtitle = "Create, reorder, and organize your clusters",
                icon = Icons.Rounded.Tune
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = newCategoryName,
                        onValueChange = { newCategoryName = it },
                        placeholder = { Text("New cluster name") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        onClick = {
                            if (newCategoryName.isNotBlank()) {
                                scope.launch {
                                    dataRepo.addCategory(newCategoryName)
                                        .onSuccess {
                                            newCategoryName = ""
                                            onShowMessage("Cluster created.")
                                        }
                                        .onFailure { onShowMessage(it.message ?: "Failed.") }
                                }
                            }
                        },
                        shape = RoundedCornerShape(8.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent)
                    ) { Text("Create") }
                }

                dataState.categories.forEachIndexed { index, cat ->
                    if (index == 0) HorizontalDivider(color = colors.line)
                    val count = dataState.resources.count { it.categoryId == cat.id && it.deletedAt == null }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = cat.name,
                                style = MaterialTheme.typography.titleMedium,
                                color = colors.text,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text("$count discoveries", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                        }
                        IconButton(
                            enabled = index > 0,
                            onClick = {
                                val mutable = dataState.categories.map { it.id }.toMutableList()
                                val tmp = mutable[index - 1]
                                mutable[index - 1] = mutable[index]
                                mutable[index] = tmp
                                scope.launch { dataRepo.reorderCategories(mutable) }
                            }
                        ) {
                            Icon(Icons.Rounded.ArrowUpward, contentDescription = "Move up")
                        }
                        IconButton(
                            enabled = index < dataState.categories.lastIndex,
                            onClick = {
                                val mutable = dataState.categories.map { it.id }.toMutableList()
                                val tmp = mutable[index + 1]
                                mutable[index + 1] = mutable[index]
                                mutable[index] = tmp
                                scope.launch { dataRepo.reorderCategories(mutable) }
                            }
                        ) {
                            Icon(Icons.Rounded.ArrowDownward, contentDescription = "Move down")
                        }
                        if (!cat.isDefault) {
                            IconButton(onClick = { pendingDeleteCluster = cat }) {
                                Icon(Icons.Rounded.Delete, contentDescription = "Delete cluster", tint = colors.danger)
                            }
                        }
                    }
                    if (index < dataState.categories.lastIndex) {
                        HorizontalDivider(color = colors.line)
                    }
                }
            }
        }

        // Vault Folders
        item {
            SettingsCard(
                title = "VAULT FOLDERS",
                subtitle = "Access archived and discarded discoveries",
                icon = Icons.Rounded.Archive
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = onOpenArchive,
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, colors.line),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.Archive, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Archive")
                    }
                    OutlinedButton(
                        onClick = onOpenTrash,
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, colors.line),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.Delete, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Trash")
                    }
                }
            }
        }

        // Export (unified Save + Share)
        item {
            SettingsCard(
                title = "EXPORT (${dataState.resources.size} DISCOVERIES)",
                subtitle = "Download or share a portable copy of your collection",
                icon = Icons.Rounded.Download
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = { startExport("json") },
                        enabled = !exporting,
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, colors.line),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (exporting) "Preparing..." else "Export JSON")
                    }
                    OutlinedButton(
                        onClick = { startExport("csv") },
                        enabled = !exporting,
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, colors.line),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (exporting) "Preparing..." else "Export CSV")
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    listOf("json" to "Share JSON", "csv" to "Share CSV").forEach { (fmt, label) ->
                        TextButton(
                            onClick = {
                                scope.launch {
                                    dataRepo.exportLibrary(fmt)
                                        .onSuccess { res ->
                                            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                                type = if (fmt == "csv") "text/csv" else "application/json"
                                                putExtra(Intent.EXTRA_TEXT, res.content)
                                                putExtra(Intent.EXTRA_SUBJECT, "knowhere-export.$fmt")
                                            }
                                            context.startActivity(Intent.createChooser(sendIntent, "Export Knowhere"))
                                        }
                                        .onFailure { onShowMessage(it.message ?: "Export failed.") }
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) { Text(label, color = colors.muted) }
                    }
                }
            }
        }

        // App Updates
        item {
            SettingsCard(
                title = "APP UPDATES (v${BuildConfig.VERSION_NAME})",
                subtitle = "Check for newer Knowhere Android releases",
                icon = Icons.Rounded.SystemUpdate
            ) {
                updateStatus?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = {
                            checkingUpdate = true
                            updateStatus = "Checking for updates..."
                            scope.launch {
                                when (val res = KnowhereApp.instance.updateManager.checkForUpdates()) {
                                    UpdateCheckResult.UpToDate -> {
                                        availableUpdate = null
                                        updateStatus = "You're on the latest version."
                                    }
                                    is UpdateCheckResult.Available -> {
                                        availableUpdate = res.info
                                        updateStatus = "Update v${res.info.versionName} available!"
                                    }
                                    is UpdateCheckResult.Error -> {
                                        updateStatus = res.message
                                    }
                                }
                                checkingUpdate = false
                            }
                        },
                        enabled = !checkingUpdate,
                        shape = RoundedCornerShape(8.dp),
                        border = BorderStroke(1.dp, colors.line),
                        modifier = Modifier.weight(1f)
                    ) { Text(if (checkingUpdate) "Checking..." else "Check for Updates") }

                    availableUpdate?.let { info ->
                        Button(
                            onClick = {
                                scope.launch {
                                    updateStatus = "Downloading APK..."
                                    KnowhereApp.instance.updateManager.downloadAndInstall(info.apkUrl)
                                        .onFailure { updateStatus = it.message ?: "Download failed." }
                                }
                            },
                            shape = RoundedCornerShape(8.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
                            modifier = Modifier.weight(1f)
                        ) { Text("Install v${info.versionName}") }
                    }
                }
            }
        }

        // Vault PIN & Danger Zone
        item {
            SettingsCard(
                title = "VAULT & DANGER ZONE",
                subtitle = "Irreversible actions for your vault and account",
                icon = Icons.Rounded.Lock,
                danger = true
            ) {
                OutlinedButton(
                    onClick = { showResetVaultConfirm = true },
                    enabled = dataState.profile?.hasVaultPin == true,
                    shape = RoundedCornerShape(8.dp),
                    border = BorderStroke(1.dp, if (dataState.profile?.hasVaultPin == true) colors.danger.copy(alpha = 0.4f) else colors.line),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (dataState.profile?.hasVaultPin == true) "Reset Vault PIN" else "Vault PIN not set",
                        color = if (dataState.profile?.hasVaultPin == true) colors.danger else colors.muted
                    )
                }
                OutlinedButton(
                    onClick = { showDeleteAccountConfirm = true },
                    shape = RoundedCornerShape(8.dp),
                    border = BorderStroke(1.dp, colors.danger.copy(alpha = 0.4f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Delete Account", color = colors.danger, maxLines = 1, softWrap = false)
                }
            }
        }

        // Subtle Diagnostics (collapsed by default)
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp, bottom = 12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = if (showDiagnostics) "Hide Diagnostics" else "Diagnostics",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.muted.copy(alpha = 0.65f),
                    modifier = Modifier
                        .clickable { showDiagnostics = !showDiagnostics }
                        .padding(vertical = 4.dp)
                )
                if (showDiagnostics) {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(containerColor = colors.surface),
                        border = BorderStroke(1.dp, colors.line)
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                "Push diagnostics (FCM)",
                                style = MaterialTheme.typography.labelMedium,
                                color = colors.muted
                            )
                            testPushStatus?.let {
                                Text(it, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                            }
                            OutlinedButton(
                                onClick = {
                                    sendingTestPush = true
                                    testPushStatus = "Sending via Google FCM..."
                                    scope.launch {
                                        dataRepo.sendTestPush()
                                            .onSuccess { res ->
                                                testPushStatus = "Sent (FCM: ${res.fcmSent}, Web: ${res.webSent}, Failed: ${res.failCount})"
                                            }
                                            .onFailure { err ->
                                                testPushStatus = err.message ?: "Failed to send test push."
                                            }
                                        sendingTestPush = false
                                    }
                                },
                                enabled = !sendingTestPush,
                                shape = RoundedCornerShape(8.dp),
                                border = BorderStroke(1.dp, colors.line),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(if (sendingTestPush) "Sending..." else "Send Test Notification")
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingsCard(
    title: String,
    subtitle: String? = null,
    icon: ImageVector? = null,
    danger: Boolean = false,
    content: @Composable () -> Unit
) {
    val colors = LocalKnowhereColors.current
    val tint = if (danger) colors.danger else colors.accent
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = colors.surface),
        border = BorderStroke(1.dp, if (danger) colors.danger.copy(alpha = 0.28f) else colors.line)
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (icon != null) {
                    Icon(
                        icon,
                        contentDescription = null,
                        tint = tint,
                        modifier = Modifier
                            .padding(top = 2.dp)
                            .size(18.dp)
                    )
                }
                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(
                        text = title.lowercase().split(" ").joinToString(" ") { w ->
                            if (w == "·") w else w.replaceFirstChar { it.uppercase() }
                        },
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = if (danger) colors.danger else colors.text
                    )
                    if (!subtitle.isNullOrBlank()) {
                        Text(subtitle, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                }
            }
            content()
        }
    }
}
