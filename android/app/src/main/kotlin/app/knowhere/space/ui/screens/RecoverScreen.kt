package app.knowhere.space.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.knowhere.space.KnowhereApp
import app.knowhere.space.ui.components.CosmicBackground
import app.knowhere.space.ui.theme.KnowhereMonoFont
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.launch

@Composable
fun RecoverScreen(
    recoveryLink: String? = null,
    onConsumeRecoveryLink: () -> Unit = {},
    onBackToEnter: () -> Unit
) {
    val colors = LocalKnowhereColors.current
    val scope = rememberCoroutineScope()
    val authRepo = KnowhereApp.instance.authRepository

    var status by remember { mutableStateOf(if (recoveryLink != null) "checking" else "invalid") }
    var emailHint by remember { mutableStateOf(authRepo.storedRecoveryEmail().orEmpty()) }
    var recoveredCoords by remember { mutableStateOf("") }
    var hasPasskeys by remember { mutableStateOf(false) }
    var revokePasskeys by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    LaunchedEffect(recoveryLink) {
        if (recoveryLink == null) return@LaunchedEffect
        val stored = authRepo.storedRecoveryEmail()
        if (!stored.isNullOrBlank()) {
            authRepo.verifyRecoveryLink(recoveryLink, stored)
                .onSuccess { info ->
                    recoveredCoords = info.coords
                    hasPasskeys = info.hasPasskeys
                    status = "ready"
                }
                .onFailure { err ->
                    error = err.message
                    status = "invalid"
                }
        } else {
            status = "needs-email"
        }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        CosmicBackground()
        Column(
            modifier = Modifier
                .fillMaxSize()
                .systemBarsPadding()
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text("ACCOUNT RECOVERY", style = MaterialTheme.typography.labelSmall, color = colors.accent)
            Text("Confirm your Coords.", style = MaterialTheme.typography.headlineMedium, color = colors.text)

            when (status) {
                "checking" -> {
                    CircularProgressIndicator(color = colors.accent)
                    Text("Verifying recovery link...", color = colors.muted)
                }
                "needs-email" -> {
                    OutlinedTextField(
                        value = emailHint,
                        onValueChange = { emailHint = it },
                        label = { Text("Confirm recovery email") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(
                        onClick = {
                            if (recoveryLink != null) {
                                busy = true
                                scope.launch {
                                    authRepo.verifyRecoveryLink(recoveryLink, emailHint)
                                        .onSuccess { info ->
                                            recoveredCoords = info.coords
                                            hasPasskeys = info.hasPasskeys
                                            status = "ready"
                                        }
                                        .onFailure { error = it.message }
                                    busy = false
                                }
                            }
                        },
                        enabled = !busy && emailHint.isNotBlank(),
                        shape = MaterialTheme.shapes.medium,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Continue") }
                }
                "ready" -> {
                    Text(
                        text = "Your Coords",
                        style = MaterialTheme.typography.labelMedium,
                        color = colors.muted
                    )
                    Text(
                        text = recoveredCoords,
                        style = MaterialTheme.typography.headlineMedium.copy(fontFamily = KnowhereMonoFont),
                        color = colors.accent
                    )
                    Text(
                        text = "Is this yours? Confirm to sign right back into your space.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.muted
                    )
                    if (hasPasskeys) {
                        androidx.compose.foundation.layout.Row(
                            verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            androidx.compose.material3.Checkbox(
                                checked = revokePasskeys,
                                onCheckedChange = { revokePasskeys = it }
                            )
                            Text(
                                text = "Revoke old passkeys from lost devices",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.muted
                            )
                        }
                    }
                    Button(
                        onClick = {
                            busy = true
                            scope.launch {
                                authRepo.completeCoordsRecovery(null, revokePasskeys)
                                    .onSuccess { onConsumeRecoveryLink() }
                                    .onFailure { error = it.message }
                                busy = false
                            }
                        },
                        enabled = !busy,
                        shape = MaterialTheme.shapes.medium,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Yes, that's mine — Sign in") }
                }
                else -> {
                    Text(
                        text = error ?: "Open the recovery link from your email to complete Coords reset.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.muted
                    )
                }
            }

            error?.let {
                Text(it, style = MaterialTheme.typography.bodySmall, color = colors.danger)
            }

            OutlinedButton(
                onClick = {
                    onConsumeRecoveryLink()
                    onBackToEnter()
                },
                shape = MaterialTheme.shapes.medium,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Back to Enter")
            }
        }
    }
}
