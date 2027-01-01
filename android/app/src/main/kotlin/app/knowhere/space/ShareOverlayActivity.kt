package app.knowhere.space

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.core.content.pm.ShortcutManagerCompat
import app.knowhere.space.data.repository.AuthState
import app.knowhere.space.ui.components.ResourceFormSheet
import app.knowhere.space.ui.theme.KnowhereTheme

/**
 * Translucent overlay Activity for Android Share Sheet (`ACTION_SEND`).
 * Renders [ResourceFormSheet] directly over the calling app (e.g. Instagram, Chrome)
 * and finishes back to that app on save or dismiss.
 */
class ShareOverlayActivity : ComponentActivity() {

    private var payload by mutableStateOf<SharedPayload?>(null)
    private var initialCategoryId by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        payload = extractSharePayload(intent)
        initialCategoryId = extractShortcutCategoryId(intent)
        if (payload == null) {
            finish()
            return
        }

        enableEdgeToEdge()
        setContent {
            val app = KnowhereApp.instance
            val isDark by app.themePreferences.isDarkTheme.collectAsState(initial = true)
            val authState by app.authRepository.authState.collectAsState()
            val dataState by app.dataRepository.state.collectAsState()

            LaunchedEffect(Unit) {
                if (authState is AuthState.Loading) {
                    app.authRepository.checkSession()
                }
                app.dataRepository.refresh(background = true)
            }

            KnowhereTheme(darkTheme = isDark) {
                Box(modifier = Modifier.fillMaxSize()) {
                    when (authState) {
                        AuthState.Unauthenticated -> {
                            AlertDialog(
                                onDismissRequest = { finish() },
                                shape = androidx.compose.material3.MaterialTheme.shapes.large,
                                title = { Text("Sign in required") },
                                text = { Text("Sign in to Knowhere before saving shared discoveries.") },
                                confirmButton = {
                                    TextButton(onClick = {
                                        startActivity(
                                            Intent(this@ShareOverlayActivity, MainActivity::class.java)
                                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                        )
                                        finish()
                                    }) {
                                        Text("Open Knowhere")
                                    }
                                },
                                dismissButton = {
                                    TextButton(onClick = { finish() }) {
                                        Text("Cancel")
                                    }
                                }
                            )
                        }
                        else -> {
                            val currentPayload = payload
                            if (currentPayload != null) {
                                ResourceFormSheet(
                                    categories = dataState.categories,
                                    existingResources = dataState.resources,
                                    initialCategoryId = initialCategoryId,
                                    hasVaultPin = dataState.profile?.hasVaultPin ?: false,
                                    sharedPayload = currentPayload,
                                    uploadProgress = dataState.uploadProgress,
                                    maxHeightFraction = 0.75f,
                                    onDismiss = { finish() },
                                    onSaved = { message ->
                                        Toast.makeText(
                                            this@ShareOverlayActivity,
                                            message,
                                            Toast.LENGTH_SHORT
                                        ).show()
                                        finish()
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val next = extractSharePayload(intent)
        if (next != null) {
            payload = next
            initialCategoryId = extractShortcutCategoryId(intent)
        }
    }

    private fun extractShortcutCategoryId(intent: Intent?): String? {
        val shortcutId = intent?.getStringExtra(ShortcutManagerCompat.EXTRA_SHORTCUT_ID) ?: return null
        return shortcutId.takeIf { it.startsWith(ShareShortcuts.CLUSTER_PREFIX) }
            ?.removePrefix(ShareShortcuts.CLUSTER_PREFIX)
    }

    private fun extractSharePayload(intent: Intent?): SharedPayload? {
        if (intent?.action != Intent.ACTION_SEND) return null
        val mime = intent.type
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)
        val uri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(Intent.EXTRA_STREAM)
        }
        if (text.isNullOrBlank() && uri == null) return null
        return SharedPayload(text = text, fileUri = uri, mimeType = mime)
    }
}
