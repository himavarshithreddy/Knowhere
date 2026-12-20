# Knowhere Native Android — QA & Testing Suite

This directory contains the complete Quality Assurance inventory, test strategy, test cases, defect log, traceability matrix, and final test report for the **Knowhere** native Android application (`app.knowhere.space`).

## Directory Structure
- `TEST_STRATEGY.md` — Scope, test levels, tools, pass/fail criteria, and defect severity definitions.
- `TEST_ENVIRONMENT.md` — Physical device, OS, SDK, backend host (`https://theknowhere.space/`), and build configuration.
- `TEST_CASES/` — Categorized test case matrices (`AUTHENTICATION_TESTS.md`, `SAVING_AND_OFFLINE_TESTS.md`, `SYNC_NOTIF_REMINDER_TESTS.md`, `SHARING_WIDGET_VAULT_TESTS.md`, `API_UI_LIFECYCLE_SECURITY_TESTS.md`).
- `evidence/` — Captured screenshots (`screenshots/`), ADB dumps/logcat (`logs/`), and test reports.
- `BUGS_AND_DEFECTS.md` — All defects discovered during QA, root causes, and fix status.
- `REGRESSION_TESTS.md` — Regression tests added for discovered defects.
- `FEATURE_COVERAGE_MATRIX.md` — End-to-end traceability from web/blueprint features → native code → test cases → status.
- `FINAL_TEST_REPORT.md` — Exact executed counts, coverage, findings, and production-readiness assessment.
