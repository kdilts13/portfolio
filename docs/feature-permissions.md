# Feature permissions

Feature permissions are independent of the `approved` account flag. The backend is authoritative; frontend checks control presentation only.

## Define and assign a permission

Add supported identifiers to `FeaturePermission` in `api/src/main/java/com/kdilts/api/security/`. The enum constant name is internal; its constructor argument is the persisted, case-sensitive identifier. For example, `COFFEE_SHOP_PREVIEW("coffee-shop.preview")` maps to the Spring Security authority `PERMISSION_coffee-shop.preview` through `authority()`.

Assign or revoke a permission by editing the string array `permissions` in the trusted Firestore document `users/{uid}`. For example:

```json
{"approved": false, "permissions": ["coffee-shop.preview"]}
```

Remove the string to revoke access. New users receive `permissions: []`. Existing documents without the field require no migration. Missing, malformed, unknown, and non-string entries grant no authority; recognized strings in a mixed array still work. Ordinary Firebase clients cannot write `users/{uid}` under the current Firestore rules, so assignments must be made through a trusted administrative path.

The Firebase authentication filter reads the user document on each authenticated API request and assigns recognized authorities. Changes take effect on the next request without a new Firebase ID token. `/api/me` returns recognized persisted identifiers in its `permissions` array, independently of `approved`.

## Use permissions in the frontend

The auth context exposes `hasPermission(permission: string)` and `refreshMe()`. It loads account information during authentication lifecycle events; subsequent changes appear after an explicit refresh or a new authentication initialization. Permission strings returned by the backend remain strings even if the frontend has no matching constant.

```tsx
const { hasPermission, refreshMe } = useAuth();
const allowed = hasPermission(Permission.CoffeeShopPreview);
await refreshMe();
```

Wrap individual components or a Next.js App Router layout's `children` with `<RequirePermission permission={Permission.CoffeeShopPreview}>…</RequirePermission>`. The guard fails closed while account information is unavailable and handles sign-in, loading, error, and denied states.

## Protect backend endpoints

Place a permission matcher before the general `/api/**` matcher in `SecurityConfig`:

```java
.requestMatchers("/api/your-feature/**")
.hasAuthority(FeaturePermission.COFFEE_SHOP_PREVIEW.authority().getAuthority())
```

Include the exact route as a separate matcher if the pattern does not cover it. Add a full filter-chain integration test for each real feature endpoint. The current test-only fixture demonstrates the Spring Security pattern with the production Firebase filter; it does not verify a future endpoint's matcher ordering or controller mapping.

Frontend guards do not protect API calls, Firestore reads, or server-rendered payloads. Enforce permissions independently on protected backend endpoints and applicable data access paths. Do not embed sensitive protected data in frontend bundles, page HTML, or React Server Component payloads solely because the client guard hides it.
