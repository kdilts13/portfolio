# Coffee shop infrastructure security

Reviewed 19 December 2026 on `experiment/coffee-shop-employee-management`. This document records the proposed Terraform hardening for the MVP and the existing Cloudflare rules reported by the operator. Production state and live services were not accessed during this review.

## Cloud Run origin exposure

The public Next.js service serves `kdilts.net` and `www.kdilts.net` through existing Cloud Run domain mappings and proxied Cloudflare DNS. The private Spring Boot service retains its default HTTPS URL, which the web runtime service account uses to obtain a Cloud Run identity token and invoke the API. Protected application routes additionally require Firebase authentication and shop membership where applicable. The public coffee menu proxy uses the web service identity without requiring customer authentication.

Terraform uses the existing `google-beta` provider for `google_cloud_run_v2_service.web` and sets `launch_stage = "BETA"` and `default_uri_disabled = true`. The resource address, service name, region, domain mappings, public web invoker policy, API invoker policy and ingress are retained. `web_url` now reports the canonical custom-domain URL, while `api_url` continues to report the private API's default URL. No repository workflow consumes the former web URL output.

The dependency lock file resolves both Google providers to 5.45.2 (the version constraints are `~> 5.39`). Inspection of the local provider schemas produced the following results.

| Field on `google_cloud_run_v2_service` | Google 5.45.2 | Google Beta 5.45.2 |
| --- | --- | --- |
| `default_uri_disabled` | Absent | Optional boolean |
| Service-level `scaling` | Absent | `min_instance_count` only |
| Revision-level `template.scaling` | Min and max | Min and max |
| Resource schema version | 0 | 0 |

