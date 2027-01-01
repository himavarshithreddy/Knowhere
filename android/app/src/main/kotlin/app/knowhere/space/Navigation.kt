package app.knowhere.space

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.ui.NavDisplay
import app.knowhere.space.data.repository.AuthState
import app.knowhere.space.ui.components.CosmicBackground
import app.knowhere.space.ui.screens.EnterScreen
import app.knowhere.space.ui.screens.OnboardingScreen
import app.knowhere.space.ui.screens.RecoverScreen
import app.knowhere.space.ui.screens.WorkspaceShell
import app.knowhere.space.ui.theme.LocalKnowhereColors
import kotlinx.coroutines.launch

@Composable
fun MainNavigation(
    pendingShare: SharedPayload? = null,
    onConsumeShare: () -> Unit = {},
    pendingOpenResourceId: String? = null,
    onConsumeOpenResource: () -> Unit = {},
    pendingRecoveryLink: String? = null,
    onConsumeRecoveryLink: () -> Unit = {}
) {
    val colors = LocalKnowhereColors.current
    val scope = rememberCoroutineScope()
    val authRepo = KnowhereApp.instance.authRepository
    val themePrefs = KnowhereApp.instance.themePreferences
    val authState by authRepo.authState.collectAsState()
    val onboardingDone by themePrefs.hasCompletedOnboarding.collectAsState(initial = null)

    LaunchedEffect(Unit) {
        authRepo.checkSession()
    }

    when (val state = authState) {
        AuthState.Loading -> {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CosmicBackground()
                CircularProgressIndicator(color = colors.accent)
            }
        }
        AuthState.Unauthenticated -> {
            val showOnboarding = onboardingDone == false && pendingRecoveryLink.isNullOrBlank()
            AnimatedContent(
                targetState = Pair(onboardingDone == null, showOnboarding),
                transitionSpec = { fadeIn() togetherWith fadeOut() },
                label = "auth_onboarding_transition"
            ) { (isPrefLoading, shouldShowOnboarding) ->
                if (isPrefLoading) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        CosmicBackground()
                    }
                } else if (shouldShowOnboarding) {
                    OnboardingScreen(
                        onFinish = {
                            scope.launch { themePrefs.setOnboardingCompleted(true) }
                        }
                    )
                } else {
                    val backStack = rememberNavBackStack(Main)
                    LaunchedEffect(pendingRecoveryLink) {
                        if (!pendingRecoveryLink.isNullOrBlank()) {
                            backStack.add(Recover)
                        }
                    }
                    NavDisplay(
                        backStack = backStack,
                        onBack = { backStack.removeLastOrNull() },
                        entryProvider = entryProvider {
                            entry<Main> {
                                EnterScreen(
                                    onOpenRecover = { backStack.add(Recover) },
                                    onReplayOnboarding = {
                                        scope.launch { themePrefs.setOnboardingCompleted(false) }
                                    }
                                )
                            }
                            entry<Recover> {
                                RecoverScreen(
                                    recoveryLink = pendingRecoveryLink,
                                    onConsumeRecoveryLink = onConsumeRecoveryLink,
                                    onBackToEnter = { backStack.removeLastOrNull() }
                                )
                            }
                        }
                    )
                }
            }
        }
        is AuthState.Authenticated -> {
            WorkspaceShell(
                user = state.user,
                pendingShare = pendingShare,
                onConsumeShare = onConsumeShare,
                pendingOpenResourceId = pendingOpenResourceId,
                onConsumeOpenResource = onConsumeOpenResource
            )
        }
    }
}
