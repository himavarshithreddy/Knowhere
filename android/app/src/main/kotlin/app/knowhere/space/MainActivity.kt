package app.knowhere.space

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.fragment.app.FragmentActivity
import app.knowhere.space.notifications.ReminderWorker
import app.knowhere.space.ui.theme.KnowhereTheme

data class SharedPayload(
    val text: String? = null,
    val fileUri: Uri? = null,
    val mimeType: String? = null
)

class MainActivity : FragmentActivity() {

    private var pendingShare by mutableStateOf<SharedPayload?>(null)
    private var pendingOpenResourceId by mutableStateOf<String?>(null)
    private var pendingRecoveryLink by mutableStateOf<String?>(null)

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ -> }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)

        requestNotificationPermissionIfNeeded()
        handleIncomingIntent(intent)
        enableEdgeToEdge()
        setContent {
            val isDark by KnowhereApp.instance.themePreferences.isDarkTheme
                .collectAsState(initial = true)

            KnowhereTheme(darkTheme = isDark) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    MainNavigation(
                        pendingShare = pendingShare,
                        onConsumeShare = { pendingShare = null },
                        pendingOpenResourceId = pendingOpenResourceId,
                        onConsumeOpenResource = { pendingOpenResourceId = null },
                        pendingRecoveryLink = pendingRecoveryLink,
                        onConsumeRecoveryLink = { pendingRecoveryLink = null }
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    private fun handleIncomingIntent(intent: Intent?) {
        if (intent == null) return

        // 1. Widget / Notification deep open
        val resourceId = intent.getStringExtra(ReminderWorker.EXTRA_RESOURCE_ID)
        if (!resourceId.isNullOrBlank()) {
            pendingOpenResourceId = resourceId
        }

        // 2. Firebase Email Recovery App Link
        val dataString = intent.dataString
        if (intent.action == Intent.ACTION_VIEW &&
            !dataString.isNullOrBlank() &&
            KnowhereApp.instance.authRepository.isRecoveryLink(dataString)
        ) {
            pendingRecoveryLink = dataString
        }

        // 3. Share Sheet (ACTION_SEND)
        if (intent.action == Intent.ACTION_SEND) {
            val mime = intent.type
            val text = intent.getStringExtra(Intent.EXTRA_TEXT)
            val uri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
            if (!text.isNullOrBlank() || uri != null) {
                pendingShare = SharedPayload(text = text, fileUri = uri, mimeType = mime)
            }
        }
    }
}
