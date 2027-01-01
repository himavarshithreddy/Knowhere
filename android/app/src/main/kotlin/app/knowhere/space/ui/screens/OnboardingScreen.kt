package app.knowhere.space.ui.screens

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Book
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Message
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.util.lerp
import app.knowhere.space.ui.components.CosmicBackground
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.launch
import kotlin.math.absoluteValue

@Composable
fun OnboardingScreen(
    onFinish: () -> Unit
) {
    val colors = LocalKnowhereColors.current
    val scope = rememberCoroutineScope()
    val pagerState = rememberPagerState(pageCount = { 4 })

    Box(modifier = Modifier.fillMaxSize()) {
        CosmicBackground()

        Column(
            modifier = Modifier
                .fillMaxSize()
                .systemBarsPadding()
                .padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            // Top bar: Wordmark + Skip (matches landing header)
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

                TextButton(onClick = onFinish) {
                    Text("Skip", color = colors.muted)
                }
            }

            // Narrative pager matching the landing page flow
            HorizontalPager(
                state = pagerState,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
            ) { page ->
                val pageOffset = ((pagerState.currentPage - page) + pagerState.currentPageOffsetFraction).absoluteValue
                val alphaFactor = lerp(0.35f, 1f, 1f - pageOffset.coerceIn(0f, 1f))
                val scaleFactor = lerp(0.95f, 1f, 1f - pageOffset.coerceIn(0f, 1f))

                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer {
                            alpha = alphaFactor
                            scaleX = scaleFactor
                            scaleY = scaleFactor
                        }
                        .padding(vertical = 8.dp),
                    verticalArrangement = Arrangement.Center
                ) {
                    when (page) {
                        0 -> HeroPromiseSlide()
                        1 -> CaptureUnderstandSlide()
                        2 -> RediscoverAccessSlide()
                        else -> MissionsVaultSlide()
                    }
                }
            }

            // Bottom dock
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    repeat(4) { index ->
                        val active = pagerState.currentPage == index
                        val width by animateDpAsState(
                            targetValue = if (active) 24.dp else 6.dp,
                            label = "onboarding_dot_width"
                        )
                        Box(
                            modifier = Modifier
                                .height(4.dp)
                                .width(width)
                                .clip(RoundedCornerShape(2.dp))
                                .background(if (active) colors.accent else colors.line)
                        )
                    }
                }

                Button(
                    onClick = {
                        if (pagerState.currentPage < 3) {
                            scope.launch { pagerState.animateScrollToPage(pagerState.currentPage + 1) }
                        } else {
                            onFinish()
                        }
                    },
                    shape = MaterialTheme.shapes.medium,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = colors.accent,
                        contentColor = colors.onAccent
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp)
                ) {
                    Text(
                        text = if (pagerState.currentPage < 3) "Continue" else "Enter Knowhere",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Spacer(Modifier.size(8.dp))
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                }

                TextButton(onClick = onFinish) {
                    Text(
                        text = "Already have Coords? Sign in",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.muted
                    )
                }
            }
        }
    }
}

@Composable
private fun HeroPromiseSlide() {
    val colors = LocalKnowhereColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(18.dp)
    ) {
        Text(
            text = buildAnnotatedString {
                append("Your mind moves on.\n")
                withStyle(SpanStyle(color = colors.accent, fontStyle = FontStyle.Italic)) {
                    append("Knowhere")
                }
                append(" keeps it.")
            },
            style = MaterialTheme.typography.displaySmall,
            color = colors.text,
            textAlign = TextAlign.Center
        )

        Text(
            text = "Share straight from Instagram or YouTube, or save articles, PDFs, and notes.",
            style = MaterialTheme.typography.bodyLarge,
            fontWeight = FontWeight.Medium,
            color = colors.text,
            textAlign = TextAlign.Center
        )

        Text(
            text = "Spoken audio gets transcribed and summarized—then brought back right inside ChatGPT, Claude, your Library, Widgets, and Notifications.",
            style = MaterialTheme.typography.bodyMedium,
            color = colors.muted,
            textAlign = TextAlign.Center
        )

        Spacer(Modifier.height(4.dp))

        // Subtle 4-stage journey pill strip matching web flow
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            listOf(
                "Capture" to colors.accent,
                "Understand" to colors.accent,
                "Rediscover" to colors.brand,
                "Access" to colors.brand
            ).forEachIndexed { idx, (label, dotColor) ->
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(dotColor)
                    )
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelMedium,
                        color = colors.muted
                    )
                }
                if (idx < 3) {
                    Text(
                        text = " → ",
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.muted.copy(alpha = 0.6f)
                    )
                }
            }
        }
    }
}

