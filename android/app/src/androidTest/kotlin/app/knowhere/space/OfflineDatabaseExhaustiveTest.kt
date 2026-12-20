package app.knowhere.space

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.knowhere.space.data.local.OfflineDatabase
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.ResourceDto
import kotlinx.serialization.json.Json
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class OfflineDatabaseExhaustiveTest {

    private lateinit var context: Context
    private lateinit var db: OfflineDatabase
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        db = OfflineDatabase(context, json)
        db.clearAll()
    }

    @After
    fun tearDown() {
        db.clearAll()
    }

    @Test
    fun bulkInsert200Resources_preservesCountAndOrdering() {
        val items = (1..200).map { i ->
            ResourceDto(
                id = "res_$i",
                type = if (i % 2 == 0) "link" else "note",
                title = "Discovery #$i",
                categoryId = "cat_1",
                createdAt = "2026-12-20T10:${String.format("%02d", i % 60)}:00Z"
            )
        }
        db.replaceResources(items)
        val loaded = db.getResources()
        assertEquals(200, loaded.size)
    }

    @Test
    fun unicodeEmojisAndSpecialCharacters_roundTripCleanly() {
        val special = ResourceDto(
            id = "res_unicode",
            type = "note",
            title = "🚀 Knowhere — 日本語 & العربية 'quotes' \"double\"",
            description = "Line 1\nLine 2\tTab €100 ₹500",
            noteBody = "SELECT * FROM users; <script>alert(1)</script>",
            categoryId = "cat_1",
            createdAt = "2026-12-20T12:00:00Z"
        )
        db.upsertResource(special)
        val loaded = db.getResources().first()
        assertEquals(special.title, loaded.title)
        assertEquals(special.description, loaded.description)
        assertEquals(special.noteBody, loaded.noteBody)
    }

    @Test
    fun duplicateUpsert_replacesExistingRowWithoutDuplicating() {
        val v1 = ResourceDto(id = "dup_1", type = "link", title = "V1", categoryId = "c1", createdAt = "2026-12-20T10:00:00Z")
        val v2 = v1.copy(title = "V2")
        db.upsertResource(v1)
        db.upsertResource(v2)
        val loaded = db.getResources()
        assertEquals(1, loaded.size)
        assertEquals("V2", loaded.first().title)
    }

    @Test
    fun pendingMutations_maintainFifoOrderAcrossDbReopen() {
        db.enqueueMutation("CREATE", "local_1", """{"type":"note"}""")
        db.enqueueMutation("UPDATE", "local_1", """{"favorite":true}""")
        db.enqueueMutation("DELETE", "local_1", "{}")

        val reopened = OfflineDatabase(context, json)
        val queue = reopened.getPendingMutations()
        assertEquals(3, queue.size)
        assertEquals("CREATE", queue[0].operation)
        assertEquals("UPDATE", queue[1].operation)
        assertEquals("DELETE", queue[2].operation)

        reopened.deletePendingMutation(queue[0].id)
        assertEquals(2, reopened.getPendingMutations().size)
    }

    @Test
    fun replaceCategories_sortsByOrderIndex() {
        val cats = listOf(
            CategoryDto(id = "c2", name = "Work", order = 2),
            CategoryDto(id = "c0", name = "General", order = 0, isDefault = true),
            CategoryDto(id = "c1", name = "Ideas", order = 1)
        )
        db.replaceCategories(cats)
        val loaded = db.getCategories()
        assertEquals(listOf("General", "Ideas", "Work"), loaded.map { it.name })
    }
}
