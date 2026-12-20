package app.knowhere.space.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import app.knowhere.space.KnowhereApp
import app.knowhere.space.MainActivity
import app.knowhere.space.R
import app.knowhere.space.notifications.ReminderWorker
import app.knowhere.space.ui.components.resourceDisplayTitle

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
        fun updateWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val views = RemoteViews(context.packageName, R.layout.widget_random_resource)
            val resources = KnowhereApp.instance.offlineDatabase.getResources()
                .filter { it.deletedAt == null && !it.archived && !it.locked }

            val picked = resources.randomOrNull()
            if (picked != null) {
                views.setTextViewText(R.id.widget_title, resourceDisplayTitle(picked))
                views.setTextViewText(
                    R.id.widget_subtitle,
                    picked.description.ifBlank { picked.type.uppercase() }
                )
            } else {
                views.setTextViewText(R.id.widget_title, "Knowhere")
                views.setTextViewText(R.id.widget_subtitle, "Tap to open your discoveries")
            }

            val intent = Intent(context, MainActivity::class.java).apply {
                `package` = context.packageName
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                if (picked != null) {
                    putExtra(ReminderWorker.EXTRA_RESOURCE_ID, picked.id)
                }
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
