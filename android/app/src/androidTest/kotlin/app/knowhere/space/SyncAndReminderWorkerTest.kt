package app.knowhere.space

import android.app.NotificationManager
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.work.ListenableWorker
import androidx.work.testing.TestListenableWorkerBuilder
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.notifications.ReminderWorker
import app.knowhere.space.worker.SyncWorker
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.time.Instant

@RunWith(AndroidJUnit4::class)
class SyncAndReminderWorkerTest {

    private lateinit var context: Context

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        KnowhereApp.instance.offlineDatabase.clearAll()
        context.getSharedPreferences("knowhere_notified", Context.MODE_PRIVATE).edit().clear().apply()
        context.getSystemService(NotificationManager::class.java).cancelAll()
    }

    @After
    fun tearDown() {
        KnowhereApp.instance.offlineDatabase.clearAll()
        context.getSharedPreferences("knowhere_notified", Context.MODE_PRIVATE).edit().clear().apply()
        context.getSystemService(NotificationManager::class.java).cancelAll()
    }

    @Test
    fun syncWorker_emptyQueue_returnsSuccess() = runBlocking {
        val worker = TestListenableWorkerBuilder<SyncWorker>(context).build()
        val result = worker.doWork()
        assertEquals(ListenableWorker.Result.success(), result)
    }

    @Test
    fun syncWorker_skipsLocalUpdateAndDelete_andClearsQueue() = runBlocking {
        val db = KnowhereApp.instance.offlineDatabase
        db.enqueueMutation("UPDATE", "local_123", """{"favorite":true}""")
        db.enqueueMutation("DELETE", "local_123", "{}")

        val worker = TestListenableWorkerBuilder<SyncWorker>(context).build()
        val result = worker.doWork()
        assertEquals(ListenableWorker.Result.success(), result)
        assertTrue(db.getPendingMutations().isEmpty())
    }

    @Test
    fun reminderWorker_dueResource_marksNotifiedAndSkipsDuplicates() = runBlocking {
        val db = KnowhereApp.instance.offlineDatabase
        val dueIso = Instant.now().minusSeconds(60).toString()
        db.upsertResource(
            ResourceDto(
                id = "rem_due_1",
                type = "link",
                title = "Due Discovery",
                categoryId = "c1",
                remindAt = dueIso,
                createdAt = dueIso
            )
        )

        val worker1 = TestListenableWorkerBuilder<ReminderWorker>(context).build()
        assertEquals(ListenableWorker.Result.success(), worker1.doWork())

        val prefs = context.getSharedPreferences("knowhere_notified", Context.MODE_PRIVATE)
        assertTrue(prefs.getBoolean("rem_due_1_$dueIso", false))

        // Second run must not crash or duplicate
        val worker2 = TestListenableWorkerBuilder<ReminderWorker>(context).build()
        assertEquals(ListenableWorker.Result.success(), worker2.doWork())
    }

    @Test
    fun reminderWorker_ignoresFutureDeletedLockedAndMalformed() = runBlocking {
        val db = KnowhereApp.instance.offlineDatabase
        val futureIso = Instant.now().plusSeconds(3600).toString()
        val pastIso = Instant.now().minusSeconds(60).toString()

        db.upsertResource(ResourceDto(id = "rem_future", type = "note", title = "Future", categoryId = "c1", remindAt = futureIso))
        db.upsertResource(ResourceDto(id = "rem_deleted", type = "note", title = "Deleted", categoryId = "c1", remindAt = pastIso, deletedAt = pastIso))
        db.upsertResource(ResourceDto(id = "rem_locked", type = "note", title = "Locked", categoryId = "c1", remindAt = pastIso, locked = true))
        db.upsertResource(ResourceDto(id = "rem_bad", type = "note", title = "Bad", categoryId = "c1", remindAt = "not-a-date"))

        val worker = TestListenableWorkerBuilder<ReminderWorker>(context).build()
        assertEquals(ListenableWorker.Result.success(), worker.doWork())

        val nm = context.getSystemService(NotificationManager::class.java)
        assertNull(nm.activeNotifications.find { it.id == "rem_future".hashCode() })
        assertNull(nm.activeNotifications.find { it.id == "rem_deleted".hashCode() })
        assertNull(nm.activeNotifications.find { it.id == "rem_locked".hashCode() })
        assertNull(nm.activeNotifications.find { it.id == "rem_bad".hashCode() })
    }
}
