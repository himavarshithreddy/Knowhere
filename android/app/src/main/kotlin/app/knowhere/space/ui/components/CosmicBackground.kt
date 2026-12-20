package app.knowhere.space.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlin.math.PI
import kotlin.math.sin
import kotlin.random.Random

private data class Star(
    val xFraction: Float,
    val yFraction: Float,
    val radius: Float,
    val phase: Float,
    val isAccent: Boolean
)

@Composable
fun CosmicBackground(modifier: Modifier = Modifier) {
    val colors = LocalKnowhereColors.current
    val stars = remember {
        val rng = Random(42)
        List(75) { idx ->
            Star(
                xFraction = rng.nextFloat(),
                yFraction = rng.nextFloat(),
                radius = 1.2f + rng.nextFloat() * 2.2f,
                phase = rng.nextFloat() * (2f * PI.toFloat()),
                isAccent = idx % 7 == 0
            )
        }
    }

    val transition = rememberInfiniteTransition(label = "cosmic_stars")
    val time by transition.animateFloat(
        initialValue = 0f,
        targetValue = (2f * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 12_000, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "star_twinkle"
    )

    Canvas(modifier = modifier.fillMaxSize()) {
        drawRect(color = colors.bg)

        // Subtle radial nebula glow
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(
                    colors.accent.copy(alpha = 0.14f),
                    colors.secondary.copy(alpha = 0.06f),
                    Color.Transparent
                ),
                center = Offset(size.width * 0.5f, size.height * 0.28f),
                radius = size.maxDimension * 0.55f
            ),
            center = Offset(size.width * 0.5f, size.height * 0.28f),
            radius = size.maxDimension * 0.55f
        )

        for (star in stars) {
            val alpha = 0.22f + 0.55f * ((sin(time + star.phase) + 1f) * 0.5f)
            val baseColor = if (star.isAccent) colors.accent else colors.text
            drawCircle(
                color = baseColor.copy(alpha = alpha),
                radius = star.radius,
                center = Offset(star.xFraction * size.width, star.yFraction * size.height)
            )
        }
    }
}
