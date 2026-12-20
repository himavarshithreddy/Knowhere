package app.knowhere.space.data.local

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import app.knowhere.space.data.remote.CategoryDto
import app.knowhere.space.data.remote.ResourceDto
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

data class PendingMutation(
    val id: Long,
    val operation: String, // CREATE, UPDATE, DELETE
    val resourceId: String,
    val payloadJson: String,
    val createdAt: Long
)

class OfflineDatabase(
    context: Context,
    private val json: Json
) : SQLiteOpenHelper(context, "knowhere_offline.db", null, 1) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS categories (
                id TEXT PRIMARY KEY,
                order_idx INTEGER NOT NULL,
                json TEXT NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS resources (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                json TEXT NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS pending_mutations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                operation TEXT NOT NULL,
                resource_id TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                created_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        db.execSQL("DROP TABLE IF EXISTS categories")
        db.execSQL("DROP TABLE IF EXISTS resources")
        db.execSQL("DROP TABLE IF EXISTS pending_mutations")
        onCreate(db)
    }

    @Synchronized
    fun replaceCategories(categories: List<CategoryDto>) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            db.delete("categories", null, null)
            for (cat in categories) {
                val cv = ContentValues().apply {
                    put("id", cat.id)
                    put("order_idx", cat.order)
                    put("json", json.encodeToString(cat))
                }
                db.insertWithOnConflict("categories", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    @Synchronized
    fun getCategories(): List<CategoryDto> {
        val list = mutableListOf<CategoryDto>()
        readableDatabase.rawQuery("SELECT json FROM categories ORDER BY order_idx ASC", null).use { c ->
            while (c.moveToNext()) {
                runCatching { json.decodeFromString<CategoryDto>(c.getString(0)) }
                    .onSuccess { list.add(it) }
            }
        }
        return list
    }

    @Synchronized
    fun replaceResources(resources: List<ResourceDto>) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            db.delete("resources", null, null)
            for (res in resources) {
                val cv = ContentValues().apply {
                    put("id", res.id)
                    put("created_at", res.createdAt)
                    put("json", json.encodeToString(res))
                }
                db.insertWithOnConflict("resources", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    @Synchronized
    fun upsertResource(resource: ResourceDto) {
        val cv = ContentValues().apply {
            put("id", resource.id)
            put("created_at", resource.createdAt)
            put("json", json.encodeToString(resource))
        }
        writableDatabase.insertWithOnConflict("resources", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    @Synchronized
    fun getResources(): List<ResourceDto> {
        val list = mutableListOf<ResourceDto>()
        readableDatabase.rawQuery("SELECT json FROM resources ORDER BY created_at DESC", null).use { c ->
            while (c.moveToNext()) {
                runCatching { json.decodeFromString<ResourceDto>(c.getString(0)) }
                    .onSuccess { list.add(it) }
            }
        }
        return list
    }

    @Synchronized
    fun enqueueMutation(operation: String, resourceId: String, payloadJson: String) {
        val cv = ContentValues().apply {
            put("operation", operation)
            put("resource_id", resourceId)
            put("payload_json", payloadJson)
            put("created_at", System.currentTimeMillis())
        }
        writableDatabase.insert("pending_mutations", null, cv)
    }

    @Synchronized
    fun getPendingMutations(): List<PendingMutation> {
        val list = mutableListOf<PendingMutation>()
        readableDatabase.rawQuery(
            "SELECT id, operation, resource_id, payload_json, created_at FROM pending_mutations ORDER BY id ASC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                list.add(
                    PendingMutation(
                        id = c.getLong(0),
                        operation = c.getString(1),
                        resourceId = c.getString(2),
                        payloadJson = c.getString(3),
                        createdAt = c.getLong(4)
                    )
                )
            }
        }
        return list
    }

    @Synchronized
    fun deletePendingMutation(id: Long) {
        writableDatabase.delete("pending_mutations", "id = ?", arrayOf(id.toString()))
    }

    @Synchronized
    fun clearAll() {
        val db = writableDatabase
        db.delete("categories", null, null)
        db.delete("resources", null, null)
        db.delete("pending_mutations", null, null)
    }
}