The versioned Google Beta provider source implements the default URI setting as an updateable service field. Its `launch_stage` setting allows preview fields. Switching the provider on this one resource follows the documented GA-to-beta conversion procedure and requires no resource address or dependency change. A future reviewed production plan must confirm an in-place update and no unrelated infrastructure or revision changes before approval. See the [provider conversion guide](https://registry.terraform.io/providers/hashicorp/google/latest/docs/guides/provider_versions.html), [pinned provider implementation](https://github.com/hashicorp/terraform-provider-google-beta/blob/v5.45.2/google-beta/services/cloudrunv2/resource_cloud_run_v2_service.go) and [Cloud Run ingress documentation](https://cloud.google.com/run/docs/securing/ingress).

After deployment, disabling the default web URL closes the public `run.app` access path. The existing custom domain mappings remain active. Because the web service still accepts public ingress through the Google-hosted custom-domain infrastructure, direct origin requests using an accepted domain may bypass Cloudflare. The Next.js host check helps with non-canonical hosts but does not establish that a request traversed Cloudflare. This is partial origin hardening. [Cloudflare origin protection](https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/)

Create or repair domain mappings before disabling the endpoint. Google documents a mapping limitation when the default service URL is disabled. If a mapping must be recreated, restore the endpoint first, make and verify the mapping, then disable it again. [Cloud Run known issues](https://cloud.google.com/run/docs/known-issues)

## Scaling and resource consumption

| Service | Revision minimum | Revision maximum | Service-level maximum |
| --- | ---: | ---: | --- |
| Web | 0 | 3 | Unconfigured in Terraform |
| API | 0 | 3 | Unconfigured in Terraform |

The existing `template.scaling` configuration applies to each revision. Multiple traffic-serving revisions can each scale to three instances. During a rollout, the old revision can continue handling requests while the new revision scales up. Cloud Run can also temporarily exceed configured maxima in some circumstances. The effective service-wide limit is therefore not necessarily three.

Neither locked Google provider exposes a service-level `max_instance_count`. Keep the current revision-level settings. Later, consider a separately approved provider upgrade that supports service-level autoscaling maxima and set each service maximum to three while retaining revision-level limits. That would constrain aggregate traffic-serving revisions more closely, with caveats for tagged revisions and temporary excess capacity. [Cloud Run maximum instances](https://cloud.google.com/run/docs/configuring/max-instances), [instance limit behavior](https://cloud.google.com/run/docs/configuring/max-instances-limits)

No CPU, memory, concurrency, billing mode or minimum instance settings are changed. Even a service-level instance limit does not bound request duration, aggregate Firestore usage, network egress, logging, build/storage costs or other billable services. Resource limits mitigate abuse and reduce cost exposure. GCP billing alerts and spending safeguards will be addressed separately before production rollout. Alerts-only budgets provide notifications when spending passes thresholds. [Cloud Billing budgets](https://cloud.google.com/billing/docs/how-to/budgets)

## Cloudflare rules (existing dashboard configuration)

These active rules were configured manually by the operator and remain dashboard-managed.

### API rate limit

```text
starts_with(http.request.uri.path, "/api/") or starts_with(http.request.uri.path, "/app-api/")
```

| Setting | Value |
| --- | --- |
| Rule name | API rate limit |
| Threshold | 10 requests per 10 seconds |
| Characteristic | IP address |
| Action | Block |
| Block duration | 10 seconds |
| Status | Active |
| Free-plan allocation | 1 of 1 rate limiting rules |

Both customer menu and employee/portfolio API requests count toward the rule. Customers and staff sharing a shop's Wi-Fi or another public IP can interfere with each other's requests and experience temporary blocks during ordinary activity. Monitor Cloudflare events and legitimate request patterns after release. Distributed traffic across IPs and direct origin traffic can bypass this per-IP mitigation. [Cloudflare rate limiting](https://developers.cloudflare.com/waf/rate-limiting-rules/)

### Coffee menu — Allowed shops

```text
starts_with(http.request.uri.path, "/app-api/public/coffee/shops/")
and http.request.uri.path ne "/app-api/public/coffee/shops/demo/menu"
```

| Setting | Value |
| --- | --- |
| Rule name | Coffee menu — Allowed shops |
| Action | Block |
| Status | Active |
| Free-plan allocation | 1 of 5 custom rules |

The operator reported HTTP 403 for an unknown public shop endpoint and HTTP 401 for the allowed demo endpoint before deploying the coffee public API. The latter response is consistent with the old authenticated proxy handling that path. After Phase 5 deployment, the exact allowed demo endpoint should return HTTP 200 without a session for an existing demo shop. Add each future public shop's exact menu path to the allowlist when provisioning it. Both rules apply only to requests passing through the Cloudflare zone.

## Public menu cache

The [Spring Boot public menu cache](coffee-shop-public-api.md) holds up to 100 shop entries per API instance. Successful results expire after 60 seconds and missing shops after 15 seconds. Concurrent misses for the same shop share a load within one instance. Employee saves invalidate that instance's cached menu. Other instances may serve the previous menu until expiration, and restarts or evictions can increase Firestore reads. Requests still reach Cloud Run and arbitrary shop IDs can cause Firestore misses if the edge allowlist is bypassed. The current cache and edge protections reduce unnecessary reads and resource consumption without additional recurring infrastructure costs.

## Deployment workflow compatibility

The existing [deployment workflow](../.github/workflows/deploy.yaml) deploys API and web images to the same Cloud Run service names with the same runtime identities. Its API URL lookup resolves `api`, and the web build and runtime use that API endpoint. The Next.js public and authenticated proxies continue to obtain their identity token using that API URL as the audience. The web default URL is unused by repository build, deploy and smoke-test steps.

The deployment commands do not set endpoint, ingress, minimum or maximum instance flags. Inspection of the locally installed Cloud SDK 578.0.0 confirms its existing-service deploy path fetches the service configuration and changes default URL and scaling annotations only when their flags are explicitly supplied. An ordinary image deployment should therefore carry forward these settings. The workflow installs its Cloud SDK at runtime, so verify preservation after a subsequent deployment. Terraform remains the intended owner of infrastructure fields. [gcloud run deploy](https://cloud.google.com/sdk/gcloud/reference/run/deploy)

There is an existing potential race on a main-branch push containing both application and infrastructure changes. Terraform plan/apply and application deployment jobs have independent dependencies. The Terraform concurrency group serializes Terraform jobs only, and a saved plan could contain an older service template. The pinned provider's service update sends the configured service object, including the template. Terraform tracks images tagged `latest`, environment variables, service accounts and other template fields, ignoring only `client` and `client_version`. A subsequent apply could reconcile differences in image references, runtime environment or other fields set outside Terraform. Conversely a concurrent Cloud Run deployment may submit a previously fetched service configuration and overwrite a setting applied in the interim. No pipeline ownership or concurrency refactor is included here.

Release infrastructure and application changes sequentially in separate authorized deployment stages. Prefer applying the infrastructure-only change first to the existing mapped service, verifying it, then deploying the application. If a combined release is necessary, coordinate job completion and require a fresh reviewed production plan after any concurrent application deployment. Avoid approving a stale plan. Reject plans that replace services or mappings, change API invoker policy, alter scaling/resources or unexpectedly modify application images or environment variables. The existing production environment approval gate remains in place.

## Local validation

| Check | Result |
| --- | --- |
| Terraform formatting | Pass (`terraform fmt -check -recursive`). |
| Provider initialization and schema inspection | Pass using Terraform 1.5.7, existing cached providers and the read-only dependency lock file in an isolated temporary directory. |
| Terraform validation | Pass for the updated HCL in the same directory with the GCS backend file excluded. |
| tfsec | Existing GitHub Actions check retained. Local executable unavailable. |

The isolated initialization used `terraform init -backend=false -input=false -lockfile=readonly -plugin-dir=<existing-local-provider-directory>` without fetching provider upgrades. A sandbox permission error accessing the cached binaries was resolved with local tooling approval. The command used the cache and reported cached packages as unauthenticated by the registry. No production state, plan, apply, live Cloudflare configuration or Firestore data was accessed. Application source and application deployment commands were unchanged, so the application test suite was not rerun for this infrastructure-only change.

## Post-deployment checklist (future authorized release)

Before disabling the endpoint, confirm both existing domain mappings are active and record both former web `run.app` URL variants from the service configuration. Review any external uptime checks, callbacks or integrations that may use them.

- [ ] Review tfsec and the fresh production Terraform plan before approving an in-place web update. Confirm both providers remain locked to 5.45.2.
- [ ] Verify HTTPS on `kdilts.net` and `www.kdilts.net`, including the intended canonical redirect.
- [ ] Request both former web `run.app` endpoints once, including the root and an API path. Confirm neither serves nor redirects to the application as an available web endpoint.
- [ ] Confirm the web service invokes the Java API via `/app-api/me` for an authenticated portfolio account and direct unauthenticated requests to the Java API (including its public menu path) are denied by Cloud Run IAM.
- [ ] Visit `/coffee/demo/menu` and scan its QR code without a session. Confirm `/app-api/public/coffee/shops/demo/menu` returns HTTP 200 with the expected menu.
- [ ] Verify an unknown public shop endpoint receives the configured Cloudflare 403 and check the corresponding edge event.
- [ ] Verify employee sign-in, shop-specific access, editing, sign-out and account switching without a refresh. Confirm a permitted edit reaches the customer menu within the existing cache behavior.
- [ ] Verify portfolio access, approved features and other public routes work normally.
- [ ] Inspect both Cloud Run services: revision minimum zero, maximum three, no new service-level max or minimum instances, expected traffic allocation, ingress and IAM. Review actual aggregate instance counts during rollout.
- [ ] After the next application deployment, confirm the web default endpoint stays disabled, both domain mappings remain active, the API endpoint stays available to the web service, and the revision limits are preserved.

## Rollback (future authorized change)

To restore the web default endpoint, change `default_uri_disabled` to `false` in `google_cloud_run_v2_service.web` and remove the explicit `launch_stage` setting. Retain `provider = google-beta` while resetting the field. Google also documents removing both arguments to restore the default URL. Review a fresh production Terraform plan and approve the normal infrastructure apply only if it performs an in-place update and preserves the domains and runtime settings. Verify the endpoint is actually enabled, and confirm both domains and API invocation still work. If the endpoint remains disabled, pause and investigate with the beta provider still managing the resource. If returning the resource to the standard provider later, first complete and verify this rollback with Google Beta, then remove the beta-only field and switch the resource's provider in a separately reviewed change. The `web_url` output can continue reporting the canonical custom domain throughout rollback. [Cloud Run default URL configuration](https://cloud.google.com/run/docs/securing/ingress)

If the API or web application needs rollback independently, use the normal approved application release process and verify the endpoint and scaling settings afterward. No live rollback action is part of this task.
