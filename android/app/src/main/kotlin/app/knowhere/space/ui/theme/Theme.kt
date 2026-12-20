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
    secondary = DarkSecondary,
    onSecondary = DarkText,
    tertiary = DarkBrand,
    background = DarkBg,
    onBackground = DarkText,
    surface = DarkSurface,
    onSurface = DarkText,
    surfaceVariant = DarkSurface2,
    onSurfaceVariant = DarkMuted,
    outline = DarkLine,
    error = KnowhereDanger,
    onError = DarkText
)

private val KnowhereLightScheme = lightColorScheme(
    primary = LightPrimary,
    onPrimary = LightOnAccent,
    secondary = LightSecondary,
    onSecondary = LightOnAccent,
    tertiary = LightBrand,
    background = LightBg,
    onBackground = LightText,
    surface = LightSurface,
    onSurface = LightText,
    surfaceVariant = LightSurface2,
    onSurfaceVariant = LightMuted,
    outline = LightLine,
    error = KnowhereDanger,
    onError = LightOnAccent
)

val KnowhereShapes = Shapes(
    extraSmall = RoundedCornerShape(5.dp),
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(10.dp),
    large = RoundedCornerShape(16.dp),
    extraLarge = RoundedCornerShape(20.dp)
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
            onAccent = LightOnAccent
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
