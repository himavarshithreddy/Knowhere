# Synchronization & Database Stress Test Report

Executed on physical **Samsung Galaxy S23 (`SM-S911B`)** via `SyncAndDatabaseStressTest` (`OK (4 tests)` in `2.127s`).

## 1. Measured SQLite & Queue Benchmarks (Real Device Logcat)
| Dataset Size | Operation | Measured Time | Acceptance Criteria | Result |
| :--- | :--- | :---: | :---: | :---: |
| **100 records** | Bulk `replaceResources` | `57 ms` | `< 5,000 ms` | **PASS** |
| **100 records** | `getResources()` | `63 ms` | `< 3,000 ms` | **PASS** |
| **500 records** | Bulk `replaceResources` | `129 ms` | `< 5,000 ms` | **PASS** |
| **500 records** | `getResources()` | `165 ms` | `< 3,000 ms` | **PASS** |
| **1,000 records** | Bulk `replaceResources` | `127 ms` | `< 5,000 ms` | **PASS** |
| **1,000 records** | `getResources()` | `155 ms` | `< 3,000 ms` | **PASS** |
| **500 mutations** | `enqueueMutation` FIFO | `860 ms` | `< 5,000 ms`, exact order | **PASS** |
| **4 writers + 2 readers** | Concurrent SQLite access | `< 15 s` | 0 exceptions, 100 rows | **PASS** |

## 2. Partial Sync Failure & Retry Verification
- `syncWorker_partialQueueAndUnauthenticatedCreate_returnsRetryWithoutDroppingMutation`:
  - Queued 2 `local_` mutations (`UPDATE`, `DELETE`) + 1 `CREATE` mutation.
  - `SyncWorker.doWork()` skipped & removed the 2 `local_` mutations, attempted `POST /api/resources` against `https://theknowhere.space`, received `401`, returned `ListenableWorker.Result.retry()`, and **preserved** `local_keep_1` in `pending_mutations` (zero data loss).
