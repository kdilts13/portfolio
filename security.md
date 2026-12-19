Security Overview

This repository powers my personal portfolio site at https://kdilts.net
. The goal of this security setup is to keep the public-facing attack surface small, protect authenticated routes, and prevent common "bypass the CDN" pitfalls, while staying practical for a portfolio project.

Architecture

Frontend: Next.js (App Router) on Cloud Run (web service)

Backend: Spring Boot on Cloud Run (api service)

Auth: Firebase Auth (Google sign-in)

Data: Firestore via client SDK (no custom data APIs)

Edge / DNS: Cloudflare in front of kdilts.net

Canonical domain: kdilts.net (with www → root redirect at Cloudflare)

High-level security model
"Single front door" for real traffic

Public user traffic should enter via Cloudflare → kdilts.net → Cloud Run web service.

Direct access to Cloud Run service URLs (\*.run.app) is treated as non-canonical.

API is not publicly invokable

The Cloud Run API service requires Cloud Run IAM authentication.

Only the web service account has roles/run.invoker on the api service.

The browser never calls the API service URL directly.

App-level authentication still applies

/api/me requires a valid Firebase ID token (verified by the Spring Boot backend).

The Next.js server proxies /app-api/me and forwards the Firebase ID token to the API using X-Firebase-Authorization.

Front doors and bypass prevention
Cloud Run \*.run.app URLs ("two front doors")

Web service: Requests on non-canonical hosts are redirected to https://kdilts.net, and /app-api/\* is blocked on non-canonical hosts. The proposed Terraform hardening disables the default web HTTPS endpoint while retaining both custom domain mappings and public invocation.

API service: Requests are rejected by Cloud Run IAM with a fast 403 unless the caller is the web service account.

Disabling the default web endpoint closes that access path after deployment. Direct access through Google's custom-domain infrastructure remains possible and may bypass Cloudflare protections. See the [coffee shop infrastructure security review](docs/coffee-shop-infrastructure-security.md) for provider compatibility, remaining origin exposure and deployment verification.

Public endpoints
Next.js /app-api/\*

Protected by Cloudflare rate limiting

Non-canonical hosts are blocked for /app-api/\*

Current routes include:

/app-api/me (auth required; proxies to backend)

/app-api/parks/[id]/wikipedia (public; not an open proxy; cached)

/app-api/public/coffee/shops/{shopId}/menu (public read-only menu proxy)

/app-api/coffee/shops/{shopId}/manage (authenticated, shop-specific employee access)

Spring Boot /api/\*

Cloud Run IAM restricts invocations to the web service account

Firebase ID token verification and application authorization apply to protected routes. The read-only customer menu route is available through the web proxy without customer authentication while still requiring Cloud Run IAM invocation by the web service account.

Rate limiting and abuse controls

Cloudflare rate limiting is applied to /api/\* and /app-api/\* at 10 requests per 10 seconds per IP address, with a 10-second block. The separate public coffee shop allowlist permits the demo menu API path. See the [dashboard rule details](docs/coffee-shop-infrastructure-security.md#cloudflare-rules-existing-dashboard-configuration).

Cloud Run sets minimum zero and maximum three instances per revision for both services. Multiple active revisions and temporary excess capacity can increase aggregate instances. These settings reduce cost exposure without placing a hard limit on spending.

Headers and transport security

The site enforces:

HTTPS

HSTS (currently 1 month, includeSubDomains)

X-Content-Type-Options: nosniff

Logging and privacy

Backend logs avoid storing sensitive user identifiers (e.g., emails).

The project is designed to minimize sensitive data exposure; most data access is via Firestore client SDK + Firebase security rules.

CI security checks

tfsec runs in GitHub Actions for Terraform changes to detect common infrastructure security issues.

Note: static analyzers vary in coverage; critical access controls (like Cloud Run IAM invoker policy) are enforced by Terraform configuration and validated via gcloud run services get-iam-policy.

How to verify the current hardening
Verify API is not public

gcloud run services get-iam-policy api ... should not include allUsers for roles/run.invoker.

Direct curl to https://api-\*.run.app/api/me should return 403 quickly (Cloud Run IAM).

Verify "non-canonical host" behavior for web

Before the infrastructure change is deployed, requests to the default web endpoint retain the non-canonical host redirect and API blocking behavior. After deployment, both former web `run.app` URL variants should no longer serve the application. Verify both custom domains and the API connection using the [post-deployment checklist](docs/coffee-shop-infrastructure-security.md#post-deployment-checklist-future-authorized-release).

Threat model and scope

This is a portfolio site. The focus is:

Preventing common bypasses and misconfigurations

Keeping authenticated routes protected

Containing cost / abuse blast radius

Out of scope (intentionally) for this project:

Dedicated DDoS mitigation beyond Cloudflare defaults

Google Cloud Armor + external HTTPS load balancer (more complexity than warranted here)

Formal penetration testing

Reporting

If you find a security issue, please open a GitHub issue with reproduction steps (or contact me via the email on the site). Please avoid testing that could degrade availability.
