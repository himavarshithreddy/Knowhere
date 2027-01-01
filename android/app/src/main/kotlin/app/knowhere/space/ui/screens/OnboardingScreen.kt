package app.knowhere.space.ui.screens

import androidx.compose.animation.core.animateDpAsState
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.PlayCircle
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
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
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.util.lerp
import app.knowhere.space.KnowhereApp
import app.knowhere.space.ui.components.CosmicBackground
import app.knowhere.space.ui.theme.KnowhereMonoFont
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.launch
import kotlin.math.absoluteValue

private data class AtlasDemoSave(
    val meta: String,
    val title: String,
    val category: String
)

private val atlasDemoSaves = listOf(
    AtlasDemoSave("REEL · 0:48", "Quiet Typography Tips", "Videos"),
    AtlasDemoSave("YOUTUBE · 18M", "How Spaced Recall Works", "Videos"),
    AtlasDemoSave("PDF · 14P", "Spatial Memory Notes", "Notes"),
    AtlasDemoSave("MISSION · 3/4", "Launch Second Brain", "Missions")
)

@Composable
fun OnboardingScreen(
    onFinish: () -> Unit
) {
    val colors = LocalKnowhereColors.current
    val scope = rememberCoroutineScope()
    val isDark by KnowhereApp.instance.themePreferences.isDarkTheme.collectAsState(initial = true)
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
            // Top bar: Brand + Theme + Skip
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = "YOUR SECOND BRAIN",
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.accent
                    )
                    Text(
                        text = buildAnnotatedString {
                            append("Knowhere")
                            withStyle(SpanStyle(color = colors.brand)) { append(".") }
                        },
                        style = MaterialTheme.typography.headlineMedium,
                        color = colors.text
                    )
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = {
                            scope.launch { KnowhereApp.instance.themePreferences.setDarkTheme(!isDark) }
                        }
                    ) {
                        Icon(
                            imageVector = if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                            contentDescription = "Toggle theme",
                            tint = colors.accent
                        )
                    }
                    TextButton(onClick = onFinish) {
                        Text("Skip", color = colors.muted)
                    }
                }
            }

            // Full-focus narrative pager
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
                        .padding(vertical = 12.dp),
                    verticalArrangement = Arrangement.Center
                ) {
                    when (page) {
                        0 -> CaptureSlide()
                        1 -> UnderstandSlide()
                        2 -> RecallSlide()
                        else -> MomentumVaultSlide()
                    }
                }
            }

            // Anchored bottom navigation dock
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
                                .height(6.dp)
                                .width(width)
                                .clip(CircleShape)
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
private fun CaptureSlide() {
    val colors = LocalKnowhereColors.current
    var selectedTab by remember { mutableStateOf("All") }
    val tabs = listOf("All", "Videos", "Notes", "Missions")

    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        // Interactive Spatial Atlas Preview Card
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = MaterialTheme.shapes.large,
            color = colors.surface.copy(alpha = 0.9f),
            border = BorderStroke(1.dp, colors.line)
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text("01 / SPATIAL ATLAS", style = MaterialTheme.typography.labelSmall, color = colors.accent)

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    tabs.forEach { tab ->
                        val active = selectedTab == tab
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = if (active) colors.accent.copy(alpha = 0.16f) else colors.bg.copy(alpha = 0.72f),
                            border = BorderStroke(1.dp, if (active) colors.accent else colors.line),
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .clickable { selectedTab = tab }
                        ) {
                            Text(
                                text = tab,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (active) colors.accent else colors.muted,
                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 6.dp)
                            )
                        }
                    }
                }

                atlasDemoSaves
                    .filter { selectedTab == "All" || it.category == selectedTab }
                    .take(3)
                    .forEach { item ->
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(8.dp),
                            color = colors.bg.copy(alpha = 0.75f),
                            border = BorderStroke(1.dp, colors.line)
                        ) {
                            Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)) {
                                Text(item.meta, style = MaterialTheme.typography.labelSmall, color = colors.accent)
                                Text(
                                    text = item.title,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Medium,
                                    color = colors.text,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = buildAnnotatedString {
                    append("Everything you save, ")
                    withStyle(SpanStyle(color = colors.accent, fontStyle = FontStyle.Italic)) {
                        append("connected.")
                    }
                },
                style = MaterialTheme.typography.displaySmall,
                color = colors.text
            )
            Text(
                text = "Save links, Reels, YouTube videos, notes, and PDFs in a second. One calm home instead of fifty lost tabs.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.muted
            )
        }
    }
}

