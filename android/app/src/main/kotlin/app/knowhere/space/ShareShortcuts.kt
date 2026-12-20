package app.knowhere.space

import android.content.Context
import android.content.Intent
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import app.knowhere.space.data.remote.CategoryDto

/**
 * Publishes Direct Share shortcuts so Knowhere ("Quick Save" and top clusters)
 * appears in the top Direct Share row of the Android system Sharesheet.
 */
object ShareShortcuts {

    private const val SHARE_CATEGORY = "app.knowhere.space.category.SHARE_TARGET"
    private const val QUICK_SAVE_ID = "quick_save"
    const val CLUSTER_PREFIX = "cluster_"

    fun sync(context: Context, categories: List<CategoryDto>) {
        runCatching {
            val maxCount = ShortcutManagerCompat.getMaxShortcutCountPerActivity(context).coerceAtLeast(1)
            val icon = IconCompat.createWithResource(context, R.mipmap.ic_launcher)

            val shortcuts = mutableListOf<ShortcutInfoCompat>()

            shortcuts += ShortcutInfoCompat.Builder(context, QUICK_SAVE_ID)
                .setShortLabel("Quick Save")
                .setLongLabel("Quick Save to Knowhere")
                .setIcon(icon)
                .setLongLived(true)
                .setRank(0)
                .setCategories(setOf(SHARE_CATEGORY))
                .setIntent(
                    Intent(context, ShareOverlayActivity::class.java)
                        .setAction(Intent.ACTION_SEND)
                )
                .build()

            categories
                .filter { !it.isDefault }
                .take((maxCount - 1).coerceIn(0, 3))
                .forEachIndexed { idx, cat ->
                    shortcuts += ShortcutInfoCompat.Builder(context, "$CLUSTER_PREFIX${cat.id}")
                        .setShortLabel("Save to ${cat.name}")
                        .setLongLabel("Save to ${cat.name} in Knowhere")
                        .setIcon(icon)
                        .setLongLived(true)
                        .setRank(idx + 1)
                        .setCategories(setOf(SHARE_CATEGORY))
                        .setIntent(
                            Intent(context, ShareOverlayActivity::class.java)
                                .setAction(Intent.ACTION_SEND)
                        )
                        .build()
                }

            ShortcutManagerCompat.setDynamicShortcuts(context, shortcuts)
        }
    }
}
