package app.knowhere.space.ui.components

import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Fingerprint
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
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
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import app.knowhere.space.KnowhereApp
import app.knowhere.space.ui.theme.KnowhereMonoFont
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.launch

@Composable
fun VaultPinDialog(
    isSetup: Boolean,
    promptMessage: String? = null,
    onDismiss: () -> Unit,
    onSuccess: () -> Unit
) {
    val colors = LocalKnowhereColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val dataRepo = KnowhereApp.instance.dataRepository
    val focusRequester = remember { FocusRequester() }

    var pin by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    val biometricAvailable = remember(context) {
        val manager = BiometricManager.from(context)
        manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) ==
            BiometricManager.BIOMETRIC_SUCCESS
    }

    fun launchBiometricPrompt() {
        val activity = context as? FragmentActivity ?: return
        val executor = ContextCompat.getMainExecutor(activity)
        val prompt = BiometricPrompt(
            activity,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    onSuccess()
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    if (errorCode != BiometricPrompt.ERROR_NEGATIVE_BUTTON &&
                        errorCode != BiometricPrompt.ERROR_USER_CANCELED
                    ) {
                        error = errString.toString()
                    }
                }
            }
        )
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Knowhere Vault")
            .setSubtitle(promptMessage ?: "Authenticate with biometrics or use your Vault PIN")
            .setNegativeButtonText("Use PIN")
            .build()
        prompt.authenticate(info)
    }

    fun submit(candidate: String) {
        if (candidate.length != 4 || busy) return
        busy = true
        error = null
        scope.launch {
            val result = if (isSetup) dataRepo.setupVault(candidate) else dataRepo.verifyVault(candidate)
            result.onSuccess {
                onSuccess()
            }.onFailure { err ->
                error = err.message ?: "Incorrect PIN"
                pin = ""
            }
            busy = false
        }
    }

    LaunchedEffect(Unit) {
        if (!isSetup && biometricAvailable) {
            launchBiometricPrompt()
        } else {
            focusRequester.requestFocus()
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = colors.surface,
        title = {
            Text(
                text = if (isSetup) "Set Vault PIN" else "Vault Verification",
                color = colors.text
            )
        },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Text(
                    text = promptMessage ?: if (isSetup) {
                        "Choose a 4-digit PIN to protect locked discoveries."
                    } else {
                        "Enter your 4-digit Vault PIN to continue."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.muted,
                    textAlign = TextAlign.Center
                )

                Box(contentAlignment = Alignment.Center) {
                    BasicTextField(
                        value = pin,
                        onValueChange = { next ->
                            val digits = next.filter { it.isDigit() }.take(4)
                            pin = digits
                            error = null
                            if (digits.length == 4) {
                                submit(digits)
                            }
                        },
                        enabled = !busy,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                        textStyle = TextStyle(color = colors.bg.copy(alpha = 0f), fontSize = 1.sp),
                        modifier = Modifier
                            .focusRequester(focusRequester)
                            .width(220.dp)
                            .height(58.dp)
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        repeat(4) { index ->
                            val filled = index < pin.length
                            val active = index == pin.length
                            Surface(
                                modifier = Modifier
                                    .width(46.dp)
                                    .height(58.dp),
                                shape = RoundedCornerShape(14.dp),
                                color = colors.surface2,
                                border = BorderStroke(
                                    width = if (active) 2.dp else 1.dp,
                                    color = when {
                                        error != null -> colors.danger
                                        active -> colors.accent
                                        else -> colors.line
                                    }
                                )
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Text(
                                        text = if (filled) "●" else "",
                                        fontFamily = KnowhereMonoFont,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 24.sp,
                                        color = colors.text
                                    )
                                }
                            }
                        }
                    }
                }

                if (!isSetup && biometricAvailable) {
                    OutlinedButton(onClick = { launchBiometricPrompt() }) {
                        Icon(
                            imageVector = Icons.Rounded.Fingerprint,
                            contentDescription = null,
                            tint = colors.accent,
                            modifier = Modifier.size(18.dp)
                        )
                        Text("  Use Biometrics", color = colors.text)
                    }
                }

                error?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = colors.danger)
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = { submit(pin) },
                enabled = pin.length == 4 && !busy
            ) {
                Text(if (busy) "Checking..." else if (isSetup) "Save PIN" else "Verify")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
