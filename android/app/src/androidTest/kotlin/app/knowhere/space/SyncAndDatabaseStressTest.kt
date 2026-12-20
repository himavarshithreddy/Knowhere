package app.knowhere.space

import android.content.Context
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.work.ListenableWorker
import androidx.work.testing.TestListenableWorkerBuilder
import app.knowhere.space.data.local.OfflineDatabase
import app.knowhere.space.data.remote.ResourceDto
import app.knowhere.space.worker.SyncWorker
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.system.measureTimeMillis

@RunWith(AndroidJUnit4::class)
class SyncAndDatabaseStressTest {

    private lateinit var context: Context
    private lateinit var db: OfflineDatabase
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        db = KnowhereApp.instance.offlineDatabase
        db.clearAll()
    }

    @After
    fun tearDown() {
        db.clearAll()
    }

    @Test
    fun stress_100_500_1000_records_insertAndReadWithinBudget() {
        for (count in listOf(100, 500, 1000)) {
            db.clearAll()
            val items = (1..count).map { i ->
                ResourceDto(
                    id = "stress_${count}_$i",
                    type = if (i % 2 == 0) "link" else "note",
                    title = "Stress Record #$i",
                    categoryId = "c1",
                    createdAt = "2026-12-20T${String.format("%02d:%02d:%02d", (i / 3600) % 24, (i / 60) % 60, i % 60)}Z"
                )
            }
            val insertMs = measureTimeMillis { db.replaceResources(items) }
            var loadedCount = 0
            val readMs = measureTimeMillis { loadedCount = db.getResources().size }
            Log.i("KnowhereStress", "count=$count insertMs=$insertMs readMs=$readMs")
            assertEquals(count, loadedCount)
            assertTrue("Insert of $count records took too long: ${insertMs}ms", insertMs < 5000)
            assertTrue("Read of $count records took too long: ${readMs}ms", readMs < 3000)
        }
    }

    @Test
    fun stress_concurrentReadsAndWrites_noCorruptionOrMissingRows() {
        val writerThreads = 4
        val perThread = 25
        val latch = CountDownLatch(writerThreads + 2)
        val errors = mutableListOf<Throwable>()

        repeat(writerThreads) { t ->
            Thread {
                try {
                    repeat(perThread) { i ->
                        db.upsertResource(
                            ResourceDto(
                                id = "conc_${t}_$i",
                                type = "note",
                                title = "Concurrent $t-$i",
                                categoryId = "c1",
                                createdAt = "2026-12-20T12:00:${String.format("%02d", i % 60)}Z"
                            )
                        )
                    }
                } catch (e: Throwable) {
                    synchronized(errors) { errors.add(e) }
                } finally {
                    latch.countDown()
                }
            }.start()
        }

        repeat(2) {
            Thread {
                try {
                    repeat(10) { db.getResources() }
                } catch (e: Throwable) {
                    synchronized(errors) { errors.add(e) }
                } finally {
                    latch.countDown()
                }
            }.start()
        }

        assertTrue(latch.await(15, TimeUnit.SECONDS))
        assertTrue("Concurrent DB errors: $errors", errors.isEmpty())
        assertEquals(writerThreads * perThread, db.getResources().size)
    }

    @Test
    fun stress_500_pendingMutations_fifoOrderPreserved() {
        val enqueueMs = measureTimeMillis {
            repeat(500) { i ->
                db.enqueueMutation("UPDATE", "local_$i", """{"viewCount":$i}""")
            }
        }
        val queue = db.getPendingMutations()
        Log.i("KnowhereStress", "500 mutations enqueueMs=$enqueueMs")
        assertEquals(500, queue.size)
        assertEquals("local_0", queue.first().resourceId)
        assertEquals("local_499", queue.last().resourceId)
    }

    @Test
    fun syncWorker_partialQueueAndUnauthenticatedCreate_returnsRetryWithoutDroppingMutation() = runBlocking {
        db.enqueueMutation("UPDATE", "local_skip_1", """{"favorite":true}""")
        db.enqueueMutation("DELETE", "local_skip_2", "{}")
        db.enqueueMutation(
            "CREATE",
            "local_keep_1",
            """{"type":"note","title":"Offline Note","categoryId":"c1","noteBody":"Keep me"}"""
        )

        val worker = TestListenableWorkerBuilder<SyncWorker>(context).build()
        val result = worker.doWork()

        // Unauthenticated CREATE against live server returns 401 -> Result.retry()
        assertEquals(ListenableWorker.Result.retry(), result)
        val remaining = db.getPendingMutations()
        assertEquals(1, remaining.size)
        assertEquals("local_keep_1", remaining.first().resourceId)
    }
}
