# Canary channel — how the new identity reaches testers before production

Status: **prepared, not yet run** (needs the `FIREBASE_SERVICE_ACCOUNT` secret and a first CI run; owner action).

1. Run the **canary** workflow (Actions ▸ canary ▸ Run workflow). It re-runs lint, typecheck, unit tests, all `check:*` guards, build, `check:dist` and `check:size`, then deploys `dist/` to the Firebase Hosting preview channel `canary` of site `sastrala-lumen` (expires after 14 days; re-run to refresh). The preview URL is printed in the job log.
2. Send the URL to the opt-in testers. Preferences and projects live in each tester's own browser (client-only app), so a canary never touches production data. The service worker of the canary origin is separate from production's.
3. Feedback: GitHub issues (the in-app "Copy diagnostics" text, REQ-FTR-008, arrives in P3). Triage S1/S2 before cutover.
4. Cutover to production happens only when: golden, axe, screenshot, offline and size gates are green on the release commit; the Indonesian strings are reviewed (Q-16, A-16); and no S1/S2 from the canary is open.
5. Rollback: the previous-build URL of the last two releases (SDD environments) — re-deploy the earlier tag with the same workflow.

Not covered here: the Trusted Types report-only header for canary HTML (Security §11), which needs a header change in `firebase.json` limited to HTML responses.
