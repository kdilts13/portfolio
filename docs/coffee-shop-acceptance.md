# Coffee shop employee management acceptance

Reviewed 18 December 2026 on `experiment/coffee-shop-employee-management`, application revision `e113457`. All application code was left unchanged.

## Executive summary

**Hold shared-device rollout.** The management tab retained the first employee's private draft after sign-out and after a second employee signed in. In the reverse direction, signing in from the documented second tab did not unlock the original management page. Backend authorization, revocation enforcement, persistence, concurrent changes and immediate public menu updates passed against the local services. Keyboard focus was lost when dismissing the editor. A simulated successful response with the right ID but the wrong name also produced a false confirmation.

## Execution

| Check | Result |
| --- | --- |
| `npm.cmd run check:all` | Pass. Maven 53 tests, zero skipped, packaging successful. Jest 65 tests across 10 suites. Next production compilation, type checking and static generation passed. |
| `npx.cmd tsc -p e2e` | Pass. The E2E files are independent of Next and Jest. |
| `npm.cmd run check:e2e` | Two consecutive runs of the final suite each took about 1.7 minutes. Both returned exit code 1 with the same 15 passes and 6 failures out of 21. No tests skipped. |
| Browser | Playwright Test 1.66.1, isolated headless Chromium 161.0.8219.4. One worker, no retries or expected failures. |

All expected services were already running. The worker verified Next PID 44616 and Spring PID 40672, the live proxy connection, the API's local profile and both emulator host settings, the Firebase hub and the browser's intercepted login destination. No demo seeding, production access, deployments, service restarts or package installation were needed. The [runbook](e2e.md) describes prerequisites, safety checks and commands.

Development diagnostics exposed a Turbopack HMR hash mismatch loop. The test contexts filter development reload commands to keep authenticated tabs alive. The tests still reload pages explicitly and use real application requests except for the specified network faults. The Maven wrapper could not start in the restricted sandbox. The unchanged check passed with permitted local tooling access. The JVM reported Mockito/Byte Buddy dynamic-agent warnings. The Spring test logs include expected denial, orphan-category and simulated repository error cases. Playwright workers inherited both NO_COLOR and FORCE_COLOR, causing a console formatting warning.

## Scenario results

Each row groups assertions with the same outcome. The execution totals count Playwright tests, including one focus test per viewport.

| Section | Status | Observed behavior |
| --- | --- | --- |
| A. Customer | Pass | Anonymous shop name and both categories, navigation in both directions, available rows, unavailable Mocha with stock label, hidden Mint excluded, sugar-free presence and absence, missing shop 404 and message. |
| B. Access | Pass | Signed-out staff page requests login. Direct Spring GET, PATCH and PUT returned 401 without credentials and 403 for an approved preview user without membership and for an employee targeting a second populated shop. Rejected writes preserved all flavor documents. Unapproved editors with the exact grant loaded hidden rows and saved. |
| C. Editing | Pass | Partial mixed-case search, category filter, rename, move, change availability, hide and restore, remove and restore sugar-free, cancel with discard confirmation. Staff reloads and emulator reads confirmed saved data, preserved creation time and order, and changed update time. A new hidden flavor got a UUID, timestamps and the next order and could be published. |
| D. Cache | Pass | A separate anonymous context warmed the menu. Immediate reloads showed stock changes, hiding, restoration, rename, move, sugar-free changes and publication. Hidden rows remained editable. Each public refresh was bounded below the 60-second TTL. Single API instance only. |
| E. Revocation | Pass | Removing the editor map entry during a draft led to PATCH 403. No stored flavor changed. Staff rows and dialog disappeared. Restoring the grant and choosing Try again recovered the same unsaved text. Customer access after sign-out worked. |
| E. Sign-in | Fail | The login tab showed the employee signed in while the original staff tab kept asking them to sign in. |
| E. Sign-out and switch | Fail | The original editor still displayed the first employee's draft after sign-out and a different employee's login. |
| E. Return to first account | Blocked | The second employee never got a clean editor in the original tab. The return-to-first-account step could not run. Recovery after direct membership restoration was tested separately. |
| F. Interrupted save | Pass | An intercepted pre-commit PATCH failed without confirmation, retained input and left storage unchanged. A gated real retry disabled controls and received only one submission after a double click and Enter. |
| F. Lost response | Pass | The intercepted PUT reached Spring and returned 200 before its response was discarded. Firestore contained one addition. Retrying the same UUID left the full stored snapshot unchanged, including update time. |
| F. Invalid responses | Pass | Synthetic 200 responses with invalid JSON, invalid status or the wrong ID stayed unconfirmed. A subsequent real save worked. |
| F. Contradictory response | Fail | A simulated valid 200 for the right ID but the wrong submitted name closed the dialog and announced success. No live backend returned that response. |
| G. Concurrency | Pass | Two signed-in contexts opened the same flavor before either saved. Rename and stock edits survived both saves, reload and Firestore inspection. Concurrent creates added two different documents without changing existing records. |
| H. Validation | Pass | Browser blank-name blocking and 80-unit limit. Authenticated API rejection of empty, blank, long and control-character names, invalid or absent categories, invalid status, string/numeric booleans, null, unknown and protected fields, invalid PATCH and PUT IDs and incomplete PUT. Stored snapshots stayed unchanged. Cross-shop denial covered in B. |
| I. Layout | Pass | At 1280×800, 375×740 and 740×375, measured horizontal bounds, control and text overflow, long names and status labels, keyboard navigation, focus outlines, filtering and modal sizing passed. Landscape scrolling brought Save fully into view. |
| I. Keyboard return | Fail | At all three sizes, Escape and discard closed the editor but left focus on the document body. |
| Manual and platform coverage | Not tested | Real devices, touch, mobile keyboards, screen readers, zoom, other browser engines, headed mode and distributed caching. |

