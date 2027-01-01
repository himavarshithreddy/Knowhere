package app.knowhere.space.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Archive
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.RestoreFromTrash
import androidx.compose.material.icons.rounded.Unarchive
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.knowhere.space.BuildConfig
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.ui.theme.LocalKnowhereColors
import coil3.compose.AsyncImage

fun resolvePreviewUrl(resource: ResourceDto): String? {
    val candidate = when {
        resource.type == "image" && !resource.downloadUrl.isNullOrBlank() -> resource.downloadUrl
        !resource.metadata?.imageUrl.isNullOrBlank() -> resource.metadata?.imageUrl
        else -> null
    } ?: return null

    return if (candidate.startsWith("/")) {
        BuildConfig.API_BASE_URL.trimEnd('/') + candidate
    } else {
        candidate
    }
}

fun resourceDisplayTitle(resource: ResourceDto): String {
    return resource.title.ifBlank {
        resource.metadata?.title?.takeIf { it.isNotBlank() }
            ?: resource.fileName?.takeIf { it.isNotBlank() }
            ?: resource.noteBody?.trim()?.lineSequence()?.firstOrNull { it.isNotBlank() }?.take(60)
            ?: resource.url?.takeIf { it.isNotBlank() }
            ?: "Untitled ${resource.type}"
    }
}

