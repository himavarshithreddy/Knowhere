package app.knowhere.space.data.local

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "knowhere_prefs")

class ThemePreferences(private val context: Context) {

    private val darkThemeKey = booleanPreferencesKey("is_dark_theme")
    private val onboardingDoneKey = booleanPreferencesKey("has_completed_onboarding")

    /**
     * Defaults to dark mode, matching `localStorage.getItem("knowhere-theme") || "dark"`.
     */
    val isDarkTheme: Flow<Boolean> = context.dataStore.data.map { prefs ->
        prefs[darkThemeKey] ?: true
    }

    val hasCompletedOnboarding: Flow<Boolean> = context.dataStore.data.map { prefs ->
        prefs[onboardingDoneKey] ?: false
    }

    suspend fun setDarkTheme(isDark: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[darkThemeKey] = isDark
        }
    }

    suspend fun setOnboardingCompleted(completed: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[onboardingDoneKey] = completed
        }
    }
}