@Composable
private fun UnderstandSlide() {
    val colors = LocalKnowhereColors.current
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = MaterialTheme.shapes.large,
            color = colors.surface.copy(alpha = 0.9f),
            border = BorderStroke(1.dp, colors.line)
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text("02 / SPOKEN TRANSCRIPTS", style = MaterialTheme.typography.labelSmall, color = colors.brand)

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = colors.bg.copy(alpha = 0.75f),
                    border = BorderStroke(1.dp, colors.line),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(Icons.Rounded.PlayCircle, contentDescription = null, tint = colors.accent, modifier = Modifier.size(22.dp))
                        Column {
                            Text("YOUTUBE · 18M", style = MaterialTheme.typography.labelSmall, color = colors.muted)
                            Text("How Spaced Recall Builds Memory", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium, color = colors.text)
                        }
                    }
                }

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = colors.brand.copy(alpha = 0.08f),
                    border = BorderStroke(1.dp, colors.brand.copy(alpha = 0.3f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("AI SUMMARY · INDEXED", style = MaterialTheme.typography.labelSmall, color = colors.brand)
                        Text(
                            text = "\"Resurfacing saved ideas alongside related notes turns passive bookmarks into active memory.\"",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.text
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("#memory", "#transcript").forEach { tag ->
                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = colors.bg.copy(alpha = 0.7f),
                                    border = BorderStroke(1.dp, colors.line)
                                ) {
                                    Text(
                                        text = tag,
                                        fontFamily = KnowhereMonoFont,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = colors.muted,
                                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = buildAnnotatedString {
                    append("Videos turned into ")
                    withStyle(SpanStyle(color = colors.brand, fontStyle = FontStyle.Italic)) {
                        append("searchable notes.")
                    }
                },
                style = MaterialTheme.typography.displaySmall,
                color = colors.text
            )
            Text(
                text = "Spoken words from YouTube and Reels are transcribed and summarized automatically so you never scrub a timeline again.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.muted
            )
        }
    }
}

@Composable
private fun RecallSlide() {
    val colors = LocalKnowhereColors.current
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = MaterialTheme.shapes.large,
            color = colors.surface.copy(alpha = 0.9f),
            border = BorderStroke(1.dp, colors.line)
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text("03 / RECALL STUDIO · MCP", style = MaterialTheme.typography.labelSmall, color = colors.accent)

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = colors.bg.copy(alpha = 0.78f),
                    border = BorderStroke(1.dp, colors.line),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(Icons.Rounded.AutoAwesome, contentDescription = null, tint = colors.accent, modifier = Modifier.size(18.dp))
                        Text(
                            text = "\"What did I save about spatial memory?\"",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.text
                        )
                    }
                }

                listOf(
                    "PDF · 14P" to "Spatial Memory Notes",
                    "QUOTE · 04:12" to "How Spaced Recall Builds Memory"
                ).forEach { (meta, title) ->
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = colors.accent.copy(alpha = 0.08f),
                        border = BorderStroke(1.dp, colors.accent.copy(alpha = 0.28f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Text(meta, style = MaterialTheme.typography.labelSmall, color = colors.accent)
                            Text(title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium, color = colors.text)
                        }
                    }
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = buildAnnotatedString {
                    append("Remember it ")
                    withStyle(SpanStyle(color = colors.accent, fontStyle = FontStyle.Italic)) {
                        append("where you work.")
                    }
                },
                style = MaterialTheme.typography.displaySmall,
                color = colors.text
            )
            Text(
                text = "Bring your saved links, notes, and video timestamps straight into ChatGPT and Claude whenever a question comes up.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.muted
            )
        }
    }
}

@Composable
private fun MomentumVaultSlide() {
    val colors = LocalKnowhereColors.current
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = MaterialTheme.shapes.large,
            color = colors.surface.copy(alpha = 0.9f),
            border = BorderStroke(1.dp, colors.line)
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text("04 / MOMENTUM & SANCTUARY", style = MaterialTheme.typography.labelSmall, color = colors.brand)

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = colors.bg.copy(alpha = 0.75f),
                    border = BorderStroke(1.dp, colors.line),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = colors.accent, modifier = Modifier.size(20.dp))
                        Column {
                            Text("ACTIVE MISSION · 3/4 MILESTONES", style = MaterialTheme.typography.labelSmall, color = colors.accent)
                            Text("Ship Second Brain Workflow", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium, color = colors.text)
                        }
                    }
                }

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = colors.brand.copy(alpha = 0.08f),
                    border = BorderStroke(1.dp, colors.brand.copy(alpha = 0.3f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(Icons.Rounded.Lock, contentDescription = null, tint = colors.brand, modifier = Modifier.size(20.dp))
                        Column {
                            Text("PRIVATE VAULT · PIN + BIOMETRIC", style = MaterialTheme.typography.labelSmall, color = colors.brand)
                            Text("Sensitive ideas stay sealed until unlocked", style = MaterialTheme.typography.bodySmall, color = colors.text)
                        }
                    }
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = buildAnnotatedString {
                    append("Turn saves into ")
                    withStyle(SpanStyle(color = colors.brand, fontStyle = FontStyle.Italic)) {
                        append("action or privacy.")
                    }
                },
                style = MaterialTheme.typography.displaySmall,
                color = colors.text
            )
            Text(
                text = "Track Missions with checklists and gentle reminders, or lock private discoveries inside your biometric Vault.",
                style = MaterialTheme.typography.bodyMedium,
                color = colors.muted
            )
        }
    }
}
