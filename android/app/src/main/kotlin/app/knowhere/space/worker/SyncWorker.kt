package app.knowhere.space.worker

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import app.knowhere.space.KnowhereApp
import app.knowhere.space.data.remote.CreateResourceRequest
import kotlinx.serialization.json.JsonObject

class SyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val app = KnowhereApp.instance
        val db = app.offlineDatabase
        val api = app.networkModule.api
        val json = app.networkModule.json

        val pending = db.getPendingMutations()
        for (item in pending) {
            val ok = runCatching {
                when (item.operation) {
                    "CREATE" -> {
                        val req = json.decodeFromString<CreateResourceRequest>(item.payloadJson)
                        api.createResource(req)
                    }
                    "UPDATE" -> {
                        if (!item.resourceId.startsWith("local_")) {
                            val patch = json.decodeFromString<JsonObject>(item.payloadJson)
                            api.updateResource(item.resourceId, patch)
                        }
                    }
                    "DELETE" -> {
                        if (!item.resourceId.startsWith("local_")) {
                            api.deleteResource(item.resourceId)
                        }
                    }
                }
            }.isSuccess

            if (ok) {
                db.deletePendingMutation(item.id)
            } else {
                return Result.retry()
            }
        }

        app.dataRepository.refresh(background = true)
        return Result.success()
    }

    companion object {
        private const val WORK_NAME = "knowhere_offline_sync"

        fun schedule(context: Context) {
            val request = OneTimeWorkRequestBuilder<SyncWorker>()
                .setConstraints(
                    Constraints.Builder()
                        .setRequiredNetworkType(NetworkType.CONNECTED)
                        .build()
                )
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(
                WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                request
            )
        }
    }
}
