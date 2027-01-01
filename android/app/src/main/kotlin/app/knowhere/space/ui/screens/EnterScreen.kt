package app.knowhere.space.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.knowhere.space.KnowhereApp
import app.knowhere.space.data.repository.CoordsEnterOutcome
import app.knowhere.space.ui.components.CosmicBackground
import app.knowhere.space.ui.theme.KnowhereMonoFont
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.launch

private enum class EnterMode { COORDS, EMAIL, RECOVER }

private val COORDS_REGEX = Regex("^[A-Z]{2}-\\d{4}$")
private val EMAIL_REGEX = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")

private fun formatCoordsInput(raw: String): String {
    val clean = raw.uppercase().replace(Regex("[^A-Z0-9]"), "").take(6)
    return if (clean.length > 2) {
        "${clean.substring(0, 2)}-${clean.substring(2)}"
    } else {
        clean
    }
}

@Composable
fun EnterScreen(
    onOpenRecover: () -> Unit = {},
    onReplayOnboarding: (() -> Unit)? = null
) {
    val colors = LocalKnowhereColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val authRepo = KnowhereApp.instance.authRepository

    var mode by remember { mutableStateOf(EnterMode.COORDS) }
    var coordsValue by remember { mutableStateOf(TextFieldValue("")) }
    val coords = coordsValue.text
    var email by remember { mutableStateOf("") }
    var suggestions by remember { mutableStateOf<List<String>>(emptyList()) }
    var suggestionsLoading by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf<String?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var lastAutoAttempt by remember { mutableStateOf("") }

    fun loadSuggestions() {
        suggestionsLoading = true
        scope.launch {
            authRepo.getCoordsSuggestions(4)
                .onSuccess { suggestions = it }
                .onFailure { errorMessage = it.message }
            suggestionsLoading = false
        }
    }

    fun submitCoords(targetCoords: String, recoveryEmail: String? = null) {
        if (busy) return
        val activity = context as? android.app.Activity
        busy = true
        errorMessage = null
        statusMessage = null
        scope.launch {
            val call = if (activity != null) {
                authRepo.enterWithCoords(activity, targetCoords, recoveryEmail)
            } else {
                authRepo.enterWithCoords(targetCoords, recoveryEmail)
            }
            call
                .onSuccess { outcome ->
                    when (outcome) {
                        CoordsEnterOutcome.NeedsEmail -> {
                            mode = EnterMode.EMAIL
                            statusMessage = "New Coords. Register a passkey to protect your space."
                        }
                        is CoordsEnterOutcome.Success -> {
                            statusMessage = if (outcome.created) {
                                "Knowhere opened. Welcome aboard."
                            } else {
                                "Docking at Knowhere..."
                            }
                        }
                    }
                }
                .onFailure { err ->
                    errorMessage = err.message ?: "Failed to enter."
                    if (err.message?.contains("claimed", ignoreCase = true) == true) {
                        lastAutoAttempt = ""
                        coordsValue = TextFieldValue("")
                        loadSuggestions()
                    }
                }
            busy = false
        }
    }

    LaunchedEffect(Unit) {
        loadSuggestions()
    }

    LaunchedEffect(coords, mode) {
        if (mode == EnterMode.COORDS && COORDS_REGEX.matches(coords) && lastAutoAttempt != coords && !busy) {
            lastAutoAttempt = coords
            submitCoords(coords)
        }
    }

    val scrollState = rememberScrollState()

    Box(modifier = Modifier.fillMaxSize()) {
        CosmicBackground()

        Column(
            modifier = Modifier
                .fillMaxSize()
                .systemBarsPadding()
                .verticalScroll(scrollState)
                .padding(horizontal = 24.dp, vertical = 18.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = buildAnnotatedString {
                        append("Knowhere")
                        withStyle(SpanStyle(color = colors.brand)) { append(".") }
                    },
                    style = MaterialTheme.typography.headlineMedium,
                    color = colors.text
                )
                if (onReplayOnboarding != null) {
                    TextButton(onClick = onReplayOnboarding) {
                        Text("Tour", color = colors.muted)
                    }
                }
            }

            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = buildAnnotatedString {
                        append("Your mind moves on.\n")
                        withStyle(SpanStyle(color = colors.accent, fontStyle = FontStyle.Italic)) {
                            append("Knowhere")
                        }
                        append(" keeps it.")
                    },
                    style = MaterialTheme.typography.headlineMedium,
                    color = colors.text
                )
                Text(
                    text = "Sign in with Coords or Google to open your library.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.muted
                )
            }

            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                color = colors.surface.copy(alpha = 0.92f),
                border = BorderStroke(1.dp, colors.line)
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    when (mode) {
                        EnterMode.COORDS, EnterMode.EMAIL -> {
                            OutlinedTextField(
                                value = coordsValue,
                                onValueChange = { nextValue ->
                                    val formatted = formatCoordsInput(nextValue.text)
                                    val cleanBeforeCursor = nextValue.text
                                        .take(nextValue.selection.end.coerceIn(0, nextValue.text.length))
                                        .uppercase()
                                        .replace(Regex("[^A-Z0-9]"), "")
                                        .length
                                        .coerceAtMost(6)
                                    val newCursor = (if (cleanBeforeCursor > 2) cleanBeforeCursor + 1 else cleanBeforeCursor)
                                        .coerceIn(0, formatted.length)
                                    lastAutoAttempt = ""
                                    coordsValue = TextFieldValue(
                                        text = formatted,
                                        selection = TextRange(newCursor)
                                    )
                                    errorMessage = null
                                },
                                label = { Text("Coords") },
                                placeholder = {
                                    Text(
                                        text = "AB-1234",
                                        modifier = Modifier.fillMaxWidth(),
                                        style = TextStyle(
                                            fontFamily = KnowhereMonoFont,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 24.sp,
                                            letterSpacing = 4.sp,
                                            textAlign = TextAlign.Center,
                                            color = colors.muted.copy(alpha = 0.45f)
                                        )
                                    )
                                },
                                singleLine = true,
                                enabled = !busy && mode == EnterMode.COORDS,
                                textStyle = TextStyle(
                                    fontFamily = KnowhereMonoFont,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 24.sp,
                                    letterSpacing = 4.sp,
                                    textAlign = TextAlign.Center,
                                    color = colors.text
                                ),
                                keyboardOptions = KeyboardOptions(
                                    capitalization = KeyboardCapitalization.Characters,
                                    imeAction = ImeAction.Go
                                ),
                                keyboardActions = KeyboardActions(
                                    onGo = {
                                        if (COORDS_REGEX.matches(coords)) {
                                            submitCoords(coords)
                                        }
                                    }
                                ),
                                trailingIcon = if (busy) {
                                    {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(20.dp),
                                            strokeWidth = 2.dp,
                                            color = colors.accent
                                        )
                                    }
                                } else null,
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = colors.accent,
                                    unfocusedBorderColor = colors.line,
                                    focusedLabelColor = colors.accent,
                                    unfocusedLabelColor = colors.muted
                                ),
                                modifier = Modifier.fillMaxWidth()
                            )

                            if (mode == EnterMode.COORDS) {
                                Button(
                                    onClick = { submitCoords(coords) },
                                    enabled = !busy && COORDS_REGEX.matches(coords),
                                    shape = MaterialTheme.shapes.medium,
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = colors.accent,
                                        contentColor = colors.onAccent,
                                        disabledContainerColor = colors.surface2,
                                        disabledContentColor = colors.muted
                                    ),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                ) {
                                    Text(
                                        text = "Enter",
                                        style = MaterialTheme.typography.titleMedium
                                    )
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Available Coords",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = colors.muted
                                    )
                                    TextButton(
                                        onClick = { loadSuggestions() },
                                        enabled = !busy && !suggestionsLoading
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.Refresh,
                                            contentDescription = "Rescan",
                                            tint = colors.accent,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(Modifier.size(4.dp))
                                        Text("Rescan", color = colors.accent)
                                    }
                                }

                                if (suggestionsLoading) {
                                    Text(
                                        text = "Scanning available Coords...",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.muted
                                    )
                                } else {
                                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        suggestions.chunked(2).forEach { pair ->
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                                            ) {
                                                pair.forEach { suggestion ->
                                                    val isChipSelected = coords == suggestion
                                                    OutlinedButton(
                                                        onClick = {
                                                            lastAutoAttempt = ""
                                                            coordsValue = TextFieldValue(
                                                                text = suggestion,
                                                                selection = TextRange(suggestion.length)
                                                            )
                                                        },
                                                        shape = MaterialTheme.shapes.medium,
                                                        border = BorderStroke(
                                                            1.dp,
                                                            if (isChipSelected) colors.accent else colors.line
                                                        ),
                                                        colors = ButtonDefaults.outlinedButtonColors(
                                                            containerColor = if (isChipSelected) colors.accent else colors.surface2,
                                                            contentColor = if (isChipSelected) colors.onAccent else colors.text
                                                        ),
                                                        modifier = Modifier
                                                            .weight(1f)
                                                            .height(42.dp)
                                                    ) {
                                                        Text(
                                                            text = suggestion,
                                                            fontFamily = KnowhereMonoFont,
                                                            fontWeight = FontWeight.SemiBold,
                                                            maxLines = 1
                                                        )
                                                    }
                                                }
                                                if (pair.size == 1) {
                                                    Spacer(modifier = Modifier.weight(1f))
                                                }
                                            }
                                        }
                                    }
                                }

                                Box(
                                    modifier = Modifier.fillMaxWidth(),
                                    contentAlignment = Alignment.Center
                                ) {
                                    TextButton(onClick = {
                                        mode = EnterMode.RECOVER
                                        errorMessage = null
                                        statusMessage = null
                                    }) {
                                        Text(
                                            if (COORDS_REGEX.matches(coords)) "Lost passkey? Recover" else "Forgot your Coords?",
                                            color = colors.muted
                                        )
                                    }
                                }
                            } else {
                                OutlinedTextField(
                                    value = email,
                                    onValueChange = { email = it; errorMessage = null },
                                    label = { Text("Recovery email (optional)") },
                                    placeholder = { Text("you@example.com") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(
                                        keyboardType = KeyboardType.Email,
                                        imeAction = ImeAction.Done
                                    ),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = colors.accent,
                                        unfocusedBorderColor = colors.line,
                                        focusedLabelColor = colors.accent,
                                        unfocusedLabelColor = colors.muted
                                    ),
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Text(
                                    text = "Used only to recover your space if you lose your passkey.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.muted
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    OutlinedButton(
                                        onClick = {
                                            mode = EnterMode.COORDS
                                            email = ""
                                            errorMessage = null
                                            statusMessage = null
                                        },
                                        shape = MaterialTheme.shapes.medium,
                                        border = BorderStroke(1.dp, colors.line),
                                        colors = ButtonDefaults.outlinedButtonColors(contentColor = colors.text),
                                        modifier = Modifier.weight(0.75f).height(48.dp)
                                    ) {
                                        Text("Back", maxLines = 1)
                                    }
                                    Button(
                                        onClick = {
                                            val trimmed = email.trim()
                                            if (trimmed.isNotEmpty() && !EMAIL_REGEX.matches(trimmed)) {
                                                errorMessage = "Enter a valid recovery email."
                                            } else {
                                                submitCoords(coords, trimmed)
                                            }
                                        },
                                        enabled = !busy,
                                        shape = MaterialTheme.shapes.medium,
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = colors.accent,
                                            contentColor = colors.onAccent,
                                            disabledContainerColor = colors.surface2,
                                            disabledContentColor = colors.muted
                                        ),
                                        modifier = Modifier.weight(1.25f).height(48.dp)
                                    ) {
                                        Text("Create Passkey", maxLines = 1)
                                    }
                                }
                            }
                        }

                        EnterMode.RECOVER -> {
                            Text(
                                text = "Recover your Coords",
                                style = MaterialTheme.typography.titleMedium,
                                color = colors.text
                            )
                            OutlinedTextField(
                                value = email,
                                onValueChange = { email = it; errorMessage = null },
                                label = { Text("Account email *") },
                                placeholder = { Text("you@example.com") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = colors.accent,
                                    unfocusedBorderColor = colors.line,
                                    focusedLabelColor = colors.accent,
                                    unfocusedLabelColor = colors.muted
                                ),
                                modifier = Modifier.fillMaxWidth()
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                OutlinedButton(
                                    onClick = {
                                        mode = EnterMode.COORDS
                                        email = ""
                                        errorMessage = null
                                        statusMessage = null
                                    },
                                    shape = MaterialTheme.shapes.medium,
                                    border = BorderStroke(1.dp, colors.line),
                                    colors = ButtonDefaults.outlinedButtonColors(contentColor = colors.text),
                                    modifier = Modifier.weight(1f).height(48.dp)
                                ) {
                                    Text("Back")
                                }
                                Button(
                                    onClick = {
                                        if (!EMAIL_REGEX.matches(email.trim())) {
                                            errorMessage = "Enter a valid email address."
                                        } else {
                                            busy = true
                                            scope.launch {
                                                authRepo.requestCoordsRecovery(email)
                                                    .onSuccess { msg ->
                                                        statusMessage = msg
                                                        mode = EnterMode.COORDS
                                                        email = ""
                                                    }
                                                    .onFailure { err -> errorMessage = err.message }
                                                busy = false
                                            }
                                        }
                                    },
                                    enabled = !busy,
                                    shape = MaterialTheme.shapes.medium,
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = colors.accent,
                                        contentColor = colors.onAccent,
                                        disabledContainerColor = colors.surface2,
                                        disabledContentColor = colors.muted
                                    ),
                                    modifier = Modifier.weight(1f).height(48.dp)
                                ) {
                                    Text("Send link")
                                }
                            }
                        }
                    }

                    AnimatedVisibility(visible = statusMessage != null) {
                        statusMessage?.let {
                            Text(
                                text = it,
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.success
                            )
                        }
                    }

                    AnimatedVisibility(visible = errorMessage != null) {
                        errorMessage?.let {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    text = it,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.danger
                                )
                                if (mode == EnterMode.COORDS && it.contains("passkey", ignoreCase = true)) {
                                    TextButton(
                                        onClick = {
                                            mode = EnterMode.RECOVER
                                            errorMessage = null
                                            statusMessage = null
                                        }
                                    ) {
                                        Text("Lost your passkey? Recover via email", color = colors.accent)
                                    }
                                }
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        HorizontalDivider(modifier = Modifier.weight(1f), color = colors.line)
                        Text("or", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                        HorizontalDivider(modifier = Modifier.weight(1f), color = colors.line)
                    }

                    OutlinedButton(
                        onClick = {
                            val activity = context as? android.app.Activity
                            if (activity != null && !busy) {
                                busy = true
                                errorMessage = null
                                scope.launch {
                                    authRepo.signInWithGoogle(activity)
                                        .onFailure { err -> errorMessage = err.message ?: "Google sign-in failed." }
                                    busy = false
                                }
                            }
                        },
                        enabled = !busy,
                        shape = MaterialTheme.shapes.medium,
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = colors.surface2,
                            contentColor = colors.text
                        ),
                        border = BorderStroke(1.dp, colors.line),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                    ) {
                        Text("Continue with Google", color = colors.text)
                    }
                }
            }
        }
    }
}
