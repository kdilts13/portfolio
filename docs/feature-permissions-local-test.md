# Feature permission local integration test

These resources are temporary. Use only the local Firebase emulators. The project ID is `kd-portfolio-prod` in `.firebaserc` and `web/.env.local`, but the procedure below routes Authentication to `127.0.0.1:9099` and Firestore to `127.0.0.1:8081`. Verify those hosts before signing in or editing data. Do not use production accounts or data.

## Start the application

In VS Code, run **Tasks: Run Task → Run All (Emulator + API + Web)** from `.vscode/tasks.json`. It starts:

- Firebase Authentication emulator on `127.0.0.1:9099`, Firestore on `127.0.0.1:8081`, and Emulator UI on `http://127.0.0.1:4000`. It imports `./.firebase/data` and exports there on exit.
- Spring Boot API on `http://localhost:8080` with `SPRING_PROFILES_ACTIVE=local`, `FIRESTORE_EMULATOR_HOST=127.0.0.1:8081`, `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, and `GOOGLE_CLOUD_PROJECT=kd-portfolio-prod`.
- Next.js development server on `http://localhost:3000`. Its `API_BASE` is `http://localhost:8080`.

Wait until all three processes report ready. The temporary backend endpoint is registered only under the `local` profile. The temporary frontend route returns 404 in a production build.

If the VS Code task cannot launch Maven, use the cached Maven distribution or repair the wrapper in your local environment, preserving the same API environment variables. The wrapper currently fails before Maven starts in this workspace's execution environment.

## Create local accounts and assign permissions

1. Open `http://localhost:3000/login`. Create two test accounts through the existing email signup flow using test-only credentials. Call them User A and User B. The Authentication emulator UI at `http://127.0.0.1:4000/auth` shows their UIDs.
2. Sign in as each account once and navigate to `http://localhost:3000/coffee-preview-test`. The initial `/app-api/me` request creates `users/{uid}` in the Firestore emulator if needed.
3. Open the Firestore tab at `http://127.0.0.1:4000/firestore`. Find `users/{uid}` for User A. Edit `permissions` as an array of strings containing exactly `coffee-shop.preview`. Set `approved` independently as needed for the approval tests. Leave User B's `permissions` as `[]`.
4. Reload the test route or use **Refresh access** when it appears. The route is intentionally absent from navigation; enter its URL directly.

## Test the backend independently of the guard

An unauthenticated request can be checked with `curl.exe -i http://localhost:8080/api/coffee-preview-test` and should return HTTP 401.

To obtain a local emulator ID token in memory and call the API through the Next.js proxy, run this in PowerShell while the emulators and app are running. Enter only a test account created in the Authentication emulator. The token is neither printed nor written to a file.

```powershell
$testCredential = Get-Credential -Message 'Local Firebase emulator test account'
$loginBody = @{
  email = $testCredential.UserName
  password = $testCredential.GetNetworkCredential().Password
  returnSecureToken = $true
} | ConvertTo-Json
$localSession = Invoke-RestMethod -Method Post -ContentType 'application/json' -Body $loginBody -Uri 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local-test'
$requestHeaders = @{ Authorization = "Bearer $($localSession.idToken)" }
try {
  $result = Invoke-WebRequest -Uri 'http://localhost:3000/app-api/coffee-preview-test' -Headers $requestHeaders
  [pscustomobject]@{ Status = [int]$result.StatusCode; Body = $result.Content }
} catch {
  [pscustomobject]@{ Status = [int]$_.Exception.Response.StatusCode; Body = 'Request denied or failed' }
}
Remove-Variable testCredential, loginBody, localSession, requestHeaders -ErrorAction SilentlyContinue
```

Run it with User B to verify HTTP 403 even though the frontend guard blocks the page. Run it with User A to verify HTTP 200. The API reads Firestore permissions on every authenticated request; repeat with the same session token after changing the emulator document to verify assignment and revocation.

## Manual checklist

- [ ] Signed out: direct navigation to `/coffee-preview-test` shows sign-in and no protected content; direct API call returns 401.
- [ ] User B, no permission: route shows access denied; independent authenticated API call returns 403.
- [ ] User A, permission: route shows the test page; button returns HTTP 200 and the success message.
- [ ] Grant User B `coffee-shop.preview` in the Firestore emulator; click **Refresh access** on the denied page; content becomes visible and API returns 200 without signing out or restarting.
- [ ] Revoke an authorized user's permission; before refreshing the page, press **Check protected API** again and verify HTTP 403 on the next request. Reload the page and verify content is hidden. The authorized page intentionally has no refresh control.
- [ ] Set `approved: true` without permission and verify denial; set `approved: false` with permission and verify access.
- [ ] Sign out as User A and sign in as User B; verify no content or permission from User A remains.
- [ ] Stop only the local API, then reload the test route; verify access cannot be confirmed and protected content stays hidden. Restart the API and press **Try again**.
- [ ] Check public pages, navigation, login/logout, parks, and AI tools. Avoid paid AI requests; use existing local mechanisms where possible. Confirm the approval flag's existing behavior is unchanged.

## Cleanup after manual verification

Remove `web/src/app/coffee-preview-test/` (layout, page, and client), `web/__tests__/coffee-preview-test.test.tsx`, `api/src/main/java/com/kdilts/api/web/CoffeePreviewTestController.java`, the temporary matcher in `SecurityConfig.java`, and tests specific to that endpoint in `SecurityIntegrationTest.java` and `TemporaryEndpointProductionTest.java`. Keep `FeaturePermission`, Firestore parsing, `/api/me`, the auth context, and `RequirePermission`. When a real feature endpoint exists, retain a full filter-chain authorization test against that endpoint; otherwise use a test-only controller and security configuration fixture to preserve enforcement coverage without a production test endpoint. Remove this guide after the temporary resources are removed.
