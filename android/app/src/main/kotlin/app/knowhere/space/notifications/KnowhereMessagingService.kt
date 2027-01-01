package app.knowhere.space.notifications

import app.knowhere.space.KnowhereApp
import app.knowhere.space.data.remote.FcmTokenRequest
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class KnowhereMessagingService : FirebaseMessagingService() {

    override fun onMessageReceived(message: RemoteMessage) {
        ReminderWorker.ensureChannel(this)
        val title = message.notification?.title ?: message.data["title"] ?: "Knowhere"
        val body = message.notification?.body ?: message.data["body"] ?: "New rediscovery waiting."
        val resourceId = message.data["resourceId"] ?: "fcm_${System.currentTimeMillis()}"
        ReminderWorker.markNotifiedByFcm(this, resourceId)
        ReminderWorker.showReminderNotification(
            context = this,
            resourceId = resourceId,
            title = title,
            body = body
        )
    }

    override fun onNewToken(token: String) {
        CoroutineScope(Dispatchers.IO).launch {
            runCatching {
                KnowhereApp.instance.networkModule.api.registerFcmToken(FcmTokenRequest(token))
            }
        }
    }
}
