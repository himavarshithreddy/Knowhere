package app.knowhere.space.ui.main

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.knowhere.space.BuildConfig
import app.knowhere.space.KnowhereApp
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.launch

@Composable
fun MainScreen(modifier: Modifier = Modifier) {
    val colors = LocalKnowhereColors.current
    val scope = rememberCoroutineScope()
    val isDark by KnowhereApp.instance.themePreferences.isDarkTheme
        .collectAsState(initial = true)

    var healthStatus by remember { mutableStateOf("Checking backend...") }
    var healthOk by remember { mutableStateOf<Boolean?>(null) }

    fun checkHealth() {
        healthStatus = "Checking ${BuildConfig.API_BASE_URL}..."
        healthOk = null
        scope.launch {
            runCatching { KnowhereApp.instance.networkModule.api.health() }
                .onSuccess { res ->
                    healthOk = res.ok
                    healthStatus = if (res.ok) "Connected (200 OK)" else "Server returned ok=false"
                }
                .onFailure { err ->
                    healthOk = false
                    healthStatus = err.localizedMessage ?: "Connection failed"
                }
        }
    }

    LaunchedEffect(Unit) {
        checkHealth()
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .systemBarsPadding()
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(
                    text = "PHASE 1 · FOUNDATION",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.accent
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "Knowhere",
                    style = MaterialTheme.typography.displaySmall,
                    color = colors.text
                )
            }
            IconButton(
                onClick = {
                    scope.launch {
                        KnowhereApp.instance.themePreferences.setDarkTheme(!isDark)
                    }
                }
            ) {
                Icon(
                    imageVector = if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                    contentDescription = "Toggle theme",
                    tint = colors.accent
                )
            }
        }

        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = colors.surface),
            border = BorderStroke(1.dp, colors.line)
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = "BACKEND CONNECTION",
                    style = MaterialTheme.typography.labelSmall,
                    color = colors.muted
                )
                Text(
                    text = BuildConfig.API_BASE_URL,
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.text
                )
                Text(
                    text = healthStatus,
                    style = MaterialTheme.typography.titleMedium,
                    color = when (healthOk) {
                        true -> colors.success
                        false -> colors.danger
                        null -> colors.accent
                    }
                )
                Button(onClick = { checkHealth() }) {
                    Text("Retry Health Check")
                }
            }
        }
    }
}
