# Public coffee shop menu API

`GET /api/coffee/shops/{shopId}/menu` returns the shop ID, name, ordered categories, and ordered visible flavors. Each flavor has an ID, name, category ID, lowercase status (`available` or `unavailable`), and sugar-free flag. Hidden flavors and flavors with unknown categories are omitted. Internal timestamps and sort values are omitted. Missing shops return 404; invalid IDs return 400.

The backend permits unauthenticated GET requests only at this menu path. Other API requests retain Firebase authentication. The dedicated Next.js route, `GET /app-api/public/coffee/shops/{shopId}/menu`, invokes the private API with a Cloud Run service identity token in production. It does not forward browser credentials. Both routes are read-only; the proxy disables caching. Production deployment and caching are deferred.

For local verification, start the existing VS Code **Run Firestore Emulator**, **Run API**, and **Run Web** tasks, seed the demo data as described in [coffee-shop-data.md](coffee-shop-data.md), and ensure the web server's `API_BASE` is `http://localhost:8080` (for example, in `web/.env.local`). Restart the API and web tasks after changing code or configuration. Then run:

```bash
curl -i http://localhost:8080/api/coffee/shops/demo/menu
curl -i http://localhost:3000/app-api/public/coffee/shops/demo/menu
```

Automated validation from the repository root:

```bash
cd api && ./mvnw test && ./mvnw package
cd ..
npm run test --workspace=web -- --runInBand
npm run build --workspace=web
```
