# Employee menu management

## Initial Phase 3 plan

1. Reuse Firebase authentication, the authenticated Next proxy and the trusted user document. Derive shop-specific editor authorities separately from global preview access.
2. Add protected reads and transactional, validated flavor writes. Invalidate the affected public menu only after persistence. Test the real security chain and repository behavior.
3. Build a mobile editor alongside the public route with search, category browsing, one draft at a time, explicit saves and retry-safe creation.
4. Exercise the editor, local emulators and public cache. Review security, concurrency, usability and scope, refine and run the full repository checks.

## Start locally and grant demo access

Use the repository's VS Code **Run All (Emulator + API + Web)** task on the experimental branch. Restart any older API process so it includes the management endpoints. Use Next **development** mode for local Firebase testing. The web Firebase client selects emulators only outside production mode.

- Confirm Auth at `127.0.0.1:9099`, Firestore at `127.0.0.1:8081` and the emulator UI at [localhost:4000](http://localhost:4000).
- The API task sets `FIREBASE_AUTH_EMULATOR_HOST` and `FIRESTORE_EMULATOR_HOST` to those host and port pairs, `GOOGLE_CLOUD_PROJECT=kd-portfolio-prod` and `SPRING_PROFILES_ACTIVE=local`. Use the same project ID in the emulator and the web Firebase configuration. Both emulator host variables must be set before starting the API.
- Confirm `API_BASE=http://localhost:8080` in `web/.env.local`. Use `localhost` for the web URLs so the existing web host check accepts them.
- From the root, run `npm run seed:coffee` if the demo needs seeding. See [demo data](coffee-shop-data.md) for shell alternatives. Re-seeding resets the 20 seeded flavors, preserves their creation times and leaves additional flavors and memberships alone.

1. Open [Manage demo](http://localhost:3000/coffee/demo/manage). **Sign in** opens the existing login in a new tab. Use a local Auth emulator account with an email address. You can create one from **Need an account? Create one**. Keep the management tab open. Firebase shares sign-in across tabs on the same origin.
2. Return to the management tab. A user without membership gets an access message. The first authenticated API request initializes `users/{uid}`. Find the exact UID under Authentication in the emulator UI, then open the matching document under Firestore → users.
3. In that document add a **map** named `coffeeShops`. Inside it set the **string** field `demo` to `editor`. Keep any existing fields and other memberships. The relevant part of the document should look like this.

```json
{
  "coffeeShops": { "demo": "editor" }
}
```

4. Save in the emulator and choose **Try again** in the editor. To revoke access remove only the `demo` map entry. To test isolation, use another account without the entry, or visit `/coffee/another-shop/manage` with the demo account. Use **Account** to sign out on a shared device.

## Boundaries and data flow

The shop-specific staff route is `/coffee/{shopId}/manage`. It mounts the existing AuthProvider locally, outside portfolio navigation. The initial page contains no shop records. The client uses `apiFetch` and the authenticated `/app-api` proxy with `no-store`. The proxy keeps the Cloud Run service identity in Authorization and forwards the Firebase token in X-Firebase-Authorization. Spring Security authenticates `/api/**` and supplies its usual no-store headers. The [public menu](coffee-shop-public-api.md) stays at `/coffee/{shopId}/menu` with its separate anonymous GET proxy and unchanged QR address.

The Firebase filter reads `users/{verifiedUid}` on each authenticated request. Each exact `editor` map value adds a scoped Spring authority `COFFEE_EDITOR_{shopId}`. MenuManagementService checks the exact path shop before any menu lookup or mutation. Other map values, malformed memberships and absent fields grant nothing. The [global feature system](feature-permissions.md), including `coffee-shop.preview`, and the portfolio `approved` flag are independent. Neither is required or sufficient. The existing global permission guard cannot decide shop membership. The protected GET is the staff UI's access check. No memberships are added to `/api/me`.

Only a trusted administrator should provision membership. Existing Firestore rules deny client access to both user permissions and shop data. The map is the only new schema field. It reuses the current trusted read and suits users assigned to a small number of shops. A future owner role could map to editor and administrative authorities after its permissions are defined. No owner role is recognized today. Changes apply on the next authenticated request. A request already authorized can finish, and an already displayed page stays visible until a new check or sign-out.

## Management API

The browser prefix is `/app-api/coffee/shops/{shopId}/manage`. Spring uses `/api/coffee/shops/{shopId}/manage`. All responses below are JSON.

| Method and suffix | Request | Success (200) |
| --- | --- | --- |
| GET at prefix | No body | `{ shopId, name, categories, flavors }` with ordered `{ id, label }` categories and all flavors, including hidden ones |
| PATCH `/flavors/{id}` | Nonempty subset of the four editable fields | Resulting flavor, merged with current stored values |
| PUT `/flavors/{id}` | All four fields with a fresh lowercase UUID v4 path ID | Created flavor, or the same existing flavor for an identical retry |

An example complete write follows. Each returned flavor adds `id` and integer `sortOrder`. Internal timestamps stay in Firestore.

```json
{
  "name": "Vanilla",
  "category": "classic",
  "status": "available",
  "hasSugarFreeOption": true
}
```

- Shop IDs follow the public slug rule of 1–64 lowercase letters, digits or internal hyphens. Existing flavor IDs and category IDs use 1–128 ASCII letters, digits, underscores or hyphens and start with a letter or digit. The resulting category must be defined by this shop.
- Names must contain nonblank text, have no control characters and fit in 80 UTF-16 code units. Leading and trailing whitespace is stripped. Status must be `available`, `unavailable` or `hidden`. The flag is a JSON boolean. Unknown fields, nulls and coercions are rejected.
- Invalid data returns 400. Missing or rejected authentication returns 401. Missing membership returns 403 even for a nonexistent shop. An authorized lookup of a missing shop or PATCH of a missing flavor returns 404. Reusing a creation ID with different data returns 409. Storage failures return a generic 500. The UI uses status codes and keeps the draft on failure.

## Saving and consistency

Tap a row, choose the status and tap **Save flavor**. Explicit per-flavor saves let staff review accidental taps and retry a single failed operation. Native modal controls keep the current search and category intact. A saving state disables controls and a synchronous guard blocks repeat submissions. Only a validated response for the submitted ID updates the list and shows a confirmation. Cancel and Escape ask before dropping changes. The page requests a browser unload warning while dirty. Drafts stay in memory by shop and account, including during sign-in recovery. They are lost if the tab is closed, reloaded or evicted. Browsers may suppress unload warnings.

Firestore transactions read `shops/{shopId}` and its `flavors/{id}` document. PATCH updates only submitted fields plus `updatedAt` using server time. It preserves `createdAt`, order and unrelated fields. Concurrent changes to different fields survive. For the same field the last committed edit wins. Reload to see others' edits. Flavors with unknown categories appear under **Needs a category** for repair.

New flavors start hidden. The client generates one `crypto.randomUUID()` per draft. PUT uses create-only semantics, appends after the highest shop sort order (zero for an empty shop) and uses server time for both timestamps. An identical retry returns the existing record without changing it. A conflict requires checking the saved record before starting another draft. Names need not be unique. Orders that tie are resolved by document ID.

A completed write or successful PUT replay calls `PublicMenuService.invalidateMenu(shopId)` for just that shop. No invalidation occurs on failure. The cache remains per API instance with 100 entries, 60 seconds for hits and 15 seconds for missing shops. Other instances can serve an older result until expiry. Direct emulator edits bypass invalidation. Refresh an already open customer tab to fetch again.

## Validation and acceptance

Run `npm run check:all` at the root on Windows. This runs Maven tests and packaging, Jest and the Next production build. The Spring security suite exercises the real filter chain with mocked Firebase services. The transaction tests use mocked Firestore. Jest uses a simulated DOM and mocked authenticated fetch. Use the following steps for live checks.

1. Before signing in, open [the demo menu](http://localhost:3000/coffee/demo/menu). Confirm the public view works without portfolio navigation. Check that the editor requires sign-in, then grant only demo access as above.
2. At 375 × 740 and 1280 × 800 in a responsive browser viewport, check for horizontal overflow, readable names and status labels. Scroll to the last category, search for Gingerbread, clear search and filter by category. Verify hidden rows are visible to staff. Tab through controls, use arrows for availability, and check focus and Escape in the dialog.
3. Load the public Classic category to warm the cache. Change Vanilla to **Out of stock**, save and refresh the public menu immediately. It should remain listed with an out-of-stock label. Hide it and refresh again. It should disappear. Set it back to **Available**.
4. Rename a flavor, move it, change its sugar-free option, save and reload. Confirm the new values in both views and the emulator. Verify `createdAt` and `sortOrder` did not change. Open two editor tabs and save different fields of the same flavor. Confirm both edits survive a refresh.
5. Add a new hidden flavor. Check the ID, order and both timestamps. Verify staff can publish it, then hide it again. Editing a name and cancelling should prompt before discard.
6. With a draft open, use browser offline mode on the editor tab and save. Verify no success message appears, restore networking, retry and check that only one flavor exists. Throttle the network and tap Save twice to check the pending state.
7. Remove the membership while a draft is open, then save. Verify denial, no write and no menu display. Restore membership and retry, checking the original draft returns. Check another shop and a different account are denied. Sign out and recheck anonymous access to the customer menu.

No permanent deletion, category administration, invitations, inventory, reporting, distributed caching or deployment is included. Production provisioning, infrastructure controls and release approval remain separate work.