@Composable
fun ResourceCard(
    resource: ResourceDto,
    category: CategoryDto?,
    viewMode: String,
    isTrashMode: Boolean,
    onOpen: () -> Unit,
    onFavorite: () -> Unit,
    onArchive: () -> Unit,
    onTrashOrRestore: () -> Unit,
    onPermanentDelete: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalKnowhereColors.current
    val previewUrl = resolvePreviewUrl(resource)
    val title = resourceDisplayTitle(resource)
    val rawSubtitle = resource.description.ifBlank {
        resource.metadata?.description ?: resource.aiDescription ?: resource.noteBody.orEmpty()
    }.trim()
    val subtitle = if (rawSubtitle.equals(title.trim(), ignoreCase = true)) "" else rawSubtitle
    val thumbnailExcerpt = when {
        resource.type == "note" -> {
            val body = resource.noteBody.orEmpty().trim()
            if (body.isNotBlank() && !body.equals(title.trim(), ignoreCase = true) && !body.equals(subtitle, ignoreCase = true)) body
            else ""
        }
        else -> {
            val extra = resource.aiDescription.orEmpty().trim()
            if (extra.isNotBlank() && !extra.equals(title.trim(), ignoreCase = true) && !extra.equals(subtitle, ignoreCase = true)) extra
            else ""
        }
    }

    Card(
        modifier = modifier
            .fillMaxWidth()
            .clickable(onClick = onOpen),
        colors = CardDefaults.cardColors(containerColor = colors.surface),
        border = BorderStroke(1.dp, colors.line),
        shape = RoundedCornerShape(14.dp)
    ) {
        if (viewMode == "list") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                ResourceThumbnail(
                    resource = resource,
                    previewUrl = previewUrl,
                    excerpt = thumbnailExcerpt,
                    modifier = Modifier
                        .size(72.dp)
                        .clip(RoundedCornerShape(10.dp))
                )
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = if (resource.locked) "Locked discovery" else title,
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.text,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (subtitle.isNotBlank() && !resource.locked) {
                        Text(
                            text = subtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        TypeBadge(type = resource.type)
                        category?.let {
                            Text(
                                text = it.name,
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.muted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
                ResourceQuickActions(
                    resource = resource,
                    isTrashMode = isTrashMode,
                    onFavorite = onFavorite,
                    onArchive = onArchive,
                    onTrashOrRestore = onTrashOrRestore,
                    onPermanentDelete = onPermanentDelete
                )
            }
        } else {
            Column {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(if (viewMode == "detail") 176.dp else 124.dp)
                        .background(colors.surface2)
                ) {
                    ResourceThumbnail(
                        resource = resource,
                        previewUrl = previewUrl,
                        excerpt = thumbnailExcerpt,
                        modifier = Modifier
                            .matchParentSize()
                            .then(if (resource.locked) Modifier.blur(12.dp) else Modifier)
                    )
                    TypeBadge(
                        type = resource.type,
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(10.dp)
                    )
                    if (resource.locked) {
                        Surface(
                            color = colors.bg.copy(alpha = 0.85f),
                            border = BorderStroke(1.dp, colors.line),
                            shape = RoundedCornerShape(6.dp),
                            modifier = Modifier.align(Alignment.Center)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(Icons.Rounded.Lock, contentDescription = null, tint = colors.accent, modifier = Modifier.size(14.dp))
                                Text("Vault", style = MaterialTheme.typography.labelSmall, color = colors.text)
                            }
                        }
                    }
                }

                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = if (resource.locked) "Locked discovery" else title,
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.text,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (subtitle.isNotBlank() && !resource.locked) {
                        Text(
                            text = subtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.muted,
                            maxLines = if (viewMode == "detail") 3 else 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = category?.name ?: "",
                            style = MaterialTheme.typography.labelSmall,
                            color = colors.muted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        ResourceQuickActions(
                            resource = resource,
                            isTrashMode = isTrashMode,
                            compact = viewMode == "grid",
                            onFavorite = onFavorite,
                            onArchive = onArchive,
                            onTrashOrRestore = onTrashOrRestore,
                            onPermanentDelete = onPermanentDelete
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ResourceThumbnail(
    resource: ResourceDto,
    previewUrl: String?,
    excerpt: String = "",
    modifier: Modifier = Modifier
) {
    val colors = LocalKnowhereColors.current
    Box(
        modifier = modifier.background(colors.surface2),
        contentAlignment = Alignment.Center
    ) {
        if (previewUrl != null && !resource.locked) {
            AsyncImage(
                model = previewUrl,
                contentDescription = resource.title,
                contentScale = ContentScale.Crop,
                modifier = Modifier.matchParentSize()
            )
        } else if (!resource.locked && excerpt.isNotBlank()) {
            Text(
                text = excerpt,
                style = MaterialTheme.typography.bodySmall,
                color = colors.muted,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .padding(horizontal = 12.dp, vertical = 10.dp)
            )
        } else {
            val icon = when (resource.type) {
                "link" -> Icons.Rounded.Link
                "note" -> Icons.Rounded.Description
                "image" -> Icons.Rounded.Image
                "pdf" -> Icons.Rounded.PictureAsPdf
                else -> Icons.Rounded.Link
            }
            Icon(icon, contentDescription = null, tint = colors.muted, modifier = Modifier.size(28.dp))
        }
    }
}

@Composable
private fun TypeBadge(type: String, modifier: Modifier = Modifier) {
    val colors = LocalKnowhereColors.current
    val label = when (type) {
        "pdf" -> "PDF"
        else -> type.replaceFirstChar { it.uppercase() }
    }
    Surface(
        modifier = modifier,
        color = colors.bg.copy(alpha = 0.88f),
        shape = RoundedCornerShape(6.dp),
        border = BorderStroke(1.dp, colors.line)
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
            color = colors.accent,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
        )
    }
}

@Composable
private fun ResourceQuickActions(
    resource: ResourceDto,
    isTrashMode: Boolean,
    compact: Boolean = false,
    onFavorite: () -> Unit,
    onArchive: () -> Unit,
    onTrashOrRestore: () -> Unit,
    onPermanentDelete: () -> Unit
) {
    val colors = LocalKnowhereColors.current
    val btnSize = if (compact) 28.dp else 34.dp
    val iconSize = if (compact) 16.dp else 18.dp
    Row(verticalAlignment = Alignment.CenterVertically) {
        if (isTrashMode) {
            IconButton(onClick = onTrashOrRestore, modifier = Modifier.size(btnSize)) {
                Icon(Icons.Rounded.RestoreFromTrash, contentDescription = "Restore", tint = colors.success, modifier = Modifier.size(iconSize))
            }
            IconButton(onClick = onPermanentDelete, modifier = Modifier.size(btnSize)) {
                Icon(Icons.Outlined.Delete, contentDescription = "Delete forever", tint = colors.danger, modifier = Modifier.size(iconSize))
            }
        } else {
            IconButton(onClick = onFavorite, modifier = Modifier.size(btnSize)) {
                Icon(
                    imageVector = if (resource.favorite) Icons.Rounded.Favorite else Icons.Outlined.FavoriteBorder,
                    contentDescription = "Favorite",
                    tint = if (resource.favorite) colors.accent else colors.muted,
                    modifier = Modifier.size(iconSize)
                )
            }
            IconButton(onClick = onArchive, modifier = Modifier.size(btnSize)) {
                Icon(
                    imageVector = if (resource.archived) Icons.Rounded.Unarchive else Icons.Outlined.Archive,
                    contentDescription = "Archive",
                    tint = colors.muted,
                    modifier = Modifier.size(iconSize)
                )
            }
            IconButton(onClick = onTrashOrRestore, modifier = Modifier.size(btnSize)) {
                Icon(
                    imageVector = Icons.Outlined.Delete,
                    contentDescription = "Move to Trash",
                    tint = colors.muted,
                    modifier = Modifier.size(iconSize)
                )
            }
        }
    }
}
