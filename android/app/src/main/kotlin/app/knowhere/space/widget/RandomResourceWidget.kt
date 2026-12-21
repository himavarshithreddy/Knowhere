package app.knowhere.space.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import app.knowhere.space.KnowhereApp
import app.knowhere.space.MainActivity
import app.knowhere.space.R
import app.knowhere.space.data.remote.DashboardResponseDto
import app.knowhere.space.notifications.ReminderWorker
import app.knowhere.space.ui.components.resourceDisplayTitle
import org.json.JSONArray
import org.json.JSONObject

class RandomResourceWidget : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId)
        }
    }

    companion object {
        private const val PREFS_NAME = "knowhere_widget_cache"
        private const val KEY_ITEMS = "items_json"
        private const val KEY_ROTATION_IDX = "rotation_idx"

        fun cacheRecommendations(context: Context, dashboard: DashboardResponseDto) {
            val array = JSONArray()
            val seen = mutableSetOf<String>()

            dashboard.transmissions.forEach { t ->
                val r = t.resource
                if (!r.locked && r.deletedAt == null && !r.archived && seen.add(r.id)) {
                    array.put(
                        JSONObject()
                            .put("id", r.id)
                            .put("title", resourceDisplayTitle(r))
                            .put("subtitle", t.reason.ifBlank { r.description.ifBlank { r.type.uppercase() } })
                    )
                }
            }
            dashboard.activeMissions.forEach { r ->
                if (!r.locked && r.deletedAt == null && !r.archived && seen.add(r.id)) {
                    array.put(
                        JSONObject()
                            .put("id", r.id)
                            .put("title", resourceDisplayTitle(r))
                            .put("subtitle", "Active mission · keep momentum")
                    )
                }
            }
            dashboard.opportunities.forEach { r ->
                if (!r.locked && r.deletedAt == null && !r.archived && seen.add(r.id)) {
                    array.put(
                        JSONObject()
                            .put("id", r.id)
                            .put("title", resourceDisplayTitle(r))
                            .put("subtitle", "Opportunity worth revisiting")
                    )
                }
            }

            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_ITEMS, array.toString())
                .apply()
        }

        fun refreshAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, RandomResourceWidget::class.java))
            for (id in ids) {
                updateWidget(context, manager, id)
            }
        }

        fun updateWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val views = RemoteViews(context.packageName, R.layout.widget_random_resource)
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val cachedJson = prefs.getString(KEY_ITEMS, null)
            var pickedId: String? = null

            if (!cachedJson.isNullOrBlank()) {
                runCatching {
                    val arr = JSONArray(cachedJson)
                    if (arr.length() > 0) {
                        val idx = prefs.getInt(KEY_ROTATION_IDX, 0) % arr.length()
                        prefs.edit().putInt(KEY_ROTATION_IDX, (idx + 1) % arr.length()).apply()
                        val item = arr.getJSONObject(idx)
                        pickedId = item.optString("id").takeIf { it.isNotBlank() }
                        views.setTextViewText(R.id.widget_title, item.optString("title", "Knowhere"))
                        views.setTextViewText(R.id.widget_subtitle, item.optString("subtitle", "Tap to revisit"))
                    }
                }
            }

            if (pickedId == null) {
                val resources = KnowhereApp.instance.offlineDatabase.getResources()
                    .filter { it.deletedAt == null && !it.archived && !it.locked }
                val picked = resources.randomOrNull()
                if (picked != null) {
                    pickedId = picked.id
                    views.setTextViewText(R.id.widget_title, resourceDisplayTitle(picked))
                    views.setTextViewText(
                        R.id.widget_subtitle,
                        picked.description.ifBlank { picked.type.uppercase() }
                    )
                } else {
                    views.setTextViewText(R.id.widget_title, "Knowhere")
                    views.setTextViewText(R.id.widget_subtitle, "Tap to open your discoveries")
                }
            }

            val intent = Intent(context, MainActivity::class.java).apply {
                `package` = context.packageName
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                pickedId?.let { putExtra(ReminderWorker.EXTRA_RESOURCE_ID, it) }
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                appWidgetId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
