# Coffee shop demo data

The opt-in seed reads `web/src/lib/coffee/demo-seed-data.ts` and writes `shops/demo` (named `Coffee Shop`) and its `flavors` subcollection. Array positions become zero-based `sortOrder` values. Re-running it resets the seeded flavor properties to their original mock values, updates the same document IDs, and retains each existing `createdAt`. It writes no unrelated documents.

From the repository root, install dependencies with `npm ci` if needed. Start the existing VS Code **Run Firestore Emulator** task (or **Run All (Emulator + API + Web)**). The task starts the emulator on `127.0.0.1:8081` with project `kd-portfolio-prod`. Once it is ready, run:

```bash
npm run seed:coffee
```

This npm wrapper is currently Windows-specific. For compatible shells, the underlying command is an alternative:

PowerShell:

```powershell
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8081'
$env:GOOGLE_CLOUD_PROJECT = 'kd-portfolio-prod'
node scripts/seed-coffee-demo.mjs
```

Git Bash:

```bash
FIRESTORE_EMULATOR_HOST=127.0.0.1:8081 GOOGLE_CLOUD_PROJECT=kd-portfolio-prod \
node scripts/seed-coffee-demo.mjs
```

The script also supports `portfolio-dev` when using the Docker Compose local environment. It requires an explicit loopback Firestore emulator host and one of these two project IDs; invalid settings fail before any network request. Emulator requests use `Authorization: Bearer owner` because the Firestore rules deny client access to shops. The script uses no production credentials, never falls back to production Firestore, and does not run at API startup or deployment.

The Spring Boot API keeps successful public menus in memory for 60 seconds by default and missing-shop results for 15 seconds. Refreshing the page fetches through the public proxy, but direct Firestore edits may remain invisible until the API cache expires. Restarting the local API clears its cache. The frontend and Next.js proxy use `no-store`; cache expiration and invalidation are separate for each API instance.
