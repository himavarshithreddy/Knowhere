package app.knowhere.space.ui.theme

import android.app.Activity
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat

@Immutable
data class KnowhereExtendedColors(
    val bg: Color,
    val surface: Color,
    val surface2: Color,
    val text: Color,
    val muted: Color,
    val line: Color,
    val accent: Color,
    val accentStrong: Color,
    val secondary: Color,
    val brand: Color,
    val onAccent: Color,
    val danger: Color = KnowhereDanger,
    val success: Color = KnowhereSuccess
)

val LocalKnowhereColors = staticCompositionLocalOf {
    KnowhereExtendedColors(
        bg = DarkBg,
        surface = DarkSurface,
        surface2 = DarkSurface2,
        text = DarkText,
        muted = DarkMuted,
        line = DarkLine,
        accent = DarkPrimary,
        accentStrong = DarkAccentStrong,
        secondary = DarkSecondary,
        brand = DarkBrand,
        onAccent = DarkOnAccent
    )
}

private val KnowhereDarkScheme = darkColorScheme(
    primary = DarkPrimary,
    onPrimary = DarkOnAccent,
    primaryContainer = Color(0xFF2B2014),
    onPrimaryContainer = DarkPrimary,
    secondary = DarkSecondary,
    onSecondary = DarkOnAccent,
    secondaryContainer = Color(0xFF261E16),
    onSecondaryContainer = DarkPrimary,
    tertiary = DarkBrand,
    onTertiary = DarkOnAccent,
    tertiaryContainer = Color(0xFF1A251C),
    onTertiaryContainer = DarkBrand,
    background = DarkBg,
    onBackground = DarkText,
    surface = DarkSurface,
    onSurface = DarkText,
    surfaceVariant = DarkSurface2,
    onSurfaceVariant = DarkMuted,
    surfaceContainerLowest = DarkBg,
    surfaceContainerLow = DarkSurface,
    surfaceContainer = DarkSurface,
    surfaceContainerHigh = DarkSurface2,
    surfaceContainerHighest = Color(0xFF1E222B),
    outline = DarkLine,
    outlineVariant = DarkLine,
    error = KnowhereDanger,
    onError = DarkText
)

private val KnowhereLightScheme = lightColorScheme(
    primary = LightPrimary,
    onPrimary = LightOnAccent,
    primaryContainer = Color(0xFFECDDCE),
    onPrimaryContainer = LightPrimary,
    secondary = LightSecondary,
    onSecondary = LightOnAccent,
    secondaryContainer = Color(0xFFE7D8C9),
    onSecondaryContainer = LightPrimary,
    tertiary = LightBrand,
    onTertiary = LightOnAccent,
    tertiaryContainer = Color(0xFFDCE5DD),
    onTertiaryContainer = LightBrand,
    background = LightBg,
    onBackground = LightText,
    surface = LightSurface,
    onSurface = LightText,
    surfaceVariant = LightSurface2,
    onSurfaceVariant = LightMuted,
    surfaceContainerLowest = LightBg,
    surfaceContainerLow = LightSurface,
    surfaceContainer = LightSurface,
    surfaceContainerHigh = LightSurface2,
    surfaceContainerHighest = Color(0xFFD7CEBC),
    outline = LightLine,
    outlineVariant = LightLine,
    error = KnowhereLightDanger,
    onError = LightOnAccent
)

val KnowhereShapes = Shapes(
    extraSmall = RoundedCornerShape(4.dp),
    small = RoundedCornerShape(6.dp),
    medium = RoundedCornerShape(8.dp),
    large = RoundedCornerShape(12.dp),
    extraLarge = RoundedCornerShape(16.dp)
)

@Composable
fun KnowhereTheme(
    darkTheme: Boolean = true,
    content: @Composable () -> Unit
) {
    val extendedColors = if (darkTheme) {
        KnowhereExtendedColors(
            bg = DarkBg,
            surface = DarkSurface,
            surface2 = DarkSurface2,
            text = DarkText,
            muted = DarkMuted,
            line = DarkLine,
            accent = DarkPrimary,
            accentStrong = DarkAccentStrong,
            secondary = DarkSecondary,
            brand = DarkBrand,
            onAccent = DarkOnAccent
        )
    } else {
        KnowhereExtendedColors(
            bg = LightBg,
            surface = LightSurface,
            surface2 = LightSurface2,
            text = LightText,
            muted = LightMuted,
            line = LightLine,
            accent = LightPrimary,
            accentStrong = LightAccentStrong,
            secondary = LightSecondary,
            brand = LightBrand,
            onAccent = LightOnAccent,
            danger = KnowhereLightDanger,
            success = LightBrand
        )
    }

    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window
            if (window != null) {
                window.statusBarColor = extendedColors.bg.toArgb()
                window.navigationBarColor = extendedColors.bg.toArgb()
                WindowCompat.getInsetsController(window, view).apply {
                    isAppearanceLightStatusBars = !darkTheme
                    isAppearanceLightNavigationBars = !darkTheme
                }
            }
        }
    }

    CompositionLocalProvider(LocalKnowhereColors provides extendedColors) {
        MaterialTheme(
            colorScheme = if (darkTheme) KnowhereDarkScheme else KnowhereLightScheme,
            typography = KnowhereTypography,
            shapes = KnowhereShapes,
            content = content
        )
    }
}