## Prioritized findings

### P1. Previous employee's draft remains on screen

1. Sign in as editor A, load management and open **Account** in the other tab.
2. In management open Vanilla and type **Private draft** without saving.
3. Sign out in the account tab. Return to management. Sign in as editor B in the account tab and check management again.

Expected the staff view to clear on sign-out and B to see only B's own drafts. The account tab confirmed both transitions. The staff tab kept A's open dialog and unsaved text. The test did not attempt a stale-session write. Backend authorization checks passed separately. Treat this as a shared-device confidentiality issue.

### P2. Documented sign-in flow leaves management signed out

1. Open a signed-out management page, choose **Sign in**, and sign in as an editor in the tab it opens.
2. Return to the original tab without reloading.

Expected the assigned menu to appear. The original sign-in prompt remained throughout the ten-second assertion window. Signing in before navigating to management worked. Investigate Firebase persistence and cross-tab notifications for both account findings. The cause is unconfirmed.

### P2. A contradictory 200 can drop an unsaved change

Run `npm.cmd run check:e2e -- --grep "same-ID"`. The test changes Vanilla to Bean, verifies the outgoing PATCH and returns a synthetic 200 with the same ID but the unchanged name Vanilla. Expected the editor to retain Bean and withhold confirmation. Instead the dialog closed and announced **Vanilla saved · Available**. The Firestore snapshot was unchanged. Check returned values against the submitted fields after normalization, allowing concurrent changes to other fields. This is a client resilience finding under fault injection.

### P2. Dismissing the editor loses keyboard position

Tab from the category filter to Vanilla, press Enter, use the right arrow to change availability, focus Save, press Escape and accept discard. Expected focus back on Vanilla. The dialog closed and the active element was BODY on all three viewports. Verify focus restoration after cancel and successful saves when addressing this.

## Evidence and cleanup

Use `npm.cmd run check:e2e:report` to inspect the latest [local HTML report](../playwright-report/index.html), including the account screenshots and focus attachments. Failure directories under `test-results/` contain screenshots, error context and `trace.zip`. Representative portrait captures show the [customer menu](../test-results/coffee-layout-375x740-I-C--ca274-eyboard-scrolling-and-focus/customer.png), [employee menu](../test-results/coffee-layout-375x740-I-C--ca274-eyboard-scrolling-and-focus/employee.png) and [editor](../test-results/coffee-layout-375x740-I-C--ca274-eyboard-scrolling-and-focus/editor.png). The [landscape editor](../test-results/coffee-layout-740x375-I-C--7262c-eyboard-scrolling-and-focus/editor.png) requires vertical scrolling. The Next development badge partially overlays the Seasonal heading in the portrait capture. This overlay is specific to the development server.

Artifacts are local and ignored by Git. Links resolve after the corresponding run. Each test's teardown verified absence of its disposable Auth accounts, user and shop documents and flavor subcollection contents, including after assertion failures. No cleanup failures were reported. Spring may retain cache entries for unique test IDs until normal expiration.

## Reproduction and follow-up

After starting the [required services](e2e.md), use these commands in the repository root. A nonzero suite exit is expected while the defects reproduce.

```powershell
npm.cmd run check:all
npx.cmd tsc -p e2e
npm.cmd run check:e2e
npm.cmd run check:e2e:report
```

Use `npm.cmd run check:e2e:headed -- security.spec.ts` for the account flows. Recheck sign-in, sign-out and switching on shared physical devices, test touch scrolling with the keyboard raised and inspect focus with assistive technology. After the account issue is resolved, verify original-account recovery after switching and add coverage of session expiry during a pending save. Consider a supported local-only readiness signal for the API to simplify the Windows diagnostic check.

## Changed files

- `package.json`, `.gitignore` and `playwright.config.ts` add separate commands, private artifact exclusions, Chromium defaults, traces and reporting.
- `e2e/tsconfig.json`, `local.ts`, `verify-api.ps1`, `emulators.ts` and `fixtures.ts` provide independent typing, preflight, local network restrictions, disposable accounts and records and isolated pages.
- `e2e/coffee/coffee.ts` defines menu fixtures and UI helpers. The menu, edits, layout, retry and security spec files cover A through I.
- `docs/e2e.md` and this report document setup, reproduction, evidence and remaining work. No feature implementation, authorization, CI, deployment or dependency changes.
