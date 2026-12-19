# Local Playwright tests

Run these tests from the repository root on Windows. They use the existing web workspace's Playwright Test dependency, its bundled Chromium and fresh browser contexts. Jest and the Next build stay scoped to `web`. The root `check:all` script is unchanged.

## Setup

Use Node 24, npm, JDK 21 (including `jcmd` on PATH), Windows PowerShell and the Firebase CLI. On a new machine with those prerequisites, run the following in PowerShell.

```powershell
npm.cmd ci
npx.cmd playwright install chromium
```

Configure `web/.env.local` for the repository's Firebase web client with `NEXT_PUBLIC_FIREBASE_PROJECT_ID=kd-portfolio-prod` and `API_BASE=http://localhost:8080`. Keep personal credentials out of the test environment. Use the VS Code task **Run All (Emulator + API + Web)** or just the individual tasks for services that are missing. Run all processes as the same ordinary user. Leave the services running and avoid editing the app during the suite.

| Service | Required settings |
| --- | --- |
| Run Firestore Emulator | Firebase project `kd-portfolio-prod`, Auth `127.0.0.1:9099`, Firestore `127.0.0.1:8081`, hub `127.0.0.1:4400`, [UI](http://localhost:4000) |
| Run API | [Spring](http://localhost:8080/actuator/health), `SPRING_PROFILES_ACTIVE=local`, `GOOGLE_CLOUD_PROJECT=kd-portfolio-prod`, `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, `FIRESTORE_EMULATOR_HOST=127.0.0.1:8081` |
| Run Web | [Next development server](http://localhost:3000/login), started with `npm.cmd run dev` in `web`. The production build selects production Firebase. |

## Running and inspecting tests

```powershell
npm.cmd run check:e2e
npm.cmd run check:e2e:headed
npm.cmd run check:e2e -- security.spec.ts
npm.cmd run check:e2e -- --grep "warm menu"
npm.cmd run check:e2e:report
npx.cmd tsc -p e2e
npm.cmd run check:all
```

The report command serves the last HTML report from `playwright-report/`. Open a test to inspect its steps, attachments and any failure screenshot or trace. Layout tests save `customer.png`, `employee.png` and `editor.png` in the viewport's `test-results/coffee-layout-*/` directory. To open a failure trace separately, use `npx.cmd playwright show-trace "test-results/<test-directory>/trace.zip"`. Subsequent runs replace these folders. Keep them private. Traces can contain form values and disposable emulator tokens. The tests never use a persistent browser profile or write a reusable sign-in file.

## Local isolation

The project name is shared with production. Before creating data, the worker checks the Firebase CLI locator in the user's temporary directory against the running hub and checks emulator endpoints. On Windows it identifies the listener on 8080 and checks the Spring JVM's actual environment using a brief JDK Flight Recorder session. The script selects the five relevant variable names, refuses to join another recording, stops its own recording in a finally block and requests no exported file. This requires access to the local JVM, JDK 21 diagnostics and permission to run the PowerShell file. If verification fails, check task settings, same-user access, active recordings and port ownership. Do not disable preflight.

The worker checks the Next environment file, observes a localhost proxy connection to the API with a rejected probe, and intercepts an unsubmitted login to verify the live emulator URL. Fixture setup rechecks the listeners and hub. Direct requests use fixed loopback origins and reject redirects. The browser blocks service workers and external requests. It passes the Next development handshake and filters development-only reload/restart messages on the HMR socket to avoid Turbopack resetting open tabs. These tests do not cover hot reloading.

Each coffee test uses UUID shop IDs and creates only the accounts it needs. The baseline menu has two categories and five flavors. Editors have the exact shop-specific `editor` grant and no global approval. The nonmember is approved with `coffee-shop.preview`. Direct Firestore requests use the local emulator's owner header. Setup requires absent documents, and revocation updates only the test user's membership map. The suite never seeds or resets the demo. Fresh IDs isolate positive and negative Spring cache entries. Cache tests use the same API instance and check reloads before the default 60-second TTL.

Fixture teardown runs after assertions and setup failures, rechecks emulator identity, deletes the owned shop's flavors including new ones, deletes owned shop and user documents and removes the disposable Auth accounts. It checks for absence and reports cleanup errors. An abrupt process kill or an unavailable emulator can interrupt cleanup. In that case inspect the failed run's exact IDs in the emulator UI and remove only confirmed test records. Never clear the database.

## Adding coverage

Create `e2e/<feature>/*.spec.ts`. Import `test` and `expect` from `../fixtures` for the local browser guard. Request `sandbox` for verified emulator access and `newPage` for additional isolated users. Tabs created with `page.context().newPage()` share the same account. Keep feature-specific seeds and helpers in the feature folder, as in `coffee/coffee.ts`. Use accessible roles and labels, wait for visible results or the exact response, then check durable state. Keep request interception scoped to the failure being exercised. Type-check with `npx.cmd tsc -p e2e` because Playwright transpiles TypeScript independently.

See the [coffee acceptance report](coffee-shop-acceptance.md) for the reviewed run and open issues.
