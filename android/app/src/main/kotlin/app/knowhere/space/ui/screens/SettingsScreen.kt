package app.knowhere.space.ui.screens

import android.content.Intent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Archive
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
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
import androidx.compose.ui.platform.LocalContext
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

    pendingDeleteCluster?.let { cat ->
        val generalId = dataState.categories.firstOrNull { it.isDefault }?.id
        AlertDialog(
            onDismissRequest = { pendingDeleteCluster = null },
            title = { Text("Delete cluster \"${cat.name}\"?") },
            text = { Text("Its discoveries will be moved to General.") },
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
                TextButton(onClick = { pendingDeleteCluster = null }) { Text("Cancel") }
            }
        )
    }

    if (showResetVaultConfirm) {
        AlertDialog(
            onDismissRequest = { showResetVaultConfirm = false },
            title = { Text("Reset Vault PIN?") },
            text = { Text("Resetting your Vault PIN will permanently delete all locked discoveries. This cannot be undone.") },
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
                TextButton(onClick = { showResetVaultConfirm = false }) { Text("Cancel") }
            }
        )
    }

    if (showDeleteAccountConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteAccountConfirm = false },
            title = { Text("Delete account?") },
            text = { Text("This permanently deletes your Knowhere account, clusters, resources, and uploaded files.") },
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
                TextButton(onClick = { showDeleteAccountConfirm = false }) { Text("Cancel") }
            }
        )
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text("SETTINGS", style = MaterialTheme.typography.labelSmall, color = colors.accent)
            Text("Preferences", style = MaterialTheme.typography.headlineMedium, color = colors.text)
        }

        // Account
        item {
            SettingsCard("ACCOUNT") {
                Text(user.displayName, style = MaterialTheme.typography.titleMedium, color = colors.text)
                Text(user.email, style = MaterialTheme.typography.bodySmall, color = colors.muted)
                Text(
                    text = if (user.authProvider == "google") "Google verified" else "Coords account",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.accent
                )
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = {
                            scope.launch {
                                authRepo.logout()
                                dataRepo.clear()
                            }
                        },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.AutoMirrored.Rounded.Logout, contentDescription = null, modifier = Modifier.size(16.dp))
                        Text(" Sign Out", maxLines = 1, softWrap = false)
                    }
                    OutlinedButton(
                        onClick = { showDeleteAccountConfirm = true },
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Delete Account", color = colors.danger, maxLines = 1, softWrap = false)
                    }
                }
            }
        }

        if (isCoordsAccount) {
            item {
                SettingsCard("PASSKEYS & RECOVERY") {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedTextField(
                            value = recoveryEmailInput,
                            onValueChange = { recoveryEmailInput = it },
                            label = { Text("Recovery email (Optional)") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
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
                            enabled = !securityBusy && recoveryEmailInput.trim().isNotEmpty()
                        ) {
                            Text("Save")
                        }
                    }
                    if (user.email.isBlank()) {
                        Text(
                            text = "No recovery email set. Without one, losing all passkeys means permanently losing your data.",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted
                        )
                    }
                    passkeys.forEach { pk ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(pk.deviceName, style = MaterialTheme.typography.bodyMedium, color = colors.text)
                                Text(pk.createdAt.take(10), style = MaterialTheme.typography.bodySmall, color = colors.muted)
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
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                        Text(" Add passkey on this device")
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Google Account", style = MaterialTheme.typography.bodyMedium, color = colors.text)
                            Text(
                                text = user.linkedGoogleEmail?.let { "Connected: $it" }
                                    ?: "Link Google so Continue with Google opens this Coords space.",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.muted
                            )
                        }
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
                                enabled = !securityBusy
                            ) {
                                Text("Connect")
                            }
                        }
                    }
                }
            }
        }

        // Appearance
        item {
            SettingsCard("APPEARANCE") {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("Dark mode", style = MaterialTheme.typography.titleMedium, color = colors.text)
                        Text(if (isDark) "Cosmic slate" else "Warm parchment", style = MaterialTheme.typography.bodySmall, color = colors.muted)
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

        // Vault Folders & PIN
        item {
            SettingsCard("VAULT & FOLDERS") {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(onClick = onOpenArchive, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Rounded.Archive, contentDescription = null, modifier = Modifier.size(18.dp))
                        Text(" Archive")
                    }
                    OutlinedButton(onClick = onOpenTrash, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Rounded.Delete, contentDescription = null, modifier = Modifier.size(18.dp))
                        Text(" Trash")
                    }
                }
                OutlinedButton(
                    onClick = { showResetVaultConfirm = true },
                    enabled = dataState.profile?.hasVaultPin == true,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (dataState.profile?.hasVaultPin == true) "Reset Vault PIN" else "Vault PIN not set",
                        color = if (dataState.profile?.hasVaultPin == true) colors.danger else colors.muted
                    )
                }
            }
        }

        // Export
        item {
            SettingsCard("EXPORT") {
                Text(
                    text = "Download a copy of your saved discoveries and clusters.",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.muted
                )
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = { startExport("json") },
                        enabled = !exporting,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (exporting) "Preparing..." else "Export JSON")
                    }
                    OutlinedButton(
                        onClick = { startExport("csv") },
                        enabled = !exporting,
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (exporting) "Preparing..." else "Export CSV")
                    }
                }
            }
        }

        // Clusters
        item {
            SettingsCard("CLUSTERS (${dataState.categories.size})") {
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
                        colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent)
                    ) { Text("Create") }
                }

                dataState.categories.forEachIndexed { index, cat ->
                    val count = dataState.resources.count { it.categoryId == cat.id && it.deletedAt == null }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(cat.name, style = MaterialTheme.typography.titleMedium, color = colors.text)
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
                }
            }
        }

        // Export
        item {
            SettingsCard("EXPORT (${dataState.resources.size} DISCOVERIES)") {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    listOf("json" to "Export JSON", "csv" to "Export CSV").forEach { (fmt, label) ->
                        OutlinedButton(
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
                        ) { Text(label) }
                    }
                }
            }
        }

        // App Updates
        item {
            SettingsCard("APP UPDATES (v${BuildConfig.VERSION_NAME})") {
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
                            modifier = Modifier.weight(1f)
                        ) { Text("Install v${info.versionName}") }
                    }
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
                        colors = CardDefaults.cardColors(containerColor = colors.surface),
                        border = BorderStroke(1.dp, colors.line)
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                "PUSH DIAGNOSTICS (FCM)",
                                style = MaterialTheme.typography.labelSmall,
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
    content: @Composable () -> Unit
) {
    val colors = LocalKnowhereColors.current
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = colors.surface),
        border = BorderStroke(1.dp, colors.line)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(title, style = MaterialTheme.typography.labelSmall, color = colors.muted)
            content()
        }
    }
}
