package app.knowhere.space

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.ui.NavDisplay
import app.knowhere.space.data.repository.AuthState
import app.knowhere.space.ui.components.CosmicBackground
import app.knowhere.space.ui.screens.EnterScreen
import app.knowhere.space.ui.screens.RecoverScreen
import app.knowhere.space.ui.screens.WorkspaceShell
import app.knowhere.space.ui.theme.LocalKnowhereColors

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
    val authRepo = KnowhereApp.instance.authRepository
    val authState by authRepo.authState.collectAsState()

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
                        EnterScreen(onOpenRecover = { backStack.add(Recover) })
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
