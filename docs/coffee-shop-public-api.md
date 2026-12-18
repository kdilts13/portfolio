# Public coffee shop menu API

The customer-facing menu is `/coffee/{shopId}/menu`. The existing `/coffee/demo/menu` link remains valid and now resolves through the same dynamic route. The page fetches the menu on the client from the same-origin public proxy below; it does not use Firebase authentication or seed data at runtime.

`GET /api/coffee/shops/{shopId}/menu` returns the shop ID, name, ordered categories, and ordered visible flavors. Each flavor has an ID, name, category ID, lowercase status (`available` or `unavailable`), and sugar-free flag. Hidden flavors and flavors with unknown categories are omitted. Internal timestamps and sort values are omitted. Missing shops return 404; invalid IDs return 400.

The backend permits unauthenticated GET requests only at this menu path. Other API requests retain Firebase authentication. The dedicated Next.js route, `GET /app-api/public/coffee/shops/{shopId}/menu`, invokes the private API with a Cloud Run service identity token in production. It does not forward browser credentials. Both routes are read-only; the proxy disables its own caching. Production deployment is deferred.

The Spring Boot `PublicMenuService` caches each complete public response in memory by shop ID. Successful menus expire 60 seconds after loading; missing-shop results expire after 15 seconds. The cache holds at most 100 entries per API instance. Configure these defaults with `app.coffee.menu-cache.success-ttl`, `app.coffee.menu-cache.missing-ttl`, and `app.coffee.menu-cache.maximum-size` (or their Spring Boot environment-variable equivalents). Concurrent requests for the same uncached shop share one load within an instance. A repository failure is not cached, and an expired menu is not served when reloading fails.

[Employee menu management](coffee-shop-management.md) calls `PublicMenuService.invalidateMenu(shopId)` after a successful save to refresh one shop on its next request. This only clears the current API instance. Other Cloud Run instances may keep their entries until expiration. Instance restarts also clear the cache. After a direct Firestore emulator edit, wait up to 60 seconds for a successful menu or 15 seconds for a previously missing shop, restart the local API, or invalidate that shop in code, then refresh the browser. The frontend and Next.js proxy continue using `no-store`.

Caching reduces Firestore reads but does not prevent requests from reaching Cloud Run. Continually different shop IDs can still cause reads. Eviction and instance restarts can increase database usage. Cache size and expiration are not absolute spending limits. Cloudflare rate limiting, origin bypass protection, and billing safeguards remain separate deployment concerns.

For local verification, start the existing VS Code **Run Firestore Emulator**, **Run API**, and **Run Web** tasks, seed the demo data as described in [coffee-shop-data.md](coffee-shop-data.md), and ensure the web server's `API_BASE` is `http://localhost:8080` (for example, in `web/.env.local`). Restart the API and web tasks after changing code or configuration. Then run:

```bash
curl -i http://localhost:8080/api/coffee/shops/demo/menu
curl -i http://localhost:3000/app-api/public/coffee/shops/demo/menu
```

Open `http://localhost:3000/coffee/demo/menu` to see the seeded menu. To check data changes, edit a demo shop or flavor document in the local Firestore emulator UI at `http://localhost:4000`. Refreshing the page makes a new request through the public proxy, but the API can return its cached response for up to 60 seconds after the first successful load. A cached missing shop can remain missing for up to 15 seconds. Wait for expiration or restart the local API to clear its in-memory cache, then refresh again. The frontend and Next.js proxy use `no-store`; expiration and invalidation apply independently to each API instance. Do not use production Firestore for this check.

Automated validation from the repository root:

```bash
npm run check:all
```
