# Coffee shop demo data

The opt-in seed reads `web/src/app/coffee/demo/menu/data.ts` and writes `shops/demo` and its `flavors` subcollection. Array positions become zero-based `sortOrder` values. Re-running it updates the same document IDs, retaining each existing `createdAt`. It writes no other documents. The script requires the local Firestore emulator on a loopback address and the `portfolio-dev` project ID.

From the repository root, install dependencies with `npm ci` if needed, start the emulator with `firebase emulators:start` (or `docker compose up emulators`), then run:

```powershell
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:8081'
$env:GOOGLE_CLOUD_PROJECT = 'portfolio-dev'
node scripts/seed-coffee-demo.mjs
```

The script is never run at API startup or deployment. It fails before writing if either environment setting is absent or points outside the expected local emulator configuration.