@Composable
private fun CaptureUnderstandSlide() {
    val colors = LocalKnowhereColors.current
    Column(verticalArrangement = Arrangement.spacedBy(22.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                text = buildAnnotatedString {
                    append("From a fleeting save to ")
                    withStyle(SpanStyle(color = colors.accent, fontStyle = FontStyle.Italic)) {
                        append("something useful.")
                    }
                },
                style = MaterialTheme.typography.headlineMedium,
                color = colors.text
            )
            Text(
                text = "Tap Share inside Instagram or YouTube and pick Knowhere—no copying links.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.muted
            )
        }

        EditorialStageBlock(
            title = "Capture",
            subtitle = "Bring anything in",
            accentColor = colors.accent,
            items = listOf(
                Icons.Rounded.Movie to "Instagram Reels",
                Icons.Rounded.PlayArrow to "YouTube videos",
                Icons.Rounded.Public to "Articles & websites",
                Icons.Rounded.Description to "PDFs & Documents",
                Icons.Rounded.EditNote to "Notes & ideas"
            )
        )

        EditorialStageBlock(
            title = "Understand",
            subtitle = "Read & distilled",
            accentColor = colors.accent,
            items = listOf(
                Icons.Rounded.GraphicEq to "Spoken-word transcripts",
                Icons.Rounded.AutoAwesome to "Clear, concise summaries",
                Icons.Rounded.Folder to "Organized by topic"
            )
        )
    }
}

@Composable
private fun RediscoverAccessSlide() {
    val colors = LocalKnowhereColors.current
    Column(verticalArrangement = Arrangement.spacedBy(22.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                text = buildAnnotatedString {
                    append("Search what you saved. ")
                    withStyle(SpanStyle(color = colors.brand, fontStyle = FontStyle.Italic)) {
                        append("Or ask your AI.")
                    }
                },
                style = MaterialTheme.typography.headlineMedium,
                color = colors.text
            )
            Text(
                text = "Find a half-remembered spoken quote, or connect Knowhere to ChatGPT and Claude.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.muted
            )
        }

        EditorialStageBlock(
            title = "Rediscover",
            subtitle = "Returned in context",
            accentColor = colors.brand,
            items = listOf(
                Icons.Rounded.Explore to "Search by quote or topic",
                Icons.Rounded.Book to "Related saves connected",
                Icons.Rounded.AutoAwesome to "Rediscovered when relevant"
            )
        )

        EditorialStageBlock(
            title = "Access",
            subtitle = "Everywhere you work",
            accentColor = colors.brand,
            items = listOf(
                Icons.Rounded.Message to "ChatGPT & Claude (MCP)",
                Icons.Rounded.Book to "Your Library",
                Icons.Rounded.GridView to "Android Home Widget",
                Icons.Rounded.NotificationsActive to "Timely Notifications"
            )
        )
    }
}

@Composable
private fun MissionsVaultSlide() {
    val colors = LocalKnowhereColors.current
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                text = buildAnnotatedString {
                    append("Follow through, ")
                    withStyle(SpanStyle(color = colors.brand, fontStyle = FontStyle.Italic)) {
                        append("or keep it private.")
                    }
                },
                style = MaterialTheme.typography.headlineMedium,
                color = colors.text
            )
            Text(
                text = "Turn any save into a Mission with custom date & time reminders, or seal private notes behind your 4-digit PIN.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.muted
            )
        }

        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp),
            color = colors.surface.copy(alpha = 0.88f),
            border = BorderStroke(1.dp, colors.line)
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = colors.accent, modifier = Modifier.size(20.dp))
                    Column {
                        Text("Missions & Custom Reminders", style = MaterialTheme.typography.titleSmall, color = colors.text)
                        Text("Checklists with custom date & time alerts", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                }
                HorizontalDivider(color = colors.line)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Icon(Icons.Rounded.Lock, contentDescription = null, tint = colors.brand, modifier = Modifier.size(20.dp))
                    Column {
                        Text("4-Digit PIN Private Vault", style = MaterialTheme.typography.titleSmall, color = colors.text)
                        Text("Hidden from widgets, notifications, and AI", style = MaterialTheme.typography.bodySmall, color = colors.muted)
                    }
                }
            }
        }
    }
}

@Composable
private fun EditorialStageBlock(
    title: String,
    subtitle: String,
    accentColor: Color,
    items: List<Pair<ImageVector, String>>
) {
    val colors = LocalKnowhereColors.current
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(7.dp)
                    .clip(CircleShape)
                    .background(accentColor)
            )
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold,
                color = colors.text
            )
            Text(
                text = "· $subtitle",
                style = MaterialTheme.typography.bodySmall,
                color = colors.muted
            )
        }
        HorizontalDivider(color = accentColor.copy(alpha = 0.45f))
        items.forEach { (icon, label) ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 3.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Icon(icon, contentDescription = null, tint = accentColor, modifier = Modifier.size(16.dp))
                Text(label, style = MaterialTheme.typography.bodyMedium, color = colors.text)
            }
        }
    }
}
